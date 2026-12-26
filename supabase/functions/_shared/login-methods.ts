/**
 * Which ways in a sign-in identity has, worked out from its auth user.
 *
 * Pure, so the app's vitest suite can check it: a mistake here is either a
 * door shown to someone who does not have it, or the last one taken away.
 */
const INTERNAL = ".dehub.internal";

export interface AuthIdentity {
  email?: string | null;
  email_confirmed_at?: string | null;
  phone?: string | null;
  phone_confirmed_at?: string | null;
}

export interface TelegramLink {
  telegram_id: string;
  username?: string | null;
}

export interface LoginMethods {
  phone: string | null;
  email: string | null;
  telegram: { name: string | null; removable: boolean } | null;
}

/** The mailbox a person can really open, or null for a made-up one. */
export function realEmail(user: AuthIdentity): string | null {
  const email = (user.email || "").trim().toLowerCase();
  if (!email.includes("@") || email.endsWith(INTERNAL) || !user.email_confirmed_at) return null;
  return email;
}

export function confirmedPhone(user: AuthIdentity): string | null {
  const digits = (user.phone || "").replace(/^\+/, "");
  return /^\d{7,15}$/.test(digits) && user.phone_confirmed_at ? digits : null;
}

/** The Telegram id a Telegram sign-up is filed under, or null. */
export function signUpTelegramId(user: AuthIdentity): string | null {
  return /^tg(\d{1,20})@telegram\.dehub\.internal$/.exec(user.email || "")?.[1] ?? null;
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, name.length > 2 ? 2 : 1)}***@${domain}`;
}

export function maskPhone(digits: string): string {
  return `+${digits.slice(0, 2)} ••• ${digits.slice(-3)}`;
}

export function describeMethods(user: AuthIdentity, link: TelegramLink | null): LoginMethods {
  const email = realEmail(user);
  const phone = confirmedPhone(user);
  const signUp = signUpTelegramId(user);
  return {
    phone: phone ? maskPhone(phone) : null,
    email: email ? maskEmail(email) : null,
    telegram: link
      ? { name: link.username || null, removable: !signUp && !!(email || phone) }
      : signUp
        ? { name: null, removable: false }
        : null,
  };
}
