/**
 * Top holders of a holder group, biggest first, from balances the database
 * verified. Shown in About (everyone) and the owner's Holders tab.
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import type { Community } from '@/hooks/use-communities';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import dehubCoin from '@/assets/dehub-coin.png';
import { formatHolderAmount, holderGateOf, isDehubToken, useCommunityHolders } from '@/hooks/use-holder-gate';
import { PersonName } from '@/components/app/person/PersonName';
import { cn } from '@/lib/utils';
import { LoadFailed } from '@/components/app/LoadFailed';

const PODIUM = ['text-amber-300', 'text-zinc-200', 'text-orange-300'];

export function TopHolders({ community, limit = 10 }: { community: Community; limit?: number }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const gate = holderGateOf(community);
  const { data: holders, isLoading, isError, refetch } = useCommunityHolders(community.id, !!gate);
  const eligible = (holders ?? []).filter(h => !gate || h.balance >= gate.min).slice(0, limit);

  if (!gate) return null;

  return (
    <section data-top-holders>
      <h3 className="text-white font-medium text-sm">
        {t('communities.holderGate.topHolders', { defaultValue: 'Top holders' })}
      </h3>
      {isLoading ? (
        <PageRowsLoading rows={3} round oneLine label={t('common.loading', 'Loading…')} className="mt-3" />
      ) : isError && !holders ? (
        <LoadFailed onRetry={refetch} />
      ) : eligible.length === 0 ? (
        <p className="text-zinc-500 text-xs mt-1">
          {t('communities.holderGate.noHolders', { defaultValue: 'Holders appear here once they join.' })}
        </p>
      ) : (
        <ol className="mt-2 space-y-1">
          {eligible.map((h, i) => {
            const mine = walletAddress?.toLowerCase() === h.wallet_address;
            return (
              <li
                key={h.wallet_address}
                className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm', mine && 'bg-white/[0.06]')}
              >
                <span className={cn('w-6 shrink-0 text-center text-xs font-semibold tabular-nums', PODIUM[i] ?? 'text-zinc-500')}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-white"><PersonName address={h.wallet_address} /></span>
                <span className="shrink-0 inline-flex items-center gap-1 tabular-nums text-xs text-zinc-400">
                  {isDehubToken(gate) && <img src={dehubCoin} alt="" className="w-3.5 h-3.5" />}
                  {formatHolderAmount(h.balance, gate.symbol)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
