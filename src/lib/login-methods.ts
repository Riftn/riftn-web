/**
 * Phone, email and Telegram on one account: Settings > Ways to sign in, and
 * the backups on the code screen. The `login-methods` edge function owns every
 * rule and answers with copy that can be shown as it is.
 */
import { supabase } from '@/integrations/supabase/client';
import { readLastSession } from '@/lib/connection-source';
import { getEmailLinkStatus } from '@/lib/api/dehub/auth';
import type { PhoneProof } from '@/components/app/login/usePhoneCheck';
import type { TelegramUser } from '@/lib/telegram-login';

export interface LoginMethods {
  phone: string | null;
  email: string | null;
  telegram: { name: string | null; removable: boolean } | null;
}

let enabled: Promise<boolean> | null = null;

/** Edge functions go out on their own schedule: offer nothing until it is there. */
export function loginMethodsEnabled(): Promise<boolean> {
  enabled ??= supabase.functions.invoke('login-methods', { method: 'GET' })
    .then(({ data, error }) => !error && data?.enabled === true, () => false)
    .then(on => {
      if (!on) enabled = null;
      return on;
    });
  return enabled;
}

/**
 * Whether this browser's sign-in session belongs to the profile on screen.
 * With several profiles saved it can belong to another one, and a phone added
 * here would then open that one instead.
 */
async function sessionIsThisProfile(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  const uid = data?.session?.user?.id;
  const current = localStorage.getItem('dehub_supabase_uid') ?? readLastSession()?.uid;
  if (!uid) return false;
  if (current) return uid === current;
  // Connecting a wallet leaves no note of the email login behind: ask the account whose it is.
  return uid === (await getEmailLinkStatus().catch(() => null))?.identityId;
}

async function call(body: Record<string, unknown>): Promise<LoginMethods> {
  if (!(await sessionIsThisProfile())) throw new Error('Sign in again to change how you sign in.');
  const { data, error } = await supabase.functions.invoke('login-methods', { body });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.methods;
}

/** Null when nobody is signed in with a login these can be added to. */
export async function getLoginMethods(): Promise<LoginMethods | null> {
  return (await sessionIsThisProfile()) ? call({ action: 'status' }) : null;
}

export const linkTelegram = (payload: TelegramUser) => call({ action: 'link-telegram', payload });
export const unlinkTelegram = () => call({ action: 'unlink-telegram' });
export const linkPhone = (phone: string, code: string) => call({ action: 'link-phone', phone, code });

/** `email`: to the address linked to that number, for when the text never came. */
export async function requestPhoneCode(phone: string, proof: PhoneProof, channel?: 'email'): Promise<void> {
  const { data, error } = await supabase.functions.invoke('request-phone-otp', {
    body: { phone, ...proof, ...(channel ? { channel } : {}) },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
}
