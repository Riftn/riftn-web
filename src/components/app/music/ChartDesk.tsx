import { spaceMusicChart } from '../feeds/spaceMusicArtists';
/**
 * ChartDesk
 * =========
 * One chart on the Music tab: a title, its chart orders, the selected entry
 * up front (player, station or stage card) and the numbered list beside it.
 * The two halves are the same width and the list stretches to the height of
 * the entry beside it, so every chart reads as two equal decks. The list
 * holds every entry and scrolls on its own, with no scrollbar.
 * Audio uploads, music videos, radio and stages all use it, so every shelf
 * on the page reads the same way.
 *
 * @module components/app/music/ChartDesk
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { readShape, writeShape } from '@/lib/remembered-shape';
import { useTranslation } from 'react-i18next';
import { FadeRow } from '@/components/ui/fade-row';
import { Input } from '@/components/ui/input';
import Play from '@/components/ui/cut-icons/play';
import { ChevronDown, Search } from 'lucide-react';
import { AppState } from '@/components/app/AppState';
import '@/components/app/audio/audio-studio.css';

import { useAppTheme } from '@/contexts/ThemeContext';
import { fitImage } from '@/lib/media-url';
import { LoadFailed } from '@/components/app/LoadFailed';

export interface ChartDeskRow {
  id: string;
  artist?: string;
  title: string;
  subtitle?: string;
  /** Artwork beside the title; rows without one show only the number. */
  thumb?: string;
  /** Whose it is, for a row without artwork or with a link that no longer opens. */
  face?: string;
  trailing?: ReactNode;
}

/** The first of a row's pictures that opens: the small copy, the picture as uploaded, the face. An empty square stood there for a broken link. */
function RowArt({ row }: { row: ChartDeskRow }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [fitImage(row.thumb, 64), row.thumb, row.face].find(url => url && !failed.includes(url));
  return src
    ? <img src={src} alt="" loading="lazy" onError={() => setFailed(list => [...list, src])} />
    : <Play className="h-4 w-4" />;
}

