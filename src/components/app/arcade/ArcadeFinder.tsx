/** Search, filters and order for the Arcade's games: on the list, and in a window over the street. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { AppState } from '@/components/app/AppState';
import { BadgedName } from '@/components/app/BadgedName';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import Back from '@/components/ui/cut-icons/back';
import Close from '@/components/ui/cut-icons/close';
import Cpu from '@/components/ui/cut-icons/cpu';
import Filter from '@/components/ui/cut-icons/filter';
import Profile from '@/components/ui/cut-icons/profile';
import Search from '@/components/ui/cut-icons/search';
import Team from '@/components/ui/cut-icons/team';
import World from '@/components/ui/cut-icons/world';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ANY, factsOf, findGames, GENRES, HEAVY, SORTS, WAYS, type Genre, type Look, type Sort as Order, type Way } from '@/config/arcade-finder';
import { useKeyboardSafeSheet } from '@/hooks/use-keyboard-open';
import { useMediaQuery } from '@/hooks/use-media-query';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import type { ArcadeMaker, ArcadePlace } from './arcade-places';
import { smallArt, tellApp } from './arcade-view';
import { ORIGINALS } from './originals';
import './arcade-finder.css';

/** The one part of the panel that scrolls. */
const SCROLLS = 'min-h-0 flex-1 overflow-y-auto overscroll-contain [touch-action:pan-y]';

const WAY_ICON = { single: Profile, multi: Team, online: World } as const;

function useWords() {
  const { t } = useTranslation();
  return useMemo(() => ({
    way: { single: t('arcade.waySingle', 'Single player'), multi: t('arcade.wayMulti', 'Multiplayer'), online: t('arcade.wayOnline', 'Online') } as Record<Way, string>,
    genre: {
      action: t('arcade.genreAction', 'Action'), strategy: t('arcade.genreStrategy', 'Strategy'), puzzle: t('arcade.genrePuzzle', 'Puzzle'), table: t('arcade.genreTable', 'Board and cards'),
      explore: t('arcade.genreExplore', 'Explore'), casual: t('arcade.genreCasual', 'Casual'), social: t('arcade.genreSocial', 'Social'),
    } as Record<Genre, string>,
    sort: { originals: t('arcade.sortOriginals', 'Riftn first'), newest: t('arcade.sortNewest', 'Newest'), name: t('arcade.sortName', 'A to Z'), creator: t('arcade.sortCreator', 'By creator') } as Record<Order, string>,
  }), [t]);
}

/** What somebody is looking for, the games that fit, and what there is to pick from. */
export function useArcadeFinder(places: ArcadePlace[]) {
  const [look, setLook] = useState<Look>(ANY);
  const words = useWords();
  const found = useMemo(() => {
    const read = (place: ArcadePlace) => {
      const { genre, ways } = factsOf(place.id);
      return { id: place.id, original: place.original, title: place.title, line: place.line, creator: place.maker.name, handle: place.maker.handle, words: [words.genre[genre], ...ways.map((way) => words.way[way])].join(' ') };
    };
    const find = (next: Partial<Look>) => findGames(places, read, { ...look, ...next });
    const makers = [...new Map(places.map((place) => [place.maker.name, place.maker])).values()];
    const made = (maker: ArcadeMaker) => places.filter((place) => place.maker.name === maker.name).length;
    return {
      games: find({}),
      /** How many games are left with this picked too. */
      left: (next: Partial<Look>) => find(next).length,
      makers: makers.sort((a, b) => made(b) - made(a) || a.name.localeCompare(b.name)),
      // Only what is there to be found.
      genres: GENRES.filter((genre) => places.some((place) => factsOf(place.id).genre === genre)),
    };
  }, [places, look, words]);
  return {
    look, words, found: found.games, left: found.left, makers: found.makers, genres: found.genres,
    picked: [look.way, look.genre, look.creator].filter(Boolean).length,
    change: (next: Partial<Look>) => setLook((now) => ({ ...now, ...next })),
    clear: () => setLook((now) => ({ ...ANY, sort: now.sort })),
  };
}
type Finder = ReturnType<typeof useArcadeFinder>;

