import type { TFunction } from 'i18next';
import { DeleteFractionsError } from '@/lib/delete-fractions';

/** What to tell someone when their fractions could not be deleted. Null = they closed the wallet prompt. */
export function deleteFractionsMessage(err: unknown, t: TFunction): string | null {
  if (err instanceof DeleteFractionsError) {
    if (err.problem === 'owed') return t('fractions.delOwed', { defaultValue: 'A sale of these fractions isn’t finished yet. Finish or cancel it first.' });
    if (err.problem === 'not-all') return t('fractions.delNotAll', { defaultValue: 'You no longer hold all 1,000 fractions, so they can’t be deleted.' });
    if (err.problem === 'wallet') return t('fractions.delWallet', { defaultValue: 'Connect the wallet that holds these fractions first.' });
  }
  if (/user rejected|user denied|denied transaction/i.test((err as Error)?.message ?? '')) return null;
  return t('fractions.delFailed', { defaultValue: 'Couldn’t delete the fractions. Try again.' });
}
