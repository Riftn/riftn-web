/** Search, filters and order for the Arcade's games: on the list, and in a window over the street. */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Search from '@/components/ui/cut-icons/search';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ANY, factsOf, findGames, GENRES, SORTS, WAYS, type Genre, type Look, type Sort as Order, type Way } from '@/config/arcade-finder';
import { cn } from '@/lib/utils';
import type { ArcadePlace } from './arcade-places';
import { smallArt } from './arcade-view';

function useWords() {
  const { t } = useTranslation();
  return useMemo(() => ({
    way: { single: t('arcade.waySingle', 'Single player'), multi: t('arcade.wayMulti', 'Multiplayer'), online: t('arcade.wayOnline', 'Online') } as Record<Way, string>,
    genre: {
      action: t('arcade.genreAction', 'Action'), strategy: t('arcade.genreStrategy', 'Strategy'), puzzle: t('arcade.genrePuzzle', 'Puzzle'), table: t('arcade.genreTable', 'Board and cards'),
      explore: t('arcade.genreExplore', 'Explore'), casual: t('arcade.genreCasual', 'Casual'), social: t('arcade.genreSocial', 'Social'),
    } as Record<Genre, string>,
    sort: { street: t('arcade.sortStreet', 'Street order'), newest: t('arcade.sortNewest', 'Newest'), name: t('arcade.sortName', 'A to Z'), creator: t('arcade.sortCreator', 'By creator') } as Record<Order, string>,
  }), [t]);
}

/** What somebody is looking for, and the games that fit. */
export function useArcadeFinder(places: ArcadePlace[]) {
  const [look, setLook] = useState<Look>(ANY);
  const words = useWords();
  const found = useMemo(() => findGames(places, (place) => {
    const { genre, ways } = factsOf(place.id);
    return { id: place.id, title: place.title, line: place.line, creator: place.maker.name, handle: place.maker.handle, words: [words.genre[genre], ...ways.map((way) => words.way[way])].join(' ') };
  }, look), [places, look, words]);
  return { look, found, change: (next: Partial<Look>) => setLook((now) => ({ ...now, ...next })), clear: () => setLook((now) => ({ ...ANY, sort: now.sort })) };
}
type Finder = ReturnType<typeof useArcadeFinder>;

