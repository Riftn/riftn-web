import type { serviceClient } from "./auth.ts";

export function challengeKey(): string | null {
  const key = Deno.env.get("TURNSTILE_SITE_KEY")?.trim();
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY")?.trim();
  if (!key || !secret || !/^[\w-]{10,100}$/.test(key)) return null;
  // Never authorize production sends with Cloudflare's dummy credentials.
  if (/^[123]x0{10}/.test(key) || /^[123]x0{10}/.test(secret)) return null;
  return key;
}

export async function humanVerified(token: string, ip: string): Promise<boolean> {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY")?.trim();
  if (!secret || !challengeKey() || !token || token.length > 2048 || ip === "unknown") return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const result = await res.json();
    return result.success === true && result.action === "phone_login" &&
      result.hostname === "riftn.com";
  } catch {
    return false;
  }
}

export async function reserveText(
  db: ReturnType<typeof serviceClient>,
  kind: "login" | "notification",
  phone: string,
  proof?: { device: string; ip: string; token: string },
): Promise<string> {
  try {
    const { data, error } = await db.rpc("reserve_sms_send", {
      p_kind: kind,
      p_phone: phone,
      p_device: proof?.device ?? null,
      p_ip: proof?.ip ?? null,
      p_proof: proof?.token ?? null,
    });
    if (error || typeof data !== "string") return "unavailable";
    if (data !== "reserved") console.warn("SMS reservation declined", { kind, reason: data });
    return data;
  } catch {
    return "unavailable";
  }
}

// Conservative subset of the GSM default alphabet, otherwise count UTF-16
// code units. Extension-table characters consume two septets.
export function singleFragment(text: string): boolean {
  if (!text || text.length > 160) return false;
  if (text.length <= 70) return true;
  let septets = 0;
  for (const c of text) {
    if (/^[A-Za-z0-9 !"#$%&'()*+,./:;<=>?@_\r\n-]$/.test(c)) septets++;
    else if ("^{}\\[~]|€".includes(c)) septets += 2;
    else return false;
  }
  return septets <= 160;
}
