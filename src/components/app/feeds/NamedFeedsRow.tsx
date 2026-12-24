import { useLayoutEffect, useRef } from 'react';
import { namedFeedLabel } from '@/i18n/named-feed-label';
import { useTranslation } from 'react-i18next';
import { useScrollFadeMask } from './useScrollFadeMask';
import { cn } from '@/lib/utils';
import { NAMED_FEEDS, type HomePostTypeValue, type NamedFeedValue } from '@/lib/feed-utils';

/**
 * Pulse · Read & discuss, Motion · Watch, Echo · Listen, Moderate · Vote on
 * bans: the named Home filters, one row of chips on top of the filter panel
 * that scrolls sideways on its own (snapping, edges fade like the other chip
 * rows; the panel itself never slides). Moderate swaps the post list for
 * Decentralized Moderation.
 * Tap one to show only its post types; tap it again to go back to everything.
 *
 * Chips carry data-filter-chip / data-active like the presets row, so every
 * theme paints them the same way.
 */
export function NamedFeedsRow({
  value,
  onSelect,
  className,
}: {
  value: HomePostTypeValue;
  onSelect: (next: NamedFeedValue | 'all') => void;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { style: fadeStyle } = useScrollFadeMask(scrollRef);
  // The picked feed starts in view (Moderate is past the edge on phones).
  // Sideways only: scrollIntoView would move the panel too.
  useLayoutEffect(() => {
    const row = scrollRef.current;
    const chip = row?.querySelector<HTMLElement>('[data-active="true"]');
    if (!row || !chip) return;
    const right = chip.offsetLeft + chip.offsetWidth;
    if (right > row.scrollLeft + row.clientWidth) row.scrollLeft = right - row.clientWidth;
  }, [value]);
  return (
    <div data-named-feeds className={cn('flex flex-col gap-2', className)}>
      <span className="text-xs uppercase tracking-wider text-zinc-500">{t('filters.namedFeeds', 'Feeds')}</span>
      <div className="relative overflow-x-clip">
      <div
        ref={scrollRef}
        data-no-swipe
        data-named-feeds-row
        className="flex gap-1.5 overflow-x-auto overscroll-x-contain snap-x snap-proximity scroll-px-0 scrollbar-hide"
        style={{ touchAction: 'pan-x pan-y', ...fadeStyle }}
      >
        {NAMED_FEEDS.map((feed) => {
          const name = namedFeedLabel(feed.value, i18n.language);
          const active = feed.value === value;
          const purpose = t(feed.purposeKey, feed.purpose);
          return (
            <button
              key={feed.value}
              type="button"
              data-filter-chip
              data-named-feed={feed.value}
              data-active={active ? 'true' : undefined}
              aria-pressed={active}
              aria-label={active ? t('filters.namedClear', { name, defaultValue: 'Clear {{name}}' }) : `${name} · ${purpose}`}
              onClick={() => onSelect(active ? 'all' : feed.value)}
              className={cn(
                'flex w-[8.5rem] flex-shrink-0 snap-start flex-col items-start rounded-xl px-3 py-1.5 text-left transition-colors',
                active
                  ? 'border border-white/30 bg-gradient-to-br from-white/20 via-white/10 to-white/5 text-white'
                  : 'border border-white/10 text-zinc-400 [@media(hover:hover)]:hover:text-white',
              )}
            >
              <span className="w-full truncate text-sm font-semibold">{name}</span>
              <span className={cn('w-full truncate text-[11px] leading-4', active ? 'text-zinc-400' : 'text-zinc-500')}>{purpose}</span>
            </button>
          );
        })}
      </div>
      </div>
    </div>
  );
}

export default NamedFeedsRow;
