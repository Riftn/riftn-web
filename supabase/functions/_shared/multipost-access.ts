import type { serviceClient } from './auth.ts';

/** Only a verified Multi-Posting purchase unlocks provider access. */
export async function hasPaidMultipostAccess(admin: ReturnType<typeof serviceClient>, wallet: string): Promise<boolean> {
  const { data, error } = await admin.from('social_credit_topups')
    .select('id').eq('wallet_address', wallet).gt('usd', 0).limit(1).maybeSingle();
  if (error) throw error;
  return !!data;
}
