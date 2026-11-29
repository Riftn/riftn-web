/**
 * TV Category Filter Component
 * ============================
 * Horizontal scrollable country pills for TV channels.
 * Dynamically built from available channel data.
 * 
 * @module components/app/tv/TVCategoryFilter
 */

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import {
  TV_FILTER_MOVIES,
  TV_FILTER_SPORTS,
  TV_FILTER_STARRED,
  type TVCategory,
  type TVCountryFilter,
} from '@/lib/api/live-tv';
import { Star } from 'lucide-react';
import { SwipeableCarousel } from '@/components/app/SwipeableCarousel';

import { formatCount } from '@/lib/format-count';
interface TVCategoryFilterProps {
  activeCountry: TVCountryFilter;
  onCountryChange: (country: TVCountryFilter) => void;
  countries: TVCategory[];
}

export function TVCategoryFilter({ 
  activeCountry, 
  onCountryChange,
  countries,
}: TVCategoryFilterProps) {
  const { t } = useTranslation();
  return (
    <div className="relative">
      {/* The scroll classes live on the carousel itself so it is the element
          that overflows — the edge fade measures the scroller it is applied
          to, and the wrapper never scrolled. */}
      <SwipeableCarousel fadeEdges className="flex gap-2 overflow-x-auto scrollbar-hide pr-8">
        {countries.map((cat) => (
            <button
              key={cat.id}
              onClick={() => onCountryChange(cat.id)}
              className={cn(
                'flex-shrink-0 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap',
                activeCountry === cat.id
                  ? 'bg-white text-black'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              )}
            >
              {/* Country names come from the channel data; All and the pinned
                  filters (Your channels, Movies, Sports) are ours. */}
              {cat.id === TV_FILTER_STARRED && (
                <Star className="inline-block w-3.5 h-3.5 mr-1 -mt-0.5 fill-current" aria-hidden />
              )}
              {cat.id === 'all'
                ? t('tv.filterAll')
                : cat.id === TV_FILTER_STARRED
                  ? t('tv.filterYourChannels')
                  : cat.id === TV_FILTER_MOVIES
                    ? t('tv.filterMovies')
                    : cat.id === TV_FILTER_SPORTS
                      ? t('tv.filterSports')
                      : cat.label}
              {cat.id !== 'all' && (
                <span className={cn(
                  'ml-1 text-[10px]',
                  activeCountry === cat.id ? 'text-black/50' : 'text-zinc-500'
                )}>
                  {formatCount(cat.count)}
                </span>
              )}
            </button>
        ))}
      </SwipeableCarousel>
    </div>
  );
}