function Pick({ label, value, options, onPick }: { label: string; value: string; options: [string, string][]; onPick: (value: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="secondary" className="min-h-11 min-w-0 flex-1 justify-between gap-1 px-2.5 sm:flex-none sm:px-3" aria-label={`${label}: ${options.find(([key]) => key === value)?.[1]}`}>
          <span className="min-w-0 truncate">{value === options[0][0] ? label : options.find(([key]) => key === value)?.[1]}</span><ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[50dvh] overflow-y-auto">
        <DropdownMenuRadioGroup value={value} onValueChange={onPick}>
          {options.map(([key, words]) => <DropdownMenuRadioItem key={key} value={key} className="min-h-11">{words}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ArcadeFinderBar({ finder, places, focus, onEnter }: { finder: Finder; places: ArcadePlace[]; focus?: boolean; onEnter?: () => void }) {
  const { t } = useTranslation();
  const words = useWords();
  const { look, change } = finder;
  const creators = useMemo(() => [...new Set(places.map((place) => place.maker.name))].sort((a, b) => a.localeCompare(b)), [places]);
  // Only what is there to be found.
  const genres = GENRES.filter((genre) => places.some((place) => factsOf(place.id).genre === genre));
  const chip = (key: string, on: boolean, label: string, press: () => void) => (
    <button key={key} type="button" data-filter-chip data-active={on ? 'true' : 'false'} aria-pressed={on} onClick={press}
      className={cn('min-h-11 shrink-0 rounded-lg px-3 text-[13px] font-semibold transition-colors sm:min-h-9', on ? 'bg-white text-black' : 'bg-zinc-800 text-zinc-200 [@media(hover:hover)]:hover:bg-zinc-700')}>{label}</button>
  );
  return (
    <div className="flex min-w-0 flex-col gap-3" role="search">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-400" aria-hidden />
          <Input type="search" enterKeyHint="search" autoFocus={focus} value={look.query} maxLength={60} placeholder={t('arcade.findHint', 'Search games and creators')} aria-label={t('arcade.findHint', 'Search games and creators')}
            onChange={(event) => change({ query: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') onEnter?.(); }}
            className="h-11 rounded-[10px] border-zinc-700 bg-zinc-800 ps-10 text-base text-white placeholder:text-zinc-400 sm:text-sm" />
        </div>
        <div className="flex min-w-0 gap-2">
          <Pick label={t('arcade.genre', 'Genre')} value={look.genre ?? ''} options={[['', t('arcade.allGenres', 'All genres')], ...genres.map((genre): [string, string] => [genre, words.genre[genre]])]} onPick={(genre) => change({ genre: (genre || null) as Genre | null })} />
          <Pick label={t('arcade.creator', 'Creator')} value={look.creator ?? ''} options={[['', t('arcade.allCreators', 'All creators')], ...creators.map((name): [string, string] => [name, name])]} onPick={(name) => change({ creator: name || null })} />
          <Pick label={t('arcade.sort', 'Sort')} value={look.sort} options={SORTS.map((sort) => [sort, words.sort[sort]])} onPick={(sort) => change({ sort: sort as Order })} />
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap gap-2">
        {WAYS.map((way) => chip(way, look.way === way, words.way[way], () => change({ way: look.way === way ? null : way })))}
      </div>
    </div>
  );
}

export function NoGames({ finder }: { finder: Finder }) {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex flex-col items-center gap-4 py-10 text-center">
      <p className="text-[15px] font-semibold text-white">{t('arcade.noGames', 'No games match')}</p>
      <Button type="button" variant="secondary" className="min-h-11" onClick={finder.clear}>{t('arcade.clearFilters', 'Clear filters')}</Button>
    </div>
  );
}

/** Over the street: pick a game and you are taken to its door. */
export function FindOnStreet({ places, open, onOpen, onPick, onList }: { places: ArcadePlace[]; open: boolean; onOpen: (open: boolean) => void; onPick: (place: ArcadePlace) => void; onList: () => void }) {
  const { t } = useTranslation();
  const words = useWords();
  const finder = useArcadeFinder(places);
  const pick = (place: ArcadePlace | undefined) => { if (!place) return; onOpen(false); onPick(place); };
  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogContent aria-describedby={undefined} className="flex h-[86dvh] flex-col gap-4 p-4 sm:h-[min(720px,86dvh)] sm:max-w-2xl sm:p-5">
        <DialogTitle className="pe-10 text-lg font-semibold sm:-mt-1">{t('arcade.find', 'Find a game')}</DialogTitle>
        <ArcadeFinderBar finder={finder} places={places} onEnter={() => pick(finder.found[0])} focus={window.matchMedia('(hover: hover) and (pointer: fine)').matches} />
        {finder.found.length ? (
          <ul className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {finder.found.map((place) => {
              const { genre, ways } = factsOf(place.id);
              return (
                <li key={place.id}>
                  <button type="button" data-find={place.id} onClick={() => pick(place)} className="flex w-full min-w-0 items-center gap-3 rounded-[10px] p-2 text-start transition-colors [@media(hover:hover)]:hover:bg-white/10">
                    <img src={smallArt(place.art) ?? place.art} alt="" width={96} height={54} loading="lazy" decoding="async" className="h-[54px] w-24 shrink-0 rounded-lg bg-black object-cover" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[15px] font-semibold leading-5 text-white">{place.title}</span>
                      <span className="truncate text-[13px] leading-[18px] text-zinc-300">{place.maker.name}</span>
                      <span className="truncate text-[13px] leading-[18px] text-zinc-400">{[words.genre[genre], ...ways.filter((way) => way !== 'multi' || !ways.includes('online')).map((way) => words.way[way])].join(' · ')}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="p-2"><Button type="button" variant="secondary" className="min-h-11 w-full" onClick={() => { onOpen(false); onList(); }}>{t('arcade.allGames', 'All games')}</Button></li>
          </ul>
        ) : <NoGames finder={finder} />}
      </DialogContent>
    </Dialog>
  );
}
