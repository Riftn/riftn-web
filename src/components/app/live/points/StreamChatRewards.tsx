import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getStreamRewards } from '@/lib/api/dehub/live-rewards';
import { watchLiveRoomEvents } from '@/lib/api/dehub/stream-presence';
import { formatCount } from '@/lib/format-count';
import { PointsIcon } from './PointsIcon';
import { useRewardNames } from './useRewardNames';

const CHIP_ROW = 'flex min-w-0 flex-1 flex-wrap gap-1 max-h-[4.25rem] overflow-y-auto';
const CHIP = 'flex min-w-0 max-w-full items-center gap-1 rounded-full bg-white/15 px-2 py-0.5';

export function StreamChatRewards({ streamId }: { streamId: string }) {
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
  if (!data?.live || (!data.rewards.length && !recent.length)) return null;
  return (
    <section data-stream-chat-rewards aria-label={t('livePoints.title')}
      className="my-1 min-w-0 shrink-0 space-y-1 rounded-lg bg-black/55 px-2 py-1.5 text-xs text-white">
      {data.rewards.length > 0 && (
        <div className="flex items-start gap-2">
          <span className="shrink-0 py-0.5 font-semibold">{t('livePoints.rewards')}</span>
          {/* Each offer is its own chip and the row wraps, so a long list never cuts an offer in half. */}
          <ul aria-label={t('livePoints.rewards')} className={CHIP_ROW}>
            {data.rewards.map(r => (
              <li key={r.id} className={CHIP}>
                <span dir="auto" className="truncate">{nameOf(r.title)}</span>
                <PointsIcon className="h-3 w-3 shrink-0" />
                <span className="shrink-0 tabular-nums">{formatCount(r.cost)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {recent.length > 0 && (
        <div className="flex items-start gap-2">
          <span className="shrink-0 py-0.5 font-semibold">{t('livePoints.studio.queue')}</span>
          <ul aria-label={t('livePoints.studio.queue')} className={CHIP_ROW}>
            {recent.map(r => <li key={r.id} dir="auto" className={CHIP}><span className="truncate">{nameOf(r.title)}</span></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
