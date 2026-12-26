/**
 * Radio favourites: the heart on a station and the Favourites row at the top
 * of Radio. The list lives in lib/radio-favorites; this pushes every change to
 * the account so it follows the person to the app and their other devices.
 *
 * @module components/app/radio/RadioFavorites
 */

import { useCallback, useEffect, useState } from 'react';
import { useTranslation as _useCopy } from 'react-i18next';
import { Heart } from 'lucide-react';
import Radio from '@/components/ui/cut-icons/live';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useRadioPlayer } from '@/hooks/use-radio-player';
import type { RadioStation } from '@/lib/api/radio-browser';
import {
  RADIO_FAVORITES_PREF_KEY,
  isRadioFavorite,
  migrateLegacyLikedStations,
  toggleRadioFavorite,
  useRadioFavorites,
} from '@/lib/radio-favorites';
import { getCustomLogo } from './radio-logos';

/** Toggle one station and push the new list to the account. */
export function useToggleRadioFavorite() {
  const prefs = useUserPreferences();
  const { t: _copy } = _useCopy();
  return useCallback((station: RadioStation) => {
    const before = isRadioFavorite(station.stationuuid);
    const next = toggleRadioFavorite(station);
    prefs?.setPref(RADIO_FAVORITES_PREF_KEY, [...next]);
    toast.success(before
      ? _copy('music.radioFavoriteRemoved', { defaultValue: 'Removed from favourites' })
      : _copy('music.radioFavoriteAdded', { defaultValue: 'Added to favourites' }), { id: 'radio-favorite' });
  }, [prefs, _copy]);
}

export function useIsRadioFavorite(stationuuid: string): boolean {
  const list = useRadioFavorites();
  return list.some((s) => s.stationuuid === stationuuid);
}

/**
 * The heart. A real button of its own (never inside another button), 44px
 * target, stops the tap from also playing the station.
 */
export function RadioFavoriteButton({ station, className, iconClassName, glass }: {
  station: RadioStation;
  className?: string;
  iconClassName?: string;
  /** On the System hero: the same glass square as Share next to it. */
  glass?: boolean;
}) {
  const { t: _copy } = _useCopy();
  const on = useIsRadioFavorite(station.stationuuid);
  const toggle = useToggleRadioFavorite();
  return (
    <button
      type="button"
      data-radio-favorite
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        toggle(station);
      }}
      aria-pressed={on}
      aria-label={on
        ? _copy('music.radioRemoveFavorite', { defaultValue: 'Remove {{name}} from favourites', name: station.name })
        : _copy('music.radioAddFavorite', { defaultValue: 'Add {{name}} to favourites', name: station.name })}
      data-cinematic-glass={glass ? '' : undefined}
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-white transition-transform active:scale-[0.97]',
        !glass && '[@media(hover:hover)]:hover:bg-white/10',
        className,
      )}
    >
      <Heart
        aria-hidden
        className={cn('h-5 w-5', on ? 'fill-red-500 text-red-500' : 'text-white/70', iconClassName)}
      />
    </button>
  );
}

function FavoriteTile({ station }: { station: RadioStation }) {
  const { t: _copy } = _useCopy();
  const { currentStation, isPlaying, play, togglePlayPause } = useRadioPlayer();
  const [failed, setFailed] = useState(false);
  const current = currentStation?.stationuuid === station.stationuuid;
  const playing = current && isPlaying;
  const logo = failed ? undefined : getCustomLogo(station.name) || station.favicon || undefined;
  return (
    <button
      type="button"
      data-radio-favorite-tile
      onClick={() => (current ? togglePlayPause() : play(station))}
      aria-label={playing
        ? _copy('copy.7a4ebea4b617', { defaultValue: 'Pause {{value1}}', value1: station.name })
        : _copy('copy.f2598220db3e', { defaultValue: 'Play {{value1}}', value1: station.name })}
      aria-current={current || undefined}
      className="flex w-[76px] shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-[0.97]"
    >
      <span className={cn(
        'relative h-16 w-16 overflow-hidden rounded-xl bg-zinc-800',
        current && 'ring-2 ring-[rgb(var(--tint-accent,255_255_255))]',
      )}>
        {logo ? (
          <img src={logo} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setFailed(true)} />
        ) : (
          <span className="flex h-full w-full items-center justify-center"><Radio className="h-6 w-6 text-zinc-500" /></span>
        )}
        {playing && (
          <span data-keep-dark className="absolute inset-0 flex items-end justify-center gap-0.5 bg-black/50 pb-4">
            {[0.6, 1, 0.4, 0.8].map((h, i) => (
              <span key={i} className="w-1 rounded-full bg-white animate-pulse" style={{ height: `${16 * h}px`, animationDelay: `${i * 150}ms` }} />
            ))}
          </span>
        )}
      </span>
      <span className="block w-full truncate text-xs font-medium text-white">{station.name}</span>
    </button>
  );
}

/**
 * The Favourites row at the top of Radio. Hidden until the first heart, so
 * nobody gets an empty shelf.
 */
export function RadioFavoritesRow({ className, inset = 'px-0' }: { className?: string; inset?: string }) {
  const { t: _copy } = _useCopy();
  const favorites = useRadioFavorites();
  const prefs = useUserPreferences();

  useEffect(() => {
    void migrateLegacyLikedStations().then((next) => {
      if (next) prefs?.setPref(RADIO_FAVORITES_PREF_KEY, [...next]);
    });
  }, [prefs]);

  if (!favorites.length) return null;
  return (
    <section data-radio-favorites aria-label={_copy('music.radioFavorites', { defaultValue: 'Favourites' })} className={className}>
      <div className={cn('flex items-center gap-1.5 pb-2', inset)}>
        <Heart aria-hidden className="h-4 w-4 fill-red-500 text-red-500" />
        <h3 className="text-[15px] font-semibold text-white">{_copy('music.radioFavorites', { defaultValue: 'Favourites' })}</h3>
      </div>
      <div data-no-swipe className={cn('flex gap-3 overflow-x-auto pb-1 scrollbar-hide', inset)}>
        {favorites.map((station) => (
          <FavoriteTile key={station.stationuuid} station={station} />
        ))}
      </div>
    </section>
  );
}
