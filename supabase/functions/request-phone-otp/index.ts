// Generates and sends a phone-login OTP via CloudTalk, standing in for
// Supabase's native Phone + Send SMS Hook flow — see the migration comment on
// public.phone_otp_codes for why. Paired with verify-phone-otp.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { challengeKey, humanVerified, reserveText, singleFragment } from "../_shared/sms-controls.ts";
import {
  corsHeaders,
  handleCorsPreflight,
  jsonResponse,
  serviceClient,
  callerIp,
  checkRateLimit,
} from "../_shared/auth.ts";
import {
  getCloudTalkCredentials,
  sendCloudTalkSms,
  maskPhone,
  otpSmsMessage,
} from "../_shared/cloudtalk.ts";
import { realEmail } from "../_shared/login-methods.ts";
import { sendTemplateEmail } from "../_shared/transactional-email-templates/send-email.ts";
import {
  blockedPrefixes,
  destinationBucket,
  isBlockedDestination,
  numberBlock,
  positiveIntEnv,
} from "../_shared/sms-guard.ts";

// supabase-js's functions.invoke() only surfaces a body on 2xx responses —
// a non-2xx collapses to a generic "Edge Function returned a non-2xx status
// code" with the real message buried in error.context, which the mobile
// client here doesn't parse (matching this codebase's existing convention,
// e.g. fetchAgoraToken's `data?.error` check). So every response, including
// failures, is 200 with { error } vs { success: true }.
function errorResponse(message: string): Response {
  return jsonResponse({ error: message }, 200);
}

const E164 = /^\+[1-9]\d{6,14}$/;
// SMS can take well over a minute to arrive on some carriers; a 60 s code
// was often dead on arrival. Six digits with 5 tries is still safe at 5 min.
const OTP_TTL_MS = 5 * 60_000;
const PER_PHONE_LIMIT = { limit: 3, windowMs: 10 * 60 * 1000 };
const PER_IP_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 };

// SMS is billed per message out of a prepaid CloudTalk balance, so this
// endpoint is the classic pump target: rotate IPs, request codes for
// premium-rate numbers, drain the balance overnight. The per-IP and per-phone
// windows above do not survive IP rotation (and the address we see is often
// a shared proxy), so the caps below are what actually bound the damage:
//
// - high-risk destinations are refused outright (see _shared/sms-guard.ts)
// - one number block (all but the last 3 digits) gets 3 codes a day
// - one destination prefix gets SMS_DESTINATION_DAILY_CAP codes a day
// - everything together gets SMS_HOURLY_OTP_CAP an hour, SMS_DAILY_OTP_CAP a day
//
// Real phone sign-ins are a handful a day, so these sit well above normal use.
// When a global cap trips, phone sign-in pauses until the window rolls over.
// That is deliberate: it fails closed against spend.
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAILY_PHONE_CAP = 6; // codes per number per UTC day, across all windows
const NUMBER_BLOCK_DAILY_CAP = 3;

function globalDailyCap(): number {
  return positiveIntEnv(Deno.env.get("SMS_DAILY_OTP_CAP"), 60);
}

function globalHourlyCap(): number {
  return positiveIntEnv(Deno.env.get("SMS_HOURLY_OTP_CAP"), 15);
}

function destinationDailyCap(): number {
  return positiveIntEnv(Deno.env.get("SMS_DESTINATION_DAILY_CAP"), 10);
}

/**
 * Hard block list only. Which countries can get a code is decided by the
 * public.sms_price_ceiling table (reserve_sms_send answers 'unpriced' for any
 * country without a price), so adding a country is one row, not a secret
 * change plus a redeploy. SMS_ALLOWED_COUNTRY_PREFIXES used to narrow this
 * further and silently refused every country missing from it.
 */
function countryAllowed(phone: string): boolean {
  const blocked = blockedPrefixes(
    Deno.env.get("SMS_BLOCKED_COUNTRY_PREFIXES"),
    Deno.env.get("SMS_UNBLOCK_COUNTRY_PREFIXES"),
  );
  return !isBlockedDestination(phone, blocked);
}

