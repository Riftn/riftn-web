/**
 * Early supporter badge
 * =====================
 * Beside the name on a profile, for anyone with at least one request on the
 * Requests board that shipped (Requests 4dbc2296). Tapping it opens a card
 * that says what it means (Requests f4227ed5) at the top; tapping that line
 * opens their latest shipped request. Nothing slides out beside the badge any
 * more (Requests 4f382bc0: the line sat next to the name).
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
        <Link
          to={data.latestId ? `/build?feature=${data.latestId}` : '/build'}
          onClick={() => setShown(false)}
          data-early-supporter-line
          className="block rounded-xl px-2 pb-2 pt-1 text-sm font-semibold hover:underline"
        >
          {myPlace >= 0 ? `${title} · ${placeLabel(myPlace)}` : title}
        </Link>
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
    </span>
  );
}

/** The badge itself: a glossy hammer inside a glowing gradient ring. */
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
          <linearGradient id={`${uid}m`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e0f0ff" />
            <stop offset="0.45" stopColor="#7c9cff" />
            <stop offset="1" stopColor="#5b3fd0" />
          </linearGradient>
          <linearGradient id={`${uid}h`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#d97706" />
            <stop offset="1" stopColor="#7c2d12" />
          </linearGradient>
          <clipPath id={`${uid}c`}>
            <circle cx="12" cy="12" r="9.2" />
          </clipPath>
        </defs>
        <circle cx="12" cy="12" r="10.4" fill="#0e0c1e" />
        <g clipPath={`url(#${uid}c)`}>
          {/* A tilted Thor-style hammer (Requests 991013dd: @usd's pick). */}
          <g transform="rotate(-35 12 12) translate(12 12.3) scale(0.86) translate(-12 -12.6)">
            <path d="M11.4 19.2c-1.5.2-1.5 2 .6 2s2.1-1.8.6-2" fill="none" stroke="#7c2d12" strokeWidth="0.55" strokeLinecap="round" />
            <rect x="11.05" y="10" width="1.9" height="8.2" rx="0.5" fill={`url(#${uid}h)`} />
            <path d="M11.05 11.7 12.95 11.1M11.05 13.1 12.95 12.5M11.05 14.5 12.95 13.9M11.05 15.9 12.95 15.3M11.05 17.3 12.95 16.7" stroke="#3b1d0b" strokeWidth="0.4" />
            <rect x="10.55" y="17.9" width="2.9" height="1.4" rx="0.45" fill={`url(#${uid}m)`} />
            <path d="M6.9 4H17.1L18.1 5V9.6L17.1 10.6H6.9L5.9 9.6V5Z" fill={`url(#${uid}m)`} />
            <path d="M6.9 4H17.1L18.1 5H5.9Z" fill="#ffffff" fillOpacity="0.55" />
            <path d="M5.9 9.6H18.1L17.1 10.6H6.9Z" fill="#0e0c1e" fillOpacity="0.35" />
            <rect x="10.3" y="5.6" width="3.4" height="3.4" rx="0.5" fill="none" stroke="#0e0c1e" strokeOpacity="0.45" strokeWidth="0.5" />
            <path d="M12 6.3 12.9 7.3 12 8.3 11.1 7.3Z" fill="#0e0c1e" fillOpacity="0.45" />
          </g>
        </g>
        <circle cx="12" cy="12" r="10.4" fill="none" stroke={`url(#${uid}r)`} strokeWidth="2" />
        {/* The glint on the ring's top left, as in the poster's example. */}
        <path d="M5.2 2.6 5.8 4.6 7.8 5.2 5.8 5.8 5.2 7.8 4.6 5.8 2.6 5.2 4.6 4.6Z" fill="#fff7d6" />
      </svg>
    </span>
  );
}
