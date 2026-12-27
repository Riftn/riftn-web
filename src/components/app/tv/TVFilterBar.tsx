/**
 * The row at the top of the TV page: channel search and the filter chip.
 * Same parts as the Friends page row: a search field with a clear button,
 * and a chip beside it that opens the chooser.
 *
 * Typing lists matching channels under the field; picking one plays it.
 * The chip opens the filter chooser (All, Your channels, then themes such as
 * Movies, Sports and News, then countries, A to Z or by channel count), which
 * sets the channels the player moves through.
 *
 * @module components/app/tv/TVFilterBar
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Star } from 'lucide-react';
import Search from '@/components/ui/cut-icons/search';
import X from '@/components/ui/cut-icons/close';
import Check from '@/components/ui/cut-icons/check';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { LiveDot } from '@/components/app/live/LiveDot';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { PageTabs } from '@/components/app/page-kit/PageKit';
import {
  getAvailableCountries,
  sortTVFilterOptions,
  getCountryFlag,
  searchTVChannels,
  TV_FILTER_STARRED,
  themeOfFilter,
  type TVCategory,
  type TVChannel,
  type TVCountryFilter,
  type TVFilterSort,
  type TVTheme,
} from '@/lib/api/live-tv';
import { toggleChannelStar, useStarredChannelIds } from '@/lib/tv-starred';
import { TV_APP_COPY } from '@/lib/tv-app-copy';
import { TV_APP_PAGE } from '@/lib/tv-app';
import { LoadFailed } from '@/components/app/LoadFailed';

interface TVFilterBarProps {
  filter: TVCountryFilter;
  onFilterChange: (filter: TVCountryFilter) => void;
  currentId: string | null;
  /** A channel picked from the search results. */
  onPick: (id: string) => void;
  /** True while the results list or the chooser is open. */
  onActiveChange?: (active: boolean) => void;
  /** Sits before the search field, e.g. the back button. */
  leading?: ReactNode;
  className?: string;
}

const SORT_KEY = 'tv-filter-sort';

const THEME_KEYS: Record<TVTheme, string> = {
  business: 'tv.themeBusiness',
  entertainment: 'tv.themeEntertainment',
  education: 'tv.themeEducation',
  kids: 'tv.themeKids',
  movies: 'tv.filterMovies',
  music: 'tv.themeMusic',
  news: 'tv.themeNews',
  religious: 'tv.themeReligious',
  sports: 'tv.filterSports',
  other: 'tv.themeOther',
};

function readSort(): TVFilterSort {
  try { return localStorage.getItem(SORT_KEY) === 'count' ? 'count' : 'az'; } catch { return 'az'; }
}

const FIELD =
  'h-10 rounded-[10px] border border-white/10 bg-white/[0.05] text-white';

function RowLogo({ channel }: { channel: TVChannel }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-800">
      {channel.logo && !broken ? (
        <img src={channel.logo} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" onError={() => setBroken(true)} />
      ) : (
        <ThemedIcon icon="tv" alt="" className="h-5 w-5 object-contain opacity-70" />
      )}
    </span>
  );
}

