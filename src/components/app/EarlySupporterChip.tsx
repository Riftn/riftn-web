/**
 * Early supporter badge
 * =====================
 * Beside the name on a profile, for anyone with at least one request on the
 * Requests board that shipped (Requests 4dbc2296). Tapping it slides out
 * what it means (Requests f4227ed5: a bare icon that jumped to Build made no
 * sense); tapping that line opens their latest shipped request.
 *
 * It used to be a grey "Early supporter" text chip; it is now one special
 * badge right by the name's badge, in the look the poster sent (Requests
 * 9659bb18): a figure inside a glowing amber-pink-violet-cyan ring.
 *
 * Tapping the badge also drops a small card with the three posters who have
 * the most shipped requests, crown first (Requests 8b51a56c). If this
 * profile is one of them, its place shows in the slid-out line too.
 *
 * The chip itself came out with a one-day head start for the person who
 * asked for it, so it rides useEarlyAccess like any feature built from a
 * request.
 *
 * @module components/app/EarlySupporterChip
 */

import { useId, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useEarlyAccess, useEarlySupporter, useTopSupporters } from '@/hooks/use-early-access';
import { EARLY_SUPPORTER_OPEN_BY, EARLY_SUPPORTER_REQUEST_ID } from '@/lib/early-access';
import { PROFILE_BADGE_SIZE } from '@/lib/badge-poster-bounds';
import { formatCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import '@/styles/badge-museum.css';

interface EarlySupporterChipProps {
  /** Wallet of the person whose profile is on screen. */
  address?: string | null;
  /** Their username, for a few old requests saved under it. */
  username?: string | null;
  className?: string;
}

export function EarlySupporterChip({ address, username, className }: EarlySupporterChipProps) {
  const { t } = useTranslation();
  const open = useEarlyAccess(EARLY_SUPPORTER_REQUEST_ID, EARLY_SUPPORTER_OPEN_BY);
  const { data } = useEarlySupporter(address, username, open);
  const [shown, setShown] = useState(false);
  const top = useTopSupporters(open && shown);

  if (!open || !data || data.shipped < 1) return null;

  const title = t('features.earlySupporter.title', {
    defaultValue: 'Early supporter: {{value}} of their requests shipped',
    value: formatCount(data.shipped),
  });
  const me = (address || '').toLowerCase();
  const myPlace = top.data ? top.data.findIndex(row => row.key === me) : -1;
  const placeLabel = (i: number) =>
    t(`features.earlySupporter.place${i + 1}`, { defaultValue: ['1st', '2nd', '3rd'][i] });

  return (
    <span
      data-early-supporter-chip
      className={cn('inline-flex h-8 flex-none items-center rounded-lg text-[13px] font-semibold leading-none', className)}
      style={{ '--bm-c': '200 90 240' } as CSSProperties}
    >
      <Popover open={shown} onOpenChange={setShown}>
      <PopoverTrigger asChild>
      <button
        type="button"
        aria-label={title}
        aria-expanded={shown}
        title={title}
        className="inline-flex h-8 items-center rounded-lg transition-transform duration-200 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
      >
        <EarlySupporterBadgeArt size={PROFILE_BADGE_SIZE} />
      </button>
      </PopoverTrigger>
      <PopoverContent
        data-glass-menu
        data-top-supporters
        align="start"
        sideOffset={8}
        collisionPadding={12}
        onOpenAutoFocus={e => e.preventDefault()}
        className="w-64 rounded-2xl p-2"
      >
        <p className="px-2 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wide opacity-70">
          {t('features.earlySupporter.top', 'Top supporters')}
        </p>
        <ol className="flex flex-col gap-0.5">
          {(top.data ?? [null, null, null]).map((row, i) => (
            <li key={row?.key ?? i}>
              <Link
                to={row?.username ? profilePath(row.username) : '#'}
                onClick={() => setShown(false)}
                data-current={row?.key === me || undefined}
                className={cn(
                  'flex h-11 items-center gap-2.5 rounded-xl px-2 text-sm transition-colors hover:bg-white/10',
                  row?.key === me && 'bg-white/10 font-semibold',
                )}
              >
                <span aria-hidden className="w-6 text-center text-lg leading-none">{['👑', '🥈', '🥉'][i]}</span>
                <span className="min-w-0 flex-1 truncate">
                  {row ? `@${row.username ?? row.key.slice(0, 6)}` : <span className="inline-block h-3 w-24 animate-pulse rounded bg-current opacity-20" />}
                  <span className="ml-1.5 text-xs font-normal opacity-60">{placeLabel(i)}</span>
                </span>
                {row && (
                  <span className="flex-none text-xs tabular-nums opacity-80">
                    {t('features.earlySupporter.shipped', { defaultValue: '{{value}} shipped', value: formatCount(row.shipped) })}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ol>
      </PopoverContent>
      </Popover>
      <Link
        to={data.latestId ? `/build?feature=${data.latestId}` : '/build'}
        tabIndex={shown ? 0 : -1}
        aria-hidden={!shown}
        className="bm-cat-label hover:underline"
      >
        {myPlace >= 0 ? `${title} · ${placeLabel(myPlace)}` : title}
      </Link>
    </span>
  );
}

/** The badge itself: a glossy figure inside a glowing gradient ring. */
export function EarlySupporterBadgeArt({ size }: { size: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <span
      aria-hidden
      data-early-supporter-badge
      className="bm-medal"
      data-earned
      style={{ width: size, height: size, '--bm-c': '200 90 240' } as CSSProperties}
    >
      <span className="bm-glow" />
      <svg className="bm-face" width={size} height={size} viewBox="0.6 0.6 22.8 22.8">
        <defs>
          <linearGradient id={`${uid}r`} x1="0.1" y1="0.05" x2="0.9" y2="0.95">
            <stop offset="0" stopColor="#fbbf24" />
            <stop offset="0.35" stopColor="#ec4899" />
            <stop offset="0.65" stopColor="#8b5cf6" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
          <radialGradient id={`${uid}p`} cx="35%" cy="25%" r="85%">
            <stop offset="0" stopColor="#bfe3ff" />
            <stop offset="0.45" stopColor="#4f7dff" />
            <stop offset="1" stopColor="#6d28d9" />
          </radialGradient>
          <clipPath id={`${uid}c`}>
            <circle cx="12" cy="12" r="9.2" />
          </clipPath>
        </defs>
        <circle cx="12" cy="12" r="10.4" fill="#0e0c1e" />
        <g clipPath={`url(#${uid}c)`}>
          <circle cx="12" cy="9.2" r="3.4" fill={`url(#${uid}p)`} />
          <path d="M5.4 20.5C5.8 15.6 8.4 13.6 12 13.6S18.2 15.6 18.6 20.5Z" fill={`url(#${uid}p)`} />
        </g>
        <circle cx="12" cy="12" r="10.4" fill="none" stroke={`url(#${uid}r)`} strokeWidth="2" />
        {/* The glint on the ring's top left, as in the poster's example. */}
        <path d="M5.2 2.6 5.8 4.6 7.8 5.2 5.8 5.8 5.2 7.8 4.6 5.8 2.6 5.2 4.6 4.6Z" fill="#fff7d6" />
      </svg>
    </span>
  );
}
