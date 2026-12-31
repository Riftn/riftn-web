import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getPostQuota, type PostQuotaStatus } from '@/lib/api/dehub';
import { openBadgeShowcase } from '@/lib/badge-showcase';
import { formatCount } from '@/lib/format-count';
import { formatBytes } from '@/lib/api/dehub/drive';
import { spanText } from '@/lib/short-span';
import { badgeImage } from '@/lib/staking-badges';
import { SettingsGroup, SettingsRow } from './SettingsRow';

const DAY = 86_400_000;

/** Time until the allowance starts again, at midnight UTC. Asks again once it has. */
function useReset(onReset: () => void) {
  const [now, setNow] = useState(() => Date.now());
  const day = useRef(Math.floor(now / DAY));
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const today = Math.floor(now / DAY);
    if (today === day.current) return;
    day.current = today;
    onReset();
  }, [now, onReset]);
  const minutes = Math.ceil((DAY - (now % DAY)) / 60_000);
  const hour = Math.floor(minutes / 60);
  return hour ? spanText({ hour, minute: minutes % 60 }) : spanText({ minute: minutes });
}

function Meter({ label, left, total, show }: { label: string; left: number; total: number; show: (value: number) => string }) {
  const { t } = useTranslation();
  const text = t('dailyAllowance.left', { defaultValue: '{{left}} of {{total}} left', left: show(left), total: show(total) });
  return (
    <div className="py-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 font-medium leading-5 text-white">{label}</span>
        <span className="shrink-0 text-sm tabular-nums text-zinc-400">{text}</span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={left} aria-valuetext={text} className="mt-2 h-1.5 overflow-hidden rounded-full text-white [background:color-mix(in_srgb,currentColor_14%,transparent)]">
        <span className="block h-full rounded-full [background:currentColor] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${total > 0 ? (left / total) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

/** The day is counted to the byte: what is left of a full one can be less than one. */
const size = (bytes: number) => (bytes >= 1024 * 1024 ? formatBytes(bytes) : '0 GB');
const within = (value: number, total: number) => Math.max(0, Math.min(total, value));

/** Settings > Profile: what is left of today's posts on Home and uploads. The server counts, this only shows it. */
export function DailyAllowanceSetting() {
  const { walletAddress, isAuthenticated } = useAuth();
  const { data, refetch } = useQuery({
    queryKey: ['post-quota', walletAddress?.toLowerCase() ?? null],
    queryFn: getPostQuota,
    enabled: isAuthenticated && !!walletAddress,
    staleTime: 15_000,
  });
  return data ? <Allowance quota={data} onReset={refetch} /> : null;
}

function Allowance({ quota, onReset }: { quota: PostQuotaStatus; onReset: () => void }) {
  const { t } = useTranslation();
  const time = useReset(onReset);
  const badge = useRef<HTMLSpanElement>(null);
  const art = quota.tier ? badgeImage(quota.tier) : null;
  return (
    <SettingsGroup title={t('dailyAllowance.title', 'Daily allowance')} anchor="daily-allowance">
      <SettingsRow
        as={quota.tier ? 'button' : 'div'}
        icon={<span ref={badge} className="grid size-5 place-items-center">{art ? <img src={art} alt="" className="object-contain" /> : <BadgeCheck />}</span>}
        title={quota.tier ?? t('agents.noBadge', 'No badge')}
        onClick={quota.tier ? () => openBadgeShowcase(quota.tier, badge.current) : undefined}
        action={<span className="text-sm tabular-nums text-zinc-400">{t('dailyAllowance.resets', { defaultValue: 'Resets in {{time}}', time })}</span>}
      />
      <Meter label={quota.tier ? t('dailyAllowance.textPosts', 'Text posts on Home') : t('dailyAllowance.posts', 'Posts on Home')} total={quota.textPostsPerDay} show={formatCount}
        left={within(quota.homePostsRemaining ?? quota.textPostsPerDay - quota.textPostsUsed, quota.textPostsPerDay)} />
      <Meter label={t('dailyAllowance.uploads', 'Uploads and replays')} total={quota.mediaBytesPerDay} show={size}
        left={within(quota.mediaBytesPerDay - quota.mediaBytesUsed, quota.mediaBytesPerDay)} />
    </SettingsGroup>
  );
}