function Face({ maker, className }: { maker: ArcadeMaker; className: string }) {
  return (
    <Avatar className={cn('shrink-0', className)}>
      <AvatarImage src={maker.avatar} alt="" className="object-cover" />
      <AvatarFallback aria-hidden="true" className="text-xs text-muted-foreground">{maker.name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
/** Every name here sits on a button of its own, so a tap on its badge belongs to that button. */
const Name = ({ maker, className }: { maker: ArcadeMaker; className: string }) => (
  <BadgedName wrapperClassName="pointer-events-none" className={cn('font-semibold', className)} address={maker.address} username={maker.username} badgeBalance={maker.badgeBalance} badgeLock={maker.badgeLock}>{maker.name}</BadgedName>
);

/** Single player, multiplayer, online: all that a game has. Then the memory it needs. */
export function Ways({ id, className, plain }: { id: string; className?: string; /** Without the memory, which is about computers. */ plain?: boolean }) {
  const words = useWords();
  const { t } = useTranslation();
  const { ways, ram } = factsOf(id);
  return (
    <span className={cn('flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-[18px] text-zinc-300', className)}>
      {WAYS.filter((way) => ways.includes(way)).map((way) => {
        const Icon = WAY_ICON[way];
        return <span key={way} className="flex items-center gap-1 whitespace-nowrap"><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />{words.way[way]}</span>;
      })}
      {ram > 0 && !plain && <span className={cn('flex items-center gap-1 whitespace-nowrap', ram > HEAVY && 'font-semibold text-amber-300')}><Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden />{t('arcade.memory', { defaultValue: '{{amount}} GB RAM', amount: ram })}</span>}
    </span>
  );
}

function SearchField({ finder: { look, change }, short, focus, onEnter }: { finder: Finder; short?: boolean; focus?: boolean; onEnter?: () => void }) {
  const { t } = useTranslation();
  const hint = t('arcade.findHint', 'Search games and creators');
  return (
    <div className="relative min-w-0 flex-1" role="search">
      <Search className="pointer-events-none absolute start-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-400" aria-hidden />
      <Input type="search" enterKeyHint="search" autoFocus={focus} value={look.query} maxLength={60} placeholder={short ? t('common.search') : hint} aria-label={hint}
        onChange={(event) => change({ query: event.target.value })} onKeyDown={(event) => { if (event.key !== 'Enter') return; if (onEnter && matchMedia('(hover: hover) and (pointer: fine)').matches) onEnter(); else event.currentTarget.blur(); }}
        className="h-11 rounded-xl border-white/10 bg-white/5 ps-10 text-base text-white placeholder:text-zinc-400 sm:text-sm" />
    </div>
  );
}

function SortMenu({ finder: { look, words, change } }: { finder: Finder }) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-find-key="row" aria-label={`${t('arcade.sort', 'Sort')}: ${words.sort[look.sort]}`} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-white transition-colors">
          {words.sort[look.sort]}<ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={look.sort} onValueChange={(sort) => change({ sort: sort as Order })}>
          {SORTS.map((sort) => <DropdownMenuRadioItem key={sort} value={sort} className="min-h-11">{words.sort[sort]}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title}><h3 className="mb-2 text-sm font-semibold leading-5 text-white">{title}</h3>{children}</section>;
}

/** Every filter under the other. `sorted` adds the order, where it has no menu of its own. */
export function ArcadeFilters({ finder, sorted }: { finder: Finder; sorted?: boolean }) {
  const { t } = useTranslation();
  const { look, change, words, makers, genres, left } = finder;
  const row = (key: string, on: boolean, games: number, press: () => void, inside: ReactNode, tall?: boolean) => (
    <button key={key} type="button" data-find-key="row" aria-pressed={on} disabled={!on && !games} onClick={press}
      className={cn('flex w-full min-w-0 items-center gap-3 rounded-lg px-2 text-start text-sm text-white transition-colors disabled:opacity-45', tall ? 'min-h-[52px]' : 'min-h-11', on && 'font-semibold')}>
      {inside}{games > 0 && <span className="ms-auto ps-2 text-[13px] font-normal text-zinc-300">{formatCount(games)}</span>}
    </button>
  );
  const chip = (key: string, on: boolean, games: number, press: () => void, label: string) => (
    <button key={key} type="button" data-find-key="chip" aria-pressed={on} disabled={!on && !games} onClick={press}
      className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-white transition-colors disabled:opacity-45 sm:min-h-9">{label}</button>
  );
  return (
    <div className="flex flex-col gap-6">
      <Part title={t('arcade.howYouPlay', 'How you play')}>
        <div className="-mx-2 flex flex-col gap-0.5">
          {WAYS.map((way) => { const Icon = WAY_ICON[way]; return row(way, look.way === way, left({ way }), () => change({ way: look.way === way ? null : way }), <><Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />{words.way[way]}</>); })}
        </div>
      </Part>
      <Part title={t('arcade.genre', 'Genre')}>
        <div className="flex flex-wrap gap-2">{genres.map((genre) => chip(genre, look.genre === genre, left({ genre }), () => change({ genre: look.genre === genre ? null : genre }), words.genre[genre]))}</div>
      </Part>
      <Part title={t('arcade.creator', 'Creator')}>
        <div className="-mx-2 flex flex-col gap-0.5">
          {makers.map((maker) => row(maker.name, look.creator === maker.name, left({ creator: maker.name }), () => change({ creator: look.creator === maker.name ? null : maker.name }), (
            <>
              <Face maker={maker} className="size-9" />
              <span className="flex min-w-0 flex-col">
                <Name maker={maker} className="text-sm leading-5 text-white" />
                {maker.handle && <span className="truncate text-[13px] font-normal leading-[18px] text-zinc-300">@{maker.handle}</span>}
              </span>
            </>
          ), true))}
        </div>
      </Part>
      {sorted && (
        <Part title={t('arcade.sort', 'Sort')}>
          <div className="flex flex-wrap gap-2">{SORTS.map((sort) => chip(sort, look.sort === sort, 1, () => change({ sort }), words.sort[sort]))}</div>
        </Part>
      )}
    </div>
  );
}

/** What is picked, each with its own way out. */
function Picked({ finder: { look, words, makers, picked, change, clear } }: { finder: Finder }) {
  const { t } = useTranslation();
  if (!picked) return null;
  const maker = makers.find((one) => one.name === look.creator);
  const token = (name: string, drop: Partial<Look>, inside: ReactNode = name) => (
    <button key={name} type="button" data-find-key="soft" onClick={() => change(drop)} aria-label={t('arcade.removeFilter', { defaultValue: 'Remove {{name}}', name })}
      className="flex min-h-9 min-w-0 items-center gap-2 rounded-lg pe-2 ps-2.5 text-[13px] font-semibold text-white transition-colors">{inside}<Close className="h-3.5 w-3.5 shrink-0" aria-hidden /></button>
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {look.way && token(words.way[look.way], { way: null })}
      {look.genre && token(words.genre[look.genre], { genre: null })}
      {maker && token(maker.name, { creator: null }, <><Face maker={maker} className="size-5" /><Name maker={maker} className="text-[13px] text-white" /></>)}
      <button type="button" data-find-key="row" onClick={clear} className="min-h-9 rounded-lg px-2 text-[13px] font-semibold text-white transition-colors">{t('arcade.clearFilters', 'Clear filters')}</button>
    </div>
  );
}

/** The search with the order beside it, or one Filters button where the filters have no column. */
export function ArcadeFinderBar({ finder, focus, onEnter, onFilters }: { finder: Finder; focus?: boolean; onEnter?: () => void; onFilters?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <SearchField finder={finder} short={Boolean(onFilters)} focus={focus} onEnter={onEnter} />
        {onFilters ? (
          <button type="button" data-find-key="soft" onClick={onFilters} className="flex min-h-11 shrink-0 items-center gap-2 rounded-[10px] px-3.5 text-sm font-semibold text-white transition-colors">
            <Filter className="h-[18px] w-[18px] shrink-0" aria-hidden />{t('arcade.filters', 'Filters')}
            {finder.picked > 0 && <span data-find-key="solid" className="grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs">{formatCount(finder.picked)}</span>}
          </button>
        ) : <SortMenu finder={finder} />}
      </div>
      <Picked finder={finder} />
    </div>
  );
}

/** Under the filters on a small screen: start over, or see the games. */
function Done({ finder, onDone }: { finder: Finder; onDone: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex shrink-0 gap-3">
      <button type="button" data-find-key="soft" disabled={!finder.picked} onClick={finder.clear} className="min-h-11 rounded-[10px] px-4 text-sm font-semibold text-white transition-colors disabled:opacity-45">{t('arcade.clearFilters', 'Clear filters')}</button>
      <button type="button" data-find-key="solid" onClick={onDone} className="min-h-11 min-w-0 flex-1 rounded-[10px] px-4 text-sm font-semibold">{t('arcade.showGames', { defaultValue: 'Show {{count}} games', count: finder.found.length })}</button>
    </div>
  );
}

/** The house drawer on a phone, a window from tablets on. A finger on the list scrolls it; pulled down from its top, the drawer closes. */
function Panel({ open, onOpen, title, wide, children }: { open: boolean; onOpen: (open: boolean) => void; title: ReactNode; wide?: boolean; children: ReactNode }) {
  const phone = useMediaQuery('(max-width: 639px)');
  // An iPhone draws its keyboard over the page, so there the drawer moves into what is left.
  const { style } = useKeyboardSafeSheet(open && phone);
  const bottom = 'pb-[calc(1rem+max(env(safe-area-inset-bottom),var(--street-bottom,0px)))]';
  if (phone) return (
    <Drawer open={open} onOpenChange={onOpen} repositionInputs={false}>
      <DrawerContent glass aria-describedby={undefined} style={style ?? undefined} className={cn('h-[86dvh] px-4', bottom)}>
        <DrawerHeader className="shrink-0 px-0 pb-3 pe-10"><DrawerTitle className="flex min-h-6 items-center gap-1 font-bold text-white">{title}</DrawerTitle></DrawerHeader>
        {children}
      </DrawerContent>
    </Drawer>
  );
  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogContent aria-describedby={undefined} className={cn('flex h-[min(760px,86dvh)] flex-col gap-4 overflow-hidden p-5', bottom, wide && 'sm:max-w-2xl min-[900px]:max-w-5xl')}>
        <DialogTitle className="flex min-h-7 items-center gap-1 pe-10 sm:-mt-1">{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** The filters on their own, over the list on a small screen. */
export function ArcadeFilterSheet({ finder, open, onOpen }: { finder: Finder; open: boolean; onOpen: (open: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Panel open={open} onOpen={onOpen} title={t('arcade.filters', 'Filters')}>
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className={cn(SCROLLS, '-mx-2 px-2')}><ArcadeFilters finder={finder} sorted /></div>
        <Done finder={finder} onDone={() => onOpen(false)} />
      </div>
    </Panel>
  );
}

export function NoGames({ finder }: { finder: Finder }) {
  const { t } = useTranslation();
  return (
    <AppState icon="arcade" size="drawer" title={t('arcade.noGames', 'No games match')} primaryAction={{ label: t('arcade.clearFilters', 'Clear filters'), onClick: finder.clear }} />
  );
}

/** Over the street: pick a game and you are taken to its door. */
export function FindOnStreet({ places, open, onOpen, onPick, onList, onScores }: { places: ArcadePlace[]; open: boolean; onOpen: (open: boolean) => void; onPick: (place: ArcadePlace) => void; onList: () => void; onScores?: () => void }) {
  const { t } = useTranslation();
  const finder = useArcadeFinder(places);
  const wide = useMediaQuery('(min-width: 900px)');
  const [filters, setFilters] = useState<boolean | null>(null);
  const picking = Boolean(filters) && !wide;
  const pick = (place: ArcadePlace | undefined) => { if (!place) return; onOpen(false); onPick(place); finder.change({ query: '' }); };
  const close = useRef(() => undefined as void);
  close.current = () => { if (picking) setFilters(false); else { onOpen(false); setFilters(null); } };
  // In the app, its Back button closes the search instead of leaving the Arcade.
  useEffect(() => {
    if (!open) return;
    const back = () => close.current();
    tellApp('open');
    window.addEventListener('arcade:boards-back', back);
    return () => { tellApp('closed'); window.removeEventListener('arcade:boards-back', back); };
  }, [open]);
  const turned = filters !== null && !wide && 'animate-in fade-in-0 duration-200 motion-reduce:animate-none';
  const game = (place: ArcadePlace) => (
    <li key={place.id} className="min-w-0">
      <button type="button" data-find={place.id} onClick={() => pick(place)} className={cn('flex w-full min-w-0 text-start transition-colors', wide ? 'flex-col gap-2 rounded-[10px] p-2 [@media(hover:hover)]:hover:bg-white/10' : 'items-center gap-3 py-3 active:opacity-70')}>
        <img src={smallArt(place.art) ?? place.art} alt="" width={320} height={180} loading="lazy" decoding="async" className={cn('shrink-0 rounded-lg bg-black object-cover', wide ? 'aspect-video w-full' : 'h-[60px] w-24')} />
        <span className="flex w-full min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-[15px] font-semibold leading-5 text-white">{place.title}</span>
          {place.original
            ? <span className="flex h-5 items-center"><svg role="img" aria-label="Riftn Originals" viewBox={`0 0 ${ORIGINALS.width} ${ORIGINALS.height}`} className="w-28 text-zinc-200"><path fill="currentColor" fillRule="evenodd" d={ORIGINALS.path} /></svg></span>
            : <span className="flex min-w-0 items-center gap-1.5"><Face maker={place.maker} className="size-5" /><Name maker={place.maker} className="text-[13px] leading-[18px] text-zinc-200" /></span>}
          <Ways id={place.id} plain={!wide} />
        </span>
      </button>
    </li>
  );
  return (
    <Panel wide open={open} onOpen={(next) => { onOpen(next); if (!next) setFilters(null); }} title={<>
      {picking && <button type="button" autoFocus onClick={() => setFilters(false)} aria-label={t('common.back', 'Back')} className="-my-2 -ms-3 grid size-11 shrink-0 place-items-center"><Back className="h-5 w-5 rtl:-scale-x-100" aria-hidden /></button>}
      {picking ? t('arcade.filters', 'Filters') : t('arcade.find', 'Find a game')}
    </>}>
        {picking ? (
          <div key="filters" className={cn('flex min-h-0 flex-1 flex-col gap-4 slide-in-from-right-6', turned)}>
            <div className={cn(SCROLLS, '-mx-2 px-2')}><ArcadeFilters finder={finder} sorted /></div>
            <Done finder={finder} onDone={() => setFilters(false)} />
          </div>
        ) : (
          <div key="games" className={cn('flex min-h-0 flex-1 gap-6 slide-in-from-left-6', turned)}>
            {wide && <div className="-ms-2 w-[270px] shrink-0 overflow-y-auto overscroll-contain px-2"><ArcadeFilters finder={finder} /></div>}
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <ArcadeFinderBar finder={finder} onEnter={() => pick(finder.found[0])} onFilters={wide ? undefined : () => setFilters(true)} focus={window.matchMedia('(hover: hover) and (pointer: fine)').matches} />
              {finder.found.length ? (
                <div className={cn(SCROLLS, wide && '-mx-2')}>
                  <ul className={cn('grid', wide ? 'grid-cols-3 gap-1' : 'divide-y divide-white/10')}>{finder.found.map(game)}</ul>
                  <div className={cn('flex flex-wrap gap-2', wide ? 'p-2' : 'pt-3')}>
                    <Button type="button" variant="secondary" className="min-h-11 flex-1" onClick={() => { onOpen(false); onList(); }}>{t('arcade.allGames', 'All games')}</Button>
                    {onScores && <Button type="button" variant="secondary" className="min-h-11 flex-1" onClick={() => { onOpen(false); onScores(); }}>{t('leaderboard.title')}</Button>}
                  </div>
                </div>
              ) : <NoGames finder={finder} />}
            </div>
          </div>
        )}
    </Panel>
  );
}
