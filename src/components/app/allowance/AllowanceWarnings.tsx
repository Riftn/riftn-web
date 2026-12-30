import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { getPostQuota, type PostQuotaStatus } from '@/lib/api/dehub';
import { homePostsLeft, replayKeepsSec, replayRoom } from '@/lib/replay-room';
import { cn } from '@/lib/utils';

/** Opens beside the page: a post being written or a live must not be left for it. */
const ALLOWANCE = '/app/settings?highlight=daily-allowance';

/** While writing a public post: Home is nearly or fully used up for today. With a badge only text posts are counted. */
export function HomePostsWarning({ quota, text, className }: { quota: PostQuotaStatus | null | undefined; text: boolean; className?: string }) {
  const { t } = useTranslation();
  if (!quota || quota.textPostsPerDay <= 0 || (quota.tier && !text)) return null;
  const left = Math.max(0, quota.homePostsRemaining ?? quota.textPostsPerDay - quota.textPostsUsed);
  const state = homePostsLeft(left, quota.textPostsPerDay);
  if (state === 'plenty') return null;
  return (
    <a href={ALLOWANCE} target="_blank" rel="noopener" data-home-posts-left={state} className={cn('flex min-h-10 items-center text-[13px] leading-5 text-zinc-300 underline-offset-2 [@media(hover:hover)]:hover:underline', className)}>
      {state === 'none'
        ? t('dailyAllowance.homeUsed', 'No posts left on Home today. This one goes to your profile and followers.')
        : t('dailyAllowance.homeLow', { count: left, defaultValue: '{{count}} posts left on Home today' })}
    </a>
  );
}

/** While live: how long the replay still holds, once that is running out. */
export function ReplayRoomPill({ since, kbps, whole, className }: {
  /** When the live went on air. */
  since: number | null;
  /** What the live really weighs, where the browser knows it. */
  kbps?: number | null;
  /** A minted live is kept whole. */
  whole: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const on = !whole && since !== null;
  const { data: quota } = useQuery({
    queryKey: ['post-quota', walletAddress?.toLowerCase() ?? null],
    queryFn: getPostQuota,
    enabled: on && !!walletAddress,
    staleTime: 15_000,
    refetchInterval: 5 * 60_000,
  });
  const [now, setNow] = useState(() => Date.now());
  // The weight of the whole live so far: one weak minute must not move the end.
  const latest = useRef(kbps);
  latest.current = kbps;
  const weight = useRef({ sum: 0, samples: 0 });
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => {
      if (latest.current) weight.current = { sum: weight.current.sum + latest.current, samples: weight.current.samples + 1 };
      setNow(Date.now());
    }, 10_000);
    return () => window.clearInterval(id);
  }, [on]);

  const room = on && quota
    ? replayRoom((now - since) / 1000, replayKeepsSec(quota.mediaBytesPerDay - quota.mediaBytesUsed, weight.current.samples ? weight.current.sum / weight.current.samples : null))
    : { state: 'ok' as const };
  const full = room.state === 'full';
  const told = useRef(false);
  useEffect(() => {
    if (!full || told.current) return;
    told.current = true;
    toast(t('dailyAllowance.replayFullToast', 'Your replay is full. You are still live.'));
  }, [full, t]);

  if (room.state === 'ok') return null;
  return (
    <a href={ALLOWANCE} target="_blank" rel="noopener" data-replay-room={room.state} className={className}>
      {room.state === 'full'
        ? t('dailyAllowance.replayFull', 'Replay full')
        : t('dailyAllowance.replaySoon', { count: room.minutes, defaultValue: 'Replay full in {{count}} min' })}
    </a>
  );
}
