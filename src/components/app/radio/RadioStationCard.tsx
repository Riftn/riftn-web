/**
 * Radio Station Card Component
 * ============================
 * One radio station: a glass card on Home's shelf, a plain row in the Radio list.
 * 
 * @module components/app/radio/RadioStationCard
 */

import { Loader2 } from "lucide-react";
import Radio from "@/components/ui/cut-icons/live";

import Play from "@/components/ui/cut-icons/play";
import Pause from "@/components/ui/cut-icons/pause";

import { cn } from '@/lib/utils';
import { useRadioPlayer } from '@/hooks/use-radio-player';
import type { RadioStation } from '@/lib/api/radio-browser';
import { RadioFavoriteButton } from './RadioFavorites';
import { getCustomLogo } from './radio-logos';
import { getCountryFlag, getPrimaryTags, formatBitrate } from '@/lib/api/radio-browser';


// Shared with the Favourites row; re-exported for the files that import it from here.
export { getCustomLogo };

interface RadioStationCardProps {
  station: RadioStation;
  /** One of a list: a plain row, not a card of its own. */
  row?: boolean;
}

export function RadioStationCard({ station, row }: RadioStationCardProps) {
  const { currentStation, isPlaying, isLoading, play, togglePlayPause } = useRadioPlayer();
  
  const isCurrentStation = currentStation?.stationuuid === station.stationuuid;
  const isThisPlaying = isCurrentStation && isPlaying;
  const isThisLoading = isCurrentStation && isLoading;
  
  const handleClick = () => {
    if (isCurrentStation) {
      togglePlayPause();
    } else {
      play(station);
    }
  };
  
  const tags = getPrimaryTags(station.tags);
  const bitrate = formatBitrate(station.bitrate);
  const countryFlag = getCountryFlag(station.countrycode);
  const customLogo = getCustomLogo(station.name);
  const logoSrc = customLogo || station.favicon;
  
  return (
    // A div, not a button: the favourite heart inside is a button of its own.
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleClick();
        }
      }}
      data-station-row
      className={row ? cn(
        'flex min-h-[64px] w-full cursor-pointer items-center gap-3 rounded-xl py-2.5 text-left transition-colors [@media(hover:hover)]:hover:bg-white/[0.06]',
        isCurrentStation && 'bg-white/[0.08]'
      ) : cn(
        'w-full bg-white/5 backdrop-blur-[24px] backdrop-saturate-[180%] border border-white/10',
        'rounded-2xl p-3 sm:p-4 flex gap-3 sm:gap-4 items-center',
        'hover:bg-white/10 transition-all duration-200 cursor-pointer text-left',
        isCurrentStation && 'ring-1 ring-white/20 bg-white/10'
      )}
    >
      {/* Station Logo */}
      <div className={cn('relative overflow-hidden flex-shrink-0 bg-zinc-800', row ? 'size-11 rounded-lg' : 'w-14 h-14 sm:w-16 sm:h-16 rounded-xl')}>
        {logoSrc ? (
          <img
            src={logoSrc}
            alt={station.name}
            className="w-full h-full object-cover"
            loading="lazy"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
            }}
          />
        ) : null}
        <div className={cn(
          'absolute inset-0 bg-zinc-800',
          logoSrc && 'hidden'
        )}>
          <Radio className="absolute inset-0 m-auto w-6 h-6 text-zinc-500" />
        </div>
        
        {/* Now Playing Indicator */}
        {isThisPlaying && (
          <div data-keep-dark="" className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <div className="flex items-end gap-0.5 h-4">
              <div className="w-1 bg-white rounded-full animate-pulse" style={{ height: '60%', animationDelay: '0ms' }} />
              <div className="w-1 bg-white rounded-full animate-pulse" style={{ height: '100%', animationDelay: '150ms' }} />
              <div className="w-1 bg-white rounded-full animate-pulse" style={{ height: '40%', animationDelay: '300ms' }} />
              <div className="w-1 bg-white rounded-full animate-pulse" style={{ height: '80%', animationDelay: '450ms' }} />
            </div>
          </div>
        )}
      </div>
      
      {/* Station Info */}
      <div className="flex-1 min-w-0">
        <h3 className={cn('font-semibold text-white truncate text-sm', !row && 'sm:text-base')}>
          {station.name}
        </h3>
        <div className="flex items-center gap-1.5 mt-0.5 text-slate-50">
          <span className={cn('flex-shrink-0', row ? 'text-sm' : 'text-base')}>{countryFlag}</span>
          {tags.length > 0 && (
            <span className={cn('text-zinc-400 text-xs truncate flex-1 min-w-0', !row && 'sm:text-sm')}>
              {tags.join(', ')}
            </span>
          )}
        </div>
        {bitrate && !row && (
          <div className="flex items-center gap-1.5 mt-1 text-zinc-500 text-xs">
            <span>{bitrate}</span>
          </div>
        )}
      </div>
      
      <RadioFavoriteButton station={station} className={row ? '-mr-3' : '-mr-1 sm:mr-0'} />

      {/* Play/Pause Button */}
      <div className={cn(
        'rounded-full flex items-center justify-center flex-shrink-0',
        row ? 'size-10' : 'w-10 h-10 sm:w-12 sm:h-12 bg-white/10 backdrop-blur-sm transition-colors',
        !row && (isCurrentStation ? 'bg-white/20' : 'hover:bg-white/20')
      )}>
        {isThisLoading ? (
          <Loader2 className="w-5 h-5 sm:w-6 sm:h-6 text-white animate-spin" />
        ) : isThisPlaying ? (
          <Pause className="w-5 h-5 sm:w-6 sm:h-6 text-white fill-white" />
        ) : (
          <Play className="w-5 h-5 sm:w-6 sm:h-6 text-white fill-white ml-0.5" />
        )}
      </div>
    </div>
  );
}
