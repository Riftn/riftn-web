// Settings > Ways to sign in: phone, email and Telegram on one account.
//
//   GET                                   -> { enabled: true }, so clients only
//                                            offer this once it is deployed
//   POST { action: "status" }             -> which ways in this sign-in has
//   POST { action: "link-telegram", payload | tgAuthResult }
//   POST { action: "unlink-telegram" }
//   POST { action: "link-phone", phone, code }   code from request-phone-otp
//
// Email is added through the backend's account/email-link routes.
//
// The caller is whoever their Supabase session says they are, never an id in
// the body. A phone or Telegram that already opens another sign-in is refused
// rather than moved: moving it would lock that other person out.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  callerIp,
  checkRateLimit,
  handleCorsPreflight,
  jsonResponse,
  serviceClient,
} from "../_shared/auth.ts";
import { authDateIsFresh, decodeTgAuthResult, parseBotToken, verifyTelegramPayload } from "../_shared/telegram-verify.ts";
import { confirmedPhone, describeMethods, realEmail, signUpTelegramId, type TelegramLink } from "../_shared/login-methods.ts";

// 200 with { error }, like the other sign-in functions: supabase-js only hands
// the body to the client on 2xx.
const refuse = (message: string, code: string) => jsonResponse({ error: message, code });

const LINK_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 };
// A payload is only good for linking right after the person confirmed it.
const TELEGRAM_LINK_MAX_AGE_SECONDS = 15 * 60;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method === "GET") return jsonResponse({ enabled: true });
  if (req.method !== "POST") return refuse("Method not allowed", "METHOD");

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const admin = serviceClient();
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: null };
  const caller = auth?.user;
  if (!caller) return refuse("Sign in again to change how you sign in.", "SIGN_IN_AGAIN");

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return refuse("Invalid request body", "INVALID");
  }

  const readLink = async (): Promise<TelegramLink | null> => {
    const { data, error } = await admin.from("login_telegram_links")
      .select("telegram_id,username").eq("user_id", caller.id).maybeSingle();
    if (error) throw error;
    return data;
  };
  // Read again from the source: the token's own copy can be an hour old.
  const answer = async () => {
    const { data, error } = await admin.auth.admin.getUserById(caller.id);
    if (error || !data?.user) throw error ?? new Error("user not found");
    return jsonResponse({ methods: describeMethods(data.user, await readLink()) });
  };

  try {
    if (body?.action === "status") return await answer();

    for (const key of [`user:${caller.id}`, `ip:${callerIp(req)}`]) {
      const limit = await checkRateLimit(admin, key, "login-methods", LINK_LIMIT);
      if (!limit.allowed) return refuse("Too many attempts. Please try again later.", "RATE_LIMITED");
    }
    const { data: fresh } = await admin.auth.admin.getUserById(caller.id);
    const user = fresh?.user;
    if (!user) return refuse("Sign in again to change how you sign in.", "SIGN_IN_AGAIN");

    if (body?.action === "link-telegram") {
      const bot = parseBotToken(Deno.env.get("TELEGRAM_LOGIN_BOT_TOKEN"));
      if (!bot) return refuse("Telegram is not available right now.", "UNAVAILABLE");
      const payload = typeof body.tgAuthResult === "string" ? decodeTgAuthResult(body.tgAuthResult) : body.payload;
      const telegramId = String(payload?.id || "").trim();
      if (!/^\d{1,20}$/.test(telegramId) || !(await verifyTelegramPayload(payload, bot.token))) {
        return refuse("Could not verify your Telegram. Please try again.", "INVALID");
      }
      if (!authDateIsFresh(payload.auth_date, undefined, TELEGRAM_LINK_MAX_AGE_SECONDS)) {
        return refuse("That Telegram confirmation has expired. Please try again.", "EXPIRED");
      }
      if (signUpTelegramId(user)) {
        return signUpTelegramId(user) === telegramId
          ? await answer()
          : refuse("This account already signs in with another Telegram.", "ALREADY_SET");
      }
      const { data: signUp, error: signUpError } = await admin.rpc("get_user_id_by_email", {
        p_email: `tg${telegramId}@telegram.dehub.internal`,
      });
      if (signUpError) throw signUpError;
      if (signUp && signUp !== caller.id) {
        return refuse("That Telegram already opens another Riftn account.", "TAKEN");
      }
      const username = String(payload.username || "").trim() || null;
      const { error } = await admin.from("login_telegram_links")
        .insert({ telegram_id: telegramId, user_id: caller.id, username });
      if (error?.code === "23505") {
        const mine = await readLink();
        if (mine?.telegram_id === telegramId) return await answer();
        return mine
          ? refuse("Remove the Telegram you have linked first.", "ALREADY_SET")
          : refuse("That Telegram already opens another Riftn account.", "TAKEN");
      }
      if (error) throw error;
      console.log("login-methods: telegram linked", { user: caller.id });
      return await answer();
    }

    if (body?.action === "unlink-telegram") {
      if (signUpTelegramId(user) || !(realEmail(user) || confirmedPhone(user))) {
        return refuse("Add another way to sign in before removing this one.", "LAST_ONE");
      }
      const { error } = await admin.from("login_telegram_links").delete().eq("user_id", caller.id);
      if (error) throw error;
      console.log("login-methods: telegram removed", { user: caller.id });
      return await answer();
    }

    if (body?.action === "link-phone") {
      const phone = String(body.phone || "").trim();
      const code = String(body.code || "").trim();
      if (!/^\+[1-9]\d{6,14}$/.test(phone) || !/^\d{6}$/.test(code)) {
        return refuse("Enter the 6-digit code we texted you.", "INVALID");
      }
      if (confirmedPhone(user)) return refuse("This account already has a phone number.", "ALREADY_SET");
      const { data: checked, error: codeError } = await admin.rpc("consume_guarded_phone_otp", {
        p_phone: phone, p_code_hash: await sha256Hex(code), p_max_attempts: 5,
      }).single();
      if (codeError) throw codeError;
      const result = checked as { valid: boolean; reason: string };
      if (!result.valid) {
        return result.reason === "too_many_attempts"
          ? refuse("Too many incorrect attempts. Request a new code.", "TOO_MANY")
          : result.reason === "expired"
            ? refuse("Code expired. Request a new one.", "EXPIRED")
            : refuse("Incorrect code.", "WRONG_CODE");
      }
      // Only told apart after the code proved the number is theirs, so this
      // cannot be used to ask whether somebody else's number is on Riftn.
      const digits = phone.slice(1);
      const { data: owner, error: ownerError } = await admin.rpc("get_user_id_by_phone", { p_phone: digits });
      if (ownerError) throw ownerError;
      if (owner && owner !== caller.id) {
        return refuse("That number already opens another Riftn account.", "TAKEN");
      }
      const { error } = await admin.auth.admin.updateUserById(caller.id, { phone: digits, phone_confirm: true });
      if (error) {
        return /exist|already|registered/i.test(error.message)
          ? refuse("That number already opens another Riftn account.", "TAKEN")
          : refuse("Could not add that number. Please try again.", "FAILED");
      }
      console.log("login-methods: phone linked", { user: caller.id });
      return await answer();
    }
    return refuse("Unknown action", "INVALID");
  } catch (error) {
    console.error("login-methods failed", { action: body?.action, message: (error as Error)?.message });
    return refuse("Something went wrong. Please try again.", "FAILED");
  }
});
