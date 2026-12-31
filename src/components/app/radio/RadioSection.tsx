import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Radio Section Component
 * =======================
 * Main radio content section with genre filter and station list.
 * 
 * @module components/app/radio/RadioSection
 */

import { useState } from 'react';
import Search from "@/components/ui/cut-icons/search";

import { AppState } from '@/components/app/AppState';
import { useQuery } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { RadioStationCard } from './RadioStationCard';
import { RadioGenreFilter } from './RadioGenreFilter';
import { RadioFavoritesRow } from './RadioFavorites';
import { 
  getStationsByGenre, 
  searchStationsAdvanced,
  parseSearchQuery,
  type RadioGenreId,
  type RadioStation 
} from '@/lib/api/radio-browser';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { LoadFailed } from '@/components/app/LoadFailed';

interface RadioSectionProps {
  showFilters?: boolean;
}

export function RadioSection({ showFilters = false }: RadioSectionProps) {
  const { t: _copy } = _useCopy();
  const [activeGenre, setActiveGenre] = useState<RadioGenreId>('top');
  const [searchQuery, setSearchQuery] = useSurfaceDraft("components/app/radio/RadioSection.tsx:searchQuery", '');
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  
  const isSearching = debouncedSearch.length > 0;
  
  // Fetch stations by genre
  const { 
    data: genreStations, 
    isLoading: isLoadingGenre,
    error: genreError,
    refetch: refetchGenre,
  } = useQuery({
    queryKey: ['radio-stations', activeGenre],
    queryFn: () => getStationsByGenre(activeGenre, 50),
    staleTime: 5 * 60 * 1000, // 5 minutes
    enabled: !isSearching,
  });
  
  // Parse search query for country detection
  const parsedQuery = parseSearchQuery(debouncedSearch);
  
  // Search stations with advanced filtering
  const { 
    data: searchResults, 
    isLoading: isLoadingSearch,
    error: searchError,
    refetch: refetchSearch,
  } = useQuery({
    queryKey: ['radio-search', debouncedSearch],
    queryFn: () => searchStationsAdvanced({
      name: parsedQuery.name || undefined,
      countryCode: parsedQuery.countryCode,
      limit: 50,
    }),
    staleTime: 2 * 60 * 1000, // 2 minutes
    enabled: isSearching,
  });
  
  const stations: RadioStation[] = isSearching 
    ? (searchResults || []) 
    : (genreStations || []);
  
  const isLoading = isSearching ? isLoadingSearch : isLoadingGenre;
  const error = isSearching ? searchError : genreError;
  
  return (
    <div className="flex flex-col h-full">
      {/* Fixed Search & Genre Filter */}
      <div data-feed-chrome className="flex-shrink-0 space-y-3">
        {/* Search Bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-zinc-500" />
          <Input
            type="search"
            placeholder={_copy("copy.fa98312bf4cb", { defaultValue: "Search 50,000+ radio stations" })}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        
        {/* Hearted stations first; hidden while searching and until the first heart. */}
        {!isSearching && <RadioFavoritesRow className="pb-1" />}

        {/* Genre Filter (hidden when searching) */}
        {!isSearching && (
          <RadioGenreFilter 
            activeGenre={activeGenre} 
            onGenreChange={setActiveGenre} 
          />
        )}
        
        {/* Search Results Header */}
        {isSearching && (
          <div className="flex items-center gap-2 pb-2 text-sm text-zinc-400">
            <span>{parsedQuery.name
              ? parsedQuery.countryName
                ? _copy("copy.86d8609422b1", { defaultValue: 'Results for "{{value1}}" in {{value2}}', value1: parsedQuery.name, value2: parsedQuery.countryName })
                : _copy("copy.f92a1d03d6c9", { defaultValue: 'Results for "{{value1}}"', value1: parsedQuery.name })
              : parsedQuery.countryName
                ? _copy("copy.e2dd3ae51d1d", { defaultValue: "Results for all stations in {{value1}}", value1: parsedQuery.countryName })
                : _copy("copy.3ab4ef3270ba", { defaultValue: "Results for all stations" })}
            </span>
            {!isLoading && <span>{_copy("copy.dbafc0816473", { defaultValue: "({{count}} stations)", count: stations.length })}</span>}
          </div>
        )}
      </div>
      
      {/* Scrollable Station List */}
      <div data-station-list className="flex-1 pb-32">
        {/* Loading State */}
        {isLoading && (
          <PageRowsLoading rows={8} picture="size-11" className="gap-0" rowClassName="min-h-[64px]" />
        )}
        
        {/* Error State */}
        {error && !isLoading && (
          <LoadFailed icon="audio" size="section" onRetry={isSearching ? refetchSearch : refetchGenre} />
        )}
        
        {/* Empty State */}
        {!isLoading && !error && stations.length === 0 && (
          <AppState
            icon={isSearching ? 'search' : 'audio'}
            title={isSearching ? _copy("copy.e24b2ca5b6c2", { defaultValue: "No stations found" }) : _copy("copy.a2dbdf6b214a", { defaultValue: "No stations available" })}
            kind={isSearching ? 'search-empty' : 'empty'}
            size="section"
          />
        )}
        
        {/* Station List */}
        {!isLoading && !error && stations.length > 0 && (
          <div data-station-rows className="divide-y divide-white/[0.06]">
            {stations.map((station) => (
              <RadioStationCard key={station.stationuuid} station={station} row />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