export function TVFilterBar({ filter, onFilterChange, currentId, onPick, onActiveChange, leading, className }: TVFilterBarProps) {
  const { t } = useTranslation();
  const starredIds = useStarredChannelIds();
  const [query, setQuery] = useState('');
  const [resultsOpen, setResultsOpen] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const debounced = useDebouncedValue(query, 250).trim();
  const searching = debounced.length > 0;
  const showResults = resultsOpen && searching;
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => { onActiveChange?.(showResults || chooserOpen); }, [showResults, chooserOpen, onActiveChange]);

  // The results close on a tap anywhere outside the row.
  useEffect(() => {
    if (!showResults) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setResultsOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [showResults]);

  const { data: baseCountries = [] } = useQuery({
    queryKey: ['tv-countries'],
    queryFn: getAvailableCountries,
    staleTime: 5 * 60 * 1000,
  });
  const [sort, setSort] = useState<TVFilterSort>(readSort);
  const pickSort = (next: TVFilterSort) => {
    setSort(next);
    try { localStorage.setItem(SORT_KEY, next); } catch { /* private mode */ }
  };
  // Themes sort by the label the viewer reads, not the English one.
  const translated = baseCountries.map((c) => {
    const theme = themeOfFilter(c.id);
    return theme ? { ...c, label: t(THEME_KEYS[theme]) } : c;
  });
  const sorted = sortTVFilterOptions(translated, sort);
  const options: TVCategory[] = !starredIds.length || !sorted.length
    ? sorted
    : [sorted[0], { id: TV_FILTER_STARRED, label: 'Your channels', count: starredIds.length }, ...sorted.slice(1)];

  const label = (id: TVCountryFilter) => {
    if (id === 'all') return t('tv.filterCountry');
    if (id === TV_FILTER_STARRED) return t('tv.filterYourChannels');
    const theme = themeOfFilter(id);
    if (theme) return t(THEME_KEYS[theme]);
    return options.find((o) => o.id === id)?.label ?? id;
  };
  const optionLabel = (cat: TVCategory) => (cat.id === 'all' ? t('tv.filterAll') : label(cat.id));

  const { data: found = [], isFetching, isLoadingError, refetch } = useQuery({
    queryKey: ['tv-search', debounced],
    queryFn: () => searchTVChannels(debounced, 200),
    staleTime: 2 * 60 * 1000,
    enabled: searching,
  });

  const pick = (id: string) => {
    onPick(id);
    setResultsOpen(false);
    setQuery('');
  };

  return (
    <div ref={wrapRef} className={cn('relative flex items-center gap-2', className)}>
      {leading}
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setResultsOpen(true); }}
          onFocus={() => setResultsOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Escape') setResultsOpen(false); }}
          placeholder={t('tv.searchPlaceholder')}
          aria-label={t('tv.searchPlaceholder')}
          className={cn(FIELD, 'w-full pl-9 pr-8 text-[16px] placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm [&::-webkit-search-cancel-button]:hidden')}
        />
        {query && (
          <button
            type="button"
            aria-label={t('common.clear')}
            onClick={() => { setQuery(''); setResultsOpen(false); }}
            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 [@media(hover:hover)]:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setChooserOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${t('tv.filterCountry')}: ${optionLabel(options.find((o) => o.id === filter) ?? { id: filter, label: filter, count: 0 })}`}
        className={cn(
          FIELD,
          'max-w-[45%] shrink-0 gap-1.5 px-3 text-[13px] text-zinc-200 [@media(hover:hover)]:hover:bg-white/[0.1] [@media(hover:hover)]:hover:text-white',
          filter !== 'all' && 'font-semibold text-white',
        )}
      >
        {filter === TV_FILTER_STARRED && <Star className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden />}
        <span className="min-w-0 truncate">{label(filter)}</span>
        <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
      </Button>

      {showResults && (
        <div
          data-glass-menu
          role="listbox"
          aria-label={t('tv.searchPlaceholder')}
          className="absolute inset-x-0 top-full z-40 mt-2 max-h-[min(60dvh,480px)] overflow-y-auto overscroll-contain rounded-xl border border-white/10 bg-zinc-950/95 py-1"
        >
          {found.length === 0 && isLoadingError ? (
            <LoadFailed onRetry={refetch} />
          ) : found.length === 0 ? (
            <div className="px-6 py-8 text-center">
              {!isFetching && (
                <>
                  <h3 className="mb-1 text-sm font-semibold text-white">{t('tv.noChannelsFound')}</h3>
                  <p className="text-sm text-zinc-400">{t('tv.tryDifferentSearch')}</p>
                </>
              )}
            </div>
          ) : found.map((channel, i) => {
            const starred = starredIds.includes(channel.id);
            const playing = channel.id === currentId;
            return (
              <div
                key={channel.id}
                className={cn('flex h-[52px] items-center pr-1', playing && 'bg-white/[0.07]')}
                style={i >= 14 ? { contentVisibility: 'auto', containIntrinsicSize: 'auto 52px' } : undefined}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={playing}
                  onClick={() => pick(channel.id)}
                  className="flex h-full min-w-0 flex-1 items-center gap-3 px-3 text-left transition-transform active:scale-[0.985] [@media(hover:hover)]:hover:bg-white/[0.06]"
                >
                  <RowLogo channel={channel} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white">{channel.name}</span>
                    <span className="block truncate text-xs text-zinc-400">{getCountryFlag(channel.country)} {channel.country}</span>
                  </span>
                  {playing && <LiveDot />}
                </button>
                <button
                  type="button"
                  onClick={() => toggleChannelStar(channel.id)}
                  aria-pressed={starred}
                  aria-label={t(starred ? 'tv.unstarChannel' : 'tv.starChannel', { name: channel.name })}
                  className={cn('flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg transition-transform active:scale-[0.97]', starred ? 'text-white' : 'text-zinc-500')}
                >
                  <Star className={cn('h-4 w-4', starred && 'fill-current')} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={chooserOpen} onOpenChange={setChooserOpen}>
        <DialogContent className="flex max-h-[80dvh] w-full max-w-sm flex-col gap-2 p-3">
          <DialogTitle className="px-3 pt-1 text-[15px] font-semibold text-white">{t('tv.filterCountry')}</DialogTitle>
          <div role="group" className="px-1" aria-label={t('filters.sort')}>
            <PageTabs<TVFilterSort>
              size="sm"
              value={sort}
              onChange={pickSort}
              tabs={[
                { id: 'az', label: t('tv.sortAZ') },
                { id: 'count', label: t('tv.sortMostChannels') },
              ]}
            />
          </div>
          <div role="radiogroup" aria-label={t('tv.filterCountry')} className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
            {options.map((cat, i) => {
              const on = cat.id === filter;
              const heading = cat.kind && cat.kind !== options[i - 1]?.kind
                ? t(cat.kind === 'theme' ? 'tv.filterThemes' : 'tv.filterCountries')
                : null;
              return (
                <div key={cat.id}>
                {heading && (
                  <div className={cn('px-3 pb-1 text-[12px] font-semibold text-zinc-400', i > 0 && 'mt-1 border-t border-white/[0.08] pt-2')}>
                    {heading}
                  </div>
                )}
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => { onFilterChange(cat.id); setChooserOpen(false); }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-white [@media(hover:hover)]:hover:bg-white/[0.06]"
                >
                  {cat.id === TV_FILTER_STARRED && <Star className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden />}
                  {cat.kind === 'country' && <span aria-hidden>{getCountryFlag(cat.id)}</span>}
                  <span className="min-w-0 flex-1 truncate">{optionLabel(cat)}</span>
                  <span className="shrink-0 text-[12px] tabular-nums text-zinc-400">{formatCount(cat.count)}</span>
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center">{on && <Check className="h-4 w-4" />}</span>
                </button>
                </div>
              );
            })}
          </div>
          <Link to={TV_APP_PAGE} onClick={() => setChooserOpen(false)} className="pt-1 text-center text-xs font-semibold text-zinc-400 [@media(hover:hover)]:hover:text-white">
            {t('tvAppPage.getApp', { defaultValue: TV_APP_COPY.getApp })}
          </Link>
        </DialogContent>
      </Dialog>
    </div>
  );
}
