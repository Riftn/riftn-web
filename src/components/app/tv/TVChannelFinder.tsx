/**
 * Find a channel: search, the country and genre filters, and the full list
 * of whatever is selected. Opens from the search icon on the picture, since
 * the TV page has no top bar to keep these in.
 *
 * @module components/app/tv/TVChannelFinder
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import Search from '@/components/ui/cut-icons/search';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { LiveDot } from '@/components/app/live/LiveDot';
import { cn } from '@/lib/utils';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  getAvailableCountries,
  getCountryFlag,
  searchTVChannels,
  TV_FILTER_STARRED,
  type TVChannel,
  type TVCountryFilter,
} from '@/lib/api/live-tv';
import { toggleChannelStar, useStarredChannelIds } from '@/lib/tv-starred';
import { TV_APP_COPY } from '@/lib/tv-app-copy';
import { TV_APP_PAGE } from '@/lib/tv-app';
import { TVCategoryFilter } from './TVCategoryFilter';

interface TVChannelFinderProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filter: TVCountryFilter;
  onFilterChange: (filter: TVCountryFilter) => void;
  /** The channels of the selected filter, in playing order. */
  channels: TVChannel[];
  currentId: string | null;
  onPick: (id: string, fromSearch: boolean) => void;
}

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

export function TVChannelFinder({ open, onOpenChange, filter, onFilterChange, channels, currentId, onPick }: TVChannelFinderProps) {
  const { t } = useTranslation();
  const starredIds = useStarredChannelIds();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 250).trim();
  const searching = debounced.length > 0;
  useEffect(() => { if (!open) setQuery(''); }, [open]);

  const { data: baseCountries = [] } = useQuery({
    queryKey: ['tv-countries'],
    queryFn: getAvailableCountries,
    staleTime: 5 * 60 * 1000,
    enabled: open,
  });
  const countries = !starredIds.length || !baseCountries.length
    ? baseCountries
    : [baseCountries[0], { id: TV_FILTER_STARRED, label: 'Your channels', count: starredIds.length }, ...baseCountries.slice(1)];

  const { data: found = [] } = useQuery({
    queryKey: ['tv-search', debounced],
    queryFn: () => searchTVChannels(debounced, 200),
    staleTime: 2 * 60 * 1000,
    enabled: open && searching,
  });
  const rows = searching ? found : channels;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[80dvh] max-h-[720px] w-full max-w-md flex-col gap-3 p-3">
        <DialogTitle className="sr-only">{t('common.search')}</DialogTitle>
        <div className="relative mr-9 sm:mr-8">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('tv.searchPlaceholder')}
            className="h-11 rounded-xl border-zinc-800 bg-zinc-900 pl-10 text-base sm:text-sm"
          />
        </div>

        {!searching && countries.length > 0 && (
          <TVCategoryFilter activeCountry={filter} onCountryChange={onFilterChange} countries={countries} />
        )}

        <div className="-mx-3 min-h-0 flex-1 overflow-y-auto">
          {rows.length === 0 && searching ? (
            <div className="px-6 py-12 text-center">
              <h3 className="mb-1 text-sm font-semibold text-white">{t('tv.noChannelsFound')}</h3>
              <p className="text-sm text-zinc-500">{t('tv.tryDifferentSearch')}</p>
            </div>
          ) : rows.map((channel, i) => {
            const starred = starredIds.includes(channel.id);
            const playing = channel.id === currentId;
            return (
              <div
                key={channel.id}
                className={cn('flex h-[52px] items-center border-b border-white/[0.08] pr-1', playing && 'bg-white/[0.07]')}
                style={i >= 14 ? { contentVisibility: 'auto', containIntrinsicSize: 'auto 52px' } : undefined}
              >
                <button
                  type="button"
                  onClick={() => onPick(channel.id, searching)}
                  className="flex h-full min-w-0 flex-1 items-center gap-3 px-3 text-left transition-transform active:scale-[0.985]"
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

        <Link to={TV_APP_PAGE} onClick={() => onOpenChange(false)} className="text-center text-xs font-semibold text-zinc-400 hover:text-white">
          {t('tvAppPage.getApp', { defaultValue: TV_APP_COPY.getApp })}
        </Link>
      </DialogContent>
    </Dialog>
  );
}
