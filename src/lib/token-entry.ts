import i18n from 'i18next';
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { payTokenEntry, toTokenAmount, type TokenEntryKind } from '@/lib/api/dehub/app-tokens';

/**
 * Paying to get into a group, channel or event from the Tokens balance.
 *
 * The server charges once per person and door. The web database then reads that
 * payment back itself before it opens, so this only asks it to look again until
 * it has. Running it twice never charges twice.
 */

const TRIES = 20;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function confirmTokenEntry(kind: TokenEntryKind, id: string, walletAddress: string): Promise<'paid' | 'pending' | 'none'> {
  const { data, error } = await withWalletHeader(
    supabase.rpc('token_entry_confirm' as never, { p_kind: kind, p_target: id } as never),
    walletAddress,
  );
  if (error) throw new Error(error.message);
  return (data as { status?: 'paid' | 'pending' | 'none' } | null)?.status ?? 'pending';
}

export async function enterWithTokens(
  input: { kind: TokenEntryKind; id: string; price: number; walletAddress: string },
  wait: (ms: number) => Promise<unknown> = sleep,
): Promise<void> {
  await payTokenEntry({ kind: input.kind, id: input.id, expected: toTokenAmount(input.price) });
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await wait(1200);
    const status = await confirmTokenEntry(input.kind, input.id, input.walletAddress).catch(() => 'pending');
    if (status === 'paid') return;
  }
  throw new Error(i18n.t('tokenEntry.slow'));
}