export function ChartDesk<S extends string>({
  header,
  searchLabel,
  sorts,
  sort,
  onSort,
  sortLabel,
  rows,
  isLoading,
  onRetry,
  empty,
  thumbs = 'none',
  renderSelected,
  search: searchProp,
  onSearchChange,
  moreRows,
  isSearchingMore = false,
  compact = false,
  minimise = false,
  full = false,
}: {
  header: ReactNode;
  searchLabel?: string;
  sorts: { value: NoInfer<S>; label: string }[];
  sort: S;
  onSort: (sort: NoInfer<S>) => void;
  sortLabel: string;
  rows: ChartDeskRow[];
  isLoading: boolean;
  /** Given only when the selected order could not be read. */
  onRetry?: () => unknown;
  /** Shown when the selected order has nothing in it. */
  empty: { icon: 'audio' | 'videos' | 'stages'; title: string };
  /** Artwork shape in the list: 16:9 posters, square logos, or none. */
  thumbs?: 'none' | 'wide' | 'square';
  /** `next` selects the entry after this one, wrapping to the top. */
  renderSelected: (id: string, controls: { next: () => void }) => ReactNode;
  /** The search text, when the chart's owner also searches beyond the chart. */
  search?: string;
  onSearchChange?: (search: string) => void;
  /** Matches from the whole zone, listed after the chart's own matches. */
  moreRows?: ChartDeskRow[];
  isSearchingMore?: boolean;
  /** Songs start as a plain list; the player opens over the chosen row. */
  compact?: boolean;
  /** A Minimise button over the open player, for charts whose song moves to the corner player. */
  minimise?: boolean;
  /** The chart has the page to itself: its list is as long as it is, with no scroller inside. */
  full?: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useAppTheme();
  const searchHint = theme === 'immersive' && searchLabel
    ? t('common.search', { defaultValue: 'Search' }) + ' · ' + searchLabel : undefined;
  const [ownSearch, setOwnSearch] = useState('');
  const search = onSearchChange ? searchProp ?? '' : ownSearch;
  const setSearch = onSearchChange ?? setOwnSearch;
  const [searching, setSearching] = useState(!!search);
  const searchName = searchHint ?? `${t('common.search', { defaultValue: 'Search' })}: ${sortLabel}`;
  const query = search.trim().toLocaleLowerCase();
  const matches = rows.filter(row => !query || `${row.title} ${row.subtitle ?? ''}`.toLocaleLowerCase().includes(query));
  // Keep rows in score order for rank labels, and unranked search hits last.
  const chartMatches = spaceMusicChart(matches, sort);
  const chartIds = new Set(chartMatches.map(row => row.id));
  const matchingRows = query && moreRows?.length
    ? [...chartMatches, ...moreRows.filter(row => !chartIds.has(row.id) && (chartIds.add(row.id), true))]
    : chartMatches;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Compact charts open the player on the first tap and keep it mounted
  // after it folds away: a playing song moves to the corner player.
  const [opened, setOpened] = useState(!compact);
  const [everOpened, setEverOpened] = useState(!compact);
  // On a phone the player opens above the list. From far down a full page it would open out of sight.
  const deskRef = useRef<HTMLDivElement>(null);
  const showPlayer = () => {
    if (full && window.matchMedia('(max-width: 1100px)').matches && (deskRef.current?.getBoundingClientRect().top ?? 0) < 0) deskRef.current?.scrollIntoView({ block: 'start' });
  };
  const pick = (id: string) => {
    showPlayer();
    if (!compact) { setSelectedId(id); return; }
    if (opened && id === selected?.id) { setOpened(false); return; }
    if (id !== selected?.id || !everOpened) startOnOpen.current = true;
    setSelectedId(id);
    setOpened(true);
    setEverOpened(true);
  };
  // A tap on a compact row is a tap on play: start the song once its player
  // has mounted (the tap still counts as the listener's own gesture).
  const startOnOpen = useRef(false);
  const selected = matchingRows.find(row => row.id === selectedId) || matchingRows[0];
  const selectedIndex = selected ? matchingRows.indexOf(selected) : -1;
  const next = () => {
    if (matchingRows.length > 1) setSelectedId(matchingRows[(selectedIndex + 1) % matchingRows.length].id);
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  // The loading deck takes the size the real entry had last time, so the
  // charts below it do not move when it arrives.
  const shapeKey = `chart-player:${empty.icon}:${sortLabel}`;
  const playerRef = useRef<HTMLDivElement>(null);
  const [playerHeight] = useState(() => readShape(shapeKey));
  useLayoutEffect(() => {
    const el = playerRef.current;
    if (!el || isLoading) return;
    const save = () => { if (el.offsetHeight > 80) writeShape(shapeKey, el.offsetHeight); };
    const timer = window.setTimeout(save, 1500);
    return () => { window.clearTimeout(timer); save(); };
  }, [isLoading, shapeKey, selected?.id]);

  useEffect(() => {
    if (!startOnOpen.current || !opened) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const box = playerRef.current;
      const button = box?.querySelector<HTMLButtonElement>('[data-audio-studio-play]');
      const video = button ? null : box?.querySelector('video');
      if (button || video || ++tries > 60) {
        window.clearInterval(timer);
        startOnOpen.current = false;
        if (button) button.click();
        else if (video?.paused) void video.play().catch(() => undefined);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [opened, selected?.id]);

  // A new order starts at its number one, scrolled back to the top.
  useEffect(() => {
    setSelectedId(null);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [sort]);

  // On a tab of its own the tab already says what the chart is: its search
  // stands at the end of the orders instead of beside the name again.
  const named = !full || theme === 'scroller' || theme === 'immersive';
  const searchButton = (
    <button
      type="button"
      aria-label={searchName}
      aria-expanded={searching}
      title={t('common.search', { defaultValue: 'Search' })}
      onClick={() => { setSearching(!searching); setSearch(''); }}
      className={`grid size-10 shrink-0 place-items-center rounded-lg text-white/70 hover:text-white ${named ? 'absolute -right-2 -top-1.5' : '-mr-2 -mt-1'}`}
    >
      <Search className="size-[18px]" aria-hidden />
    </button>
  );

  const field = searching && (
    <div data-chart-search className="relative mb-3">
      <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
      <Input
        autoFocus
        type="search"
        value={search}
        onChange={event => setSearch(event.target.value)}
        aria-label={searchName}
        placeholder={searchHint ?? t('common.search', { defaultValue: 'Search' })}
        className="pl-9"
      />
    </div>
  );
  const orders = (
    <FadeRow data-audio-chart-sort role="group" aria-label={sortLabel}>
      {sorts.map(option => <button key={option.value} type="button" aria-pressed={sort === option.value} onClick={() => onSort(option.value)}>{option.label}</button>)}
    </FadeRow>
  );

  return (
    <div ref={deskRef} data-listening-desk data-chart-full={full ? '' : undefined} className={full ? 'scroll-mt-28' : undefined}>
      {named && <div className="relative">{header}{searchButton}</div>}
      {named && field}
      {named ? orders : <div className="flex items-start justify-between gap-2"><div className="min-w-0 flex-1">{orders}</div>{searchButton}</div>}
      {!named && field}
      {isLoading ? (
        <div data-listening-desk-layout data-chart-compact={compact ? '' : undefined} aria-hidden>
          {!compact && <div data-listening-desk-player>
            <Skeleton className="w-full rounded-xl" style={{ height: playerHeight ?? (thumbs === 'none' ? 500 : 340) }} />
          </div>}
          <div data-listening-desk-tracks>
            <div data-listening-desk-scroll>
              {Array.from({ length: compact ? 8 : 5 }).map((_, i) => (
                <div key={i} className="flex min-h-[56px] items-center gap-3 px-2.5 py-2.5">
                  <Skeleton className="h-3 w-5" />
                  {thumbs !== 'none' && <Skeleton className={thumbs === 'wide' ? 'h-9 w-16 shrink-0 rounded-lg' : 'size-11 shrink-0 rounded-lg'} />}
                  <div className="flex-1 space-y-1.5"><Skeleton className="h-3 w-3/4" /><Skeleton className="h-2.5 w-1/3" /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : query && !selected && isSearchingMore ? (
        <div data-listening-desk-searching className="py-6 text-center text-sm opacity-70">{t('explorePage.searching', { defaultValue: 'Searching…' })}</div>
      ) : rows.length === 0 && !query && onRetry ? (
        <LoadFailed onRetry={onRetry} />
      ) : (rows.length === 0 && !query) || !selected ? (
        <AppState icon={empty.icon} title={query ? t('explorePage.noResults', { defaultValue: 'No results found' }) : empty.title} size="compact" />
      ) : (
        <div data-listening-desk-layout data-chart-thumbs={thumbs} data-chart-compact={compact && !opened ? '' : undefined}>
          {everOpened && <div data-listening-desk-player ref={playerRef} hidden={!opened}>
            {minimise && (
              <button type="button" data-desk-minimise onClick={() => setOpened(false)}>
                <ChevronDown className="h-4 w-4" aria-hidden />
                {t('liveMini.minimise', { defaultValue: 'Minimise' })}
              </button>
            )}
            {renderSelected(selected.id, { next })}
          </div>}
          <div data-listening-desk-tracks><div data-listening-desk-scroll ref={scrollRef}>
            {matchingRows.map(row => <button type="button" key={row.id} data-selected={(!compact || opened) && row.id === selected.id} onClick={() => pick(row.id)} aria-pressed={compact ? undefined : row.id === selected.id} aria-expanded={compact ? opened && row.id === selected.id : undefined}>
              <span data-track-number>{rows.includes(row) ? String(rows.indexOf(row) + 1).padStart(2, '0') : '–'}</span>
              {thumbs !== 'none' && <span data-chart-thumb={thumbs}><RowArt row={row} /></span>}
              <span data-track-info><strong>{row.title}</strong>{row.subtitle && <small>{row.subtitle}</small>}</span>
              {row.trailing != null && <span data-track-duration>{row.trailing}</span>}
              <Play className="h-4 w-4 shrink-0" />
            </button>)}
          </div></div>
        </div>
      )}
    </div>
  );
}

