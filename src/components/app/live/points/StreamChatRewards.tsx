import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getStreamRewards } from '@/lib/api/dehub/live-rewards';
import { watchLiveRoomEvents } from '@/lib/api/dehub/stream-presence';
import { useWheelSideways } from '@/hooks/use-wheel-sideways';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { PointsIcon } from './PointsIcon';
import { useRewardNames } from './useRewardNames';

const CHIP = 'flex h-6 max-w-[14rem] shrink-0 items-center gap-1 rounded-lg border px-2';

export function StreamChatRewards({ streamId, overlay = false }: { streamId: string; overlay?: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['live-rewards', streamId],
    queryFn: () => getStreamRewards(streamId),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  useEffect(() => {
    const room = watchLiveRoomEvents(streamId, event => {
      if (event.type === 'rewardsUpdated' || event.type === 'reward') {
        void qc.invalidateQueries({ queryKey: ['live-rewards', streamId] });
      }
    });
    return () => room.leave();
  }, [streamId, qc]);

  const recent = data?.recentRedemptions ?? [];
  const nameOf = useRewardNames([...(data?.rewards ?? []), ...recent]);
  const bar = useRef<HTMLElement>(null);
  const shown = !!data?.live && data.rewards.length + recent.length > 0;
  useWheelSideways(bar, shown);
  if (!shown) return null;
  // Dark over the picture; beside it, the panel's own ink on a light wash.
  const chip = cn(CHIP, overlay ? 'border-white/10 bg-black/55' : 'border-foreground/10 bg-foreground/[0.06]');
  // One slim bar that scrolls sideways: the offers, then what was just redeemed.
  return (
    <section data-stream-chat-rewards data-keep-dark={overlay || undefined} data-no-swipe aria-label={t('livePoints.title')}
      ref={bar}
      className={cn('mb-2 flex min-w-0 shrink-0 items-center gap-1.5 overflow-x-auto overscroll-x-contain scrollbar-hide text-xs', overlay ? 'text-white' : 'text-foreground')}>
      {data.rewards.length > 0 && (
        <ul aria-label={t('livePoints.rewards')} className="flex shrink-0 gap-1.5">
          {data.rewards.map(r => (
            <li key={r.id} className={chip}>
              <span dir="auto" className="truncate">{nameOf(r.title)}</span>
              <PointsIcon className="h-3 w-3 shrink-0" />
              <span className="shrink-0 font-semibold tabular-nums">{formatCount(r.cost)}</span>
            </li>
          ))}
        </ul>
      )}
      {recent.length > 0 && (
        <>
          <span className={cn(chip, 'font-semibold')}>{t('livePoints.studio.queue')}</span>
          <ul aria-label={t('livePoints.studio.queue')} className="flex shrink-0 gap-1.5">
            {recent.map(r => <li key={r.id} dir="auto" className={chip}><span className="truncate">{nameOf(r.title)}</span></li>)}
          </ul>
        </>
      )}
    </section>
  );
}