/** Every refused request is logged (masked number + reason) so a country or
 * step that blocks real people shows up without dashboard access. */
async function recordRefusal(
  supabase: ReturnType<typeof serviceClient> | null,
  phone: string,
  reason: string,
): Promise<void> {
  try {
    await (supabase ?? serviceClient()).from("client_error_logs").insert({
      level: "warn",
      component: "edge:request-phone-otp",
      message: `Phone code refused (${reason})`,
      metadata: { to: maskPhone(phone), prefix: destinationBucket(phone), reason },
    });
  } catch {
    // Logging must never break sign-in.
  }
}

/**
 * Give back one unit of a bucket. Used when the SMS provider refuses a send,
 * so a real person is not locked out for the day by codes that never left.
 */
async function refundRateLimit(
  supabase: ReturnType<typeof serviceClient>,
  bucketKey: string,
  actionType: string,
): Promise<void> {
  try {
    const { data } = await supabase
      .from("edge_rate_limits")
      .select("count")
      .eq("bucket_key", bucketKey)
      .eq("action_type", actionType)
      .maybeSingle();
    const count = Number(data?.count);
    if (!Number.isFinite(count) || count < 1) return;
    await supabase
      .from("edge_rate_limits")
      .update({ count: count - 1 })
      .eq("bucket_key", bucketKey)
      .eq("action_type", actionType)
      .eq("count", count);
  } catch {
    // Best effort only.
  }
}

/** Provider failures land in client_error_logs so they can be read without dashboard access. */
async function recordSendFailure(
  supabase: ReturnType<typeof serviceClient>,
  phone: string,
  status: number | undefined,
  detail: string,
): Promise<void> {
  try {
    await supabase.from("client_error_logs").insert({
      level: "error",
      component: "edge:request-phone-otp",
      message: `SMS provider refused the code (status ${status ?? "none"})`,
      metadata: { to: maskPhone(phone), status: status ?? null, detail: detail.slice(0, 500) },
    });
  } catch {
    // Logging must never break sign-in.
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateOtp(): string {
  // crypto-random, not Math.random — this gates a real sign-in.
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 1_000_000).padStart(6, "0");
}

/**
 * The text did not arrive: mail the code to the address linked to that number
 * instead. Same code store, so verify-phone-otp checks it like a texted one.
 *
 * Always answers the same, whether or not the number has an account or an
 * address, and never says which address. No text is sent, so the SMS caps and
 * country list do not apply; the security check and its own limits do.
 */
async function sendBackupEmail(req: Request, phone: string, device: string, token: string): Promise<Response> {
  const supabase = serviceClient();
  const ip = callerIp(req);
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(device) || !token) {
    return errorResponse("Update the app or refresh this page to verify your request.");
  }
  const utcDay = new Date().toISOString().slice(0, 10);
  const limits: [string, string, { limit: number; windowMs: number }][] = [
    [`ip:${ip}`, "phone-otp-email", PER_IP_LIMIT],
    [`phone:${phone}`, "phone-otp-email", PER_PHONE_LIMIT],
    [`phone-daily:${utcDay}:${phone}`, "phone-otp-email-daily", { limit: DAILY_PHONE_CAP, windowMs: DAY_MS }],
  ];
  for (const [key, action, limit] of limits) {
    if (!(await checkRateLimit(supabase, key, action, limit)).allowed) {
      return errorResponse("Too many codes requested for this number. Please try again later.");
    }
  }
  if (!(await humanVerified(token, ip))) return errorResponse("Complete the security check and try again.");

  const deliver = async () => {
    const { data: userId } = await supabase.rpc("get_user_id_by_phone", { p_phone: phone.slice(1) });
    if (!userId) return;
    const { data } = await supabase.auth.admin.getUserById(userId);
    const to = data?.user ? realEmail(data.user) : null;
    if (!to) return;
    const code = generateOtp();
    const { error } = await supabase.rpc("upsert_phone_otp", {
      p_phone: phone, p_code_hash: await sha256Hex(code), p_ttl_ms: 2 * OTP_TTL_MS,
    });
    if (error) throw error;
    await sendTemplateEmail("email-link-code", to, { templateData: { code, signIn: true }, idempotencyKey: crypto.randomUUID() });
    console.log("request-phone-otp: backup code mailed", { to: maskPhone(phone) });
  };
  // Finished after the answer, so how long it takes says nothing either.
  const work = deliver().catch((error) => console.error("request-phone-otp: backup email failed", { message: error?.message }));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil(work);
  return jsonResponse({ success: true }, 200);
}

serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return errorResponse("Method not allowed");
  }

  let phone: string;
  let token: string;
  let device: string;
  let byEmail = false;
  try {
    const body = await req.json();
    if (body?.action === "challenge") {
      const siteKey = challengeKey();
      return siteKey ? jsonResponse({ siteKey }, 200) : errorResponse("Text sign-in is unavailable. Try another sign-in method.");
    }
    device = typeof body?.deviceId === "string" ? body.deviceId : "";
    token = typeof body?.turnstileToken === "string" ? body.turnstileToken : "";
    phone = String(body?.phone || "").trim();
    byEmail = body?.channel === "email";
  } catch {
    return errorResponse("Invalid request body");
  }

  if (!E164.test(phone)) {
    return errorResponse("Phone must be in international format, e.g. +14155552671");
  }

  // App Review needs a repeatable sign-in path: a reviewer cannot receive an SMS,
  // and consume_phone_otp is one-shot with a 6-per-day cap, so the bypass code
  // is re-seeded on every request rather than made permanent in the table.
  const reviewerPhone = Deno.env.get("REVIEWER_PHONE");
  const reviewerCode = Deno.env.get("REVIEWER_OTP_CODE");
  if (reviewerPhone && reviewerCode && phone === reviewerPhone && /^\d{6}$/.test(reviewerCode)) {
    const bypassSupabase = serviceClient();
    const { error: reviewerRpcError } = await bypassSupabase.rpc("upsert_phone_otp", {
      p_phone: phone,
      p_code_hash: await sha256Hex(reviewerCode),
      p_ttl_ms: 1_800_000, // 30 minutes
    });
    if (reviewerRpcError) {
      console.error("request-phone-otp: reviewer bypass upsert_phone_otp failed", reviewerRpcError);
      return errorResponse("Could not generate a verification code. Please try again.");
    }

    console.log("request-phone-otp: reviewer bypass code seeded", { to: maskPhone(phone) });
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (byEmail) return await sendBackupEmail(req, phone, device, token);

  if (!countryAllowed(phone)) {
    await recordRefusal(null, phone, "blocked-country");
    return errorResponse("Phone sign-in is not available for this country yet.");
  }

  const creds = getCloudTalkCredentials();
  if (!creds) {
    console.error("request-phone-otp is not configured", {
      hasKeyId: !!Deno.env.get("CLOUDTALK_API_KEY_ID"),
      hasKeySecret: !!Deno.env.get("CLOUDTALK_API_KEY_SECRET"),
      hasSender: !!Deno.env.get("CLOUDTALK_SMS_SENDER"),
    });
    return errorResponse("SMS delivery is not configured");
  }

  const supabase = serviceClient();

  const ip = callerIp(req);
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(device) || !token) {
    await recordRefusal(supabase, phone, device ? "no-check-token" : "no-device-id");
    return errorResponse("Update the app or refresh this page to verify your request.");
  }
  const attempt = await checkRateLimit(supabase, `ip:${ip}`, "request-phone-otp", PER_IP_LIMIT);
  if (!attempt.allowed) return errorResponse("Too many requests. Please try again later.");
  if (!(await humanVerified(token, ip))) {
    await recordRefusal(supabase, phone, "security-check");
    return errorResponse("Complete the security check and try again.");
  }

  const utcDay = new Date().toISOString().slice(0, 10);
  const utcHour = new Date().toISOString().slice(0, 13);
  // Day/hour buckets carry the date in the key, so a plain 24 h / 1 h window
  // resets them exactly when the key changes.
  const phoneDailyKey = `phone-daily:${utcDay}:${phone}`;
  const phoneKey = `phone:${phone}`;

  // Narrow buckets first, so a flood against one number or one block can't
  // spend the global budget that everyone else's sign-in depends on.
  const phoneLimit = await checkRateLimit(supabase, phoneKey, "request-phone-otp", PER_PHONE_LIMIT);
  if (!phoneLimit.allowed) {
    return errorResponse("Too many codes requested for this number. Please try again later.");
  }
  const phoneDailyLimit = await checkRateLimit(supabase, phoneDailyKey, "request-phone-otp-daily", {
    limit: DAILY_PHONE_CAP,
    windowMs: DAY_MS,
  });
  if (!phoneDailyLimit.allowed) {
    return errorResponse("Too many codes requested for this number today. Please try again tomorrow.");
  }
  const blockLimit = await checkRateLimit(
    supabase,
    `block:${utcDay}:${numberBlock(phone)}`,
    "request-phone-otp-daily",
    { limit: NUMBER_BLOCK_DAILY_CAP, windowMs: DAY_MS },
  );
  if (!blockLimit.allowed) {
    console.error("request-phone-otp: number block cap reached", { to: maskPhone(phone) });
    return errorResponse("Too many verification requests right now. Please try again tomorrow.");
  }
  const destinationLimit = await checkRateLimit(
    supabase,
    `dest:${utcDay}:${destinationBucket(phone)}`,
    "request-phone-otp-daily",
    { limit: destinationDailyCap(), windowMs: DAY_MS },
  );
  if (!destinationLimit.allowed) {
    console.error("request-phone-otp: destination cap reached", { prefix: destinationBucket(phone) });
    return errorResponse("Too many verification requests right now. Please try again tomorrow.");
  }
  const hourlyLimit = await checkRateLimit(supabase, `global-hour:${utcHour}`, "request-phone-otp", {
    limit: globalHourlyCap(),
    windowMs: HOUR_MS,
  });
  if (!hourlyLimit.allowed) {
    console.error("request-phone-otp: HOURLY GLOBAL OTP CAP REACHED");
    return errorResponse("Too many verification requests right now. Please try again in a little while.");
  }
  const globalLimit = await checkRateLimit(supabase, `global:${utcDay}`, "request-phone-otp-daily", {
    limit: globalDailyCap(),
    windowMs: DAY_MS,
  });
  if (!globalLimit.allowed) {
    console.error("request-phone-otp: DAILY GLOBAL OTP CAP REACHED — possible SMS pumping or real scale");
    return errorResponse("Too many verification requests right now. Please try again tomorrow.");
  }

  const code = generateOtp();
  const message = otpSmsMessage(code);
  if (!singleFragment(message)) return errorResponse("Text sign-in is unavailable.");
  const reserved = await reserveText(supabase, "login", phone, { device, ip, token });
  if (reserved !== "reserved") {
    if (reserved !== "cooldown") await recordRefusal(supabase, phone, `reserve-${reserved}`);
    if (reserved === "cooldown") return errorResponse("Please wait 90 seconds between codes.");
    if (reserved === "unpriced") return errorResponse("Phone sign-in is not available for this country yet.");
    return errorResponse("Text sign-in is unavailable right now. Use a passkey or another sign-in method.");
  }
  const codeHash = await sha256Hex(code);

  const { error: rpcError } = await supabase.rpc("upsert_phone_otp", {
    p_phone: phone,
    p_code_hash: codeHash,
    p_ttl_ms: OTP_TTL_MS,
  });
  if (rpcError) {
    console.error("request-phone-otp: upsert_phone_otp failed", rpcError);
    return errorResponse("Could not generate a verification code. Please try again.");
  }

  const sms = await sendCloudTalkSms(creds, phone, message);
  if (!sms.ok) {
    console.error("request-phone-otp: CloudTalk send failed", {
      to: maskPhone(phone),
      status: sms.status,
      detail: sms.detail,
    });
    await recordSendFailure(supabase, phone, sms.status, sms.detail);
    await refundRateLimit(supabase, phoneDailyKey, "request-phone-otp-daily");
    await refundRateLimit(supabase, phoneKey, "request-phone-otp");
    return errorResponse("Could not send the verification code");
  }

  console.log("request-phone-otp: code sent", { to: maskPhone(phone) });
  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
