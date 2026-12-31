import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import Check from '@/components/ui/cut-icons/check';
import Close from '@/components/ui/cut-icons/close';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { pokerFair, type PokerTable } from '@/lib/api/dehub/poker';
import { checkHand } from '@/lib/poker/fair';
import { ownNumber } from './use-poker-table';

const RULES_URL = 'https://git.riftn.com/RiftnApps/web/src/branch/main/src/lib/poker';
const hex = (text: string) => bytesToHex(sha256(utf8ToBytes(text)));

/** Works the shuffle of the hand on the table out again, on this device. */
export function FairCheck({ table, signedIn, open, onOpenChange }: { table: PokerTable; signedIn: boolean; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const number = table.hand?.number ?? 0, street = table.hand?.street;
  const { data, isLoadingError, refetch } = useQuery({ queryKey: ['poker-fair', table.id, number, street], queryFn: () => pokerFair(table.id, signedIn), enabled: open && !!number });
  const own = data ? ownNumber(table.id, data.number) : null;
  const checked = data ? checkHand(hex, data, own) : null;
  const rows: [boolean | null, string][] = checked ? [
    [checked.sealed, t('games.poker.fair.sealed', { defaultValue: 'All 52 cards were locked before anyone sent a number' })],
    [checked.seen, t('games.poker.fair.seen', { defaultValue: 'It is the same locked deck your device saw' })],
    [checked.mine, t('games.poker.fair.mine', { defaultValue: 'Your own random number is in the shuffle' })],
    [checked.dealt, t('games.poker.fair.dealt', { defaultValue: "The players' numbers decided who got which card" })],
    [checked.cards, t('games.poker.fair.cards', { defaultValue: 'Every card you can see matches its lock' })],
  ] : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" aria-describedby={undefined}>
        <DialogTitle className="text-lg font-bold">{t('games.poker.fair.title', { defaultValue: 'Shuffle of hand {{n}}', n: number })}</DialogTitle>
        {!data ? (isLoadingError ? <LoadFailed onRetry={refetch} /> : <PageRowsLoading rows={5} />) : (
          <ul className="divide-y divide-white/[0.08]">
            {rows.filter(([ok]) => ok !== null).map(([ok, text]) => (
              <li key={text} className="flex min-h-11 items-center gap-3 py-2 text-sm text-white">
                {ok ? <Check aria-label={t('games.poker.fair.yes', { defaultValue: 'Yes' })} className="h-4 w-4 shrink-0" /> : <Close aria-label={t('games.poker.fair.no', { defaultValue: 'No' })} className="h-4 w-4 shrink-0 text-red-400" />}
                {text}
              </li>
            ))}
          </ul>
        )}
        <a href={RULES_URL} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-sm font-semibold text-white underline underline-offset-4">{t('games.poker.fair.code', { defaultValue: 'Read the code' })}</a>
      </DialogContent>
    </Dialog>
  );
}
