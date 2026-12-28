/**
 * Immersive Music
 * ===============
 * The Music page on the Immersive theme: the turntable up front with the song
 * chart beside it (under it on phones), then music videos, radio and stages.
 * One layout for every width; the boxes measure themselves, not the window.
 *
 * The player stays mounted while other tabs are open, so a playing song
 * carries on.
 */

import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronRight, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Play from '@/components/ui/cut-icons/play';
import Pause from '@/components/ui/cut-icons/pause';
import Radio from '@/components/ui/cut-icons/live';
import { Skeleton } from '@/components/ui/skeleton';
import { AppState } from '@/components/app/AppState';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { spaceMusicChart } from '@/components/app/feeds/spaceMusicArtists';
import { getCustomLogo } from '@/components/app/radio/radio-logos';
import { useChartSearch } from '@/hooks/use-chart-search';
import { useRadioPlayer } from '@/hooks/use-radio-player';
import { getPrimaryTags, type RadioStation } from '@/lib/api/radio-browser';
import { formatCount } from '@/lib/format-count';
import { parseFormattedCount } from '@/lib/feed-utils';
import { MUSIC_VIDEO_CHART_SORTS, type MusicVideoChartSort } from '@/lib/music-video-chart';
import { searchAudioUploads, searchMusicVideos } from '@/lib/music-search';
import { profilePath } from '@/lib/profile-path';
import type { VideoItem } from '@/types/feed.types';
import { DiscArt, songCover } from './DiscArt';
import { fitImage } from '@/lib/media-url';
import { SongHeart } from './SongHeart';
import './immersive-music.css';
import { LoadFailed } from '@/components/app/LoadFailed';

export type ImmersiveMusicTab = 'all' | 'talks' | 'tracks' | 'videos' | 'radio' | 'stages';
export type SongChartSort = 'trending' | 'popular' | 'new';

/** Songs under the phone deck before "See all". */
const SHORT_CHART = 8;

interface Chart<S> { items: VideoItem[]; isLoading: boolean; /** Given only when the chart could not be read. */ onRetry?: () => unknown; sort: S; onSort: (sort: S) => void }

interface RankedSong { id: string; artist?: string; item: VideoItem; rank: number | null }

export function ImmersiveMusic({ tab, onTab, tabs, songs, videos, stations, radio, stages, talks, stagesOn, moreVideos }: {
  tab: ImmersiveMusicTab;
  onTab: (tab: ImmersiveMusicTab) => void;
  tabs: { value: ImmersiveMusicTab; label: string }[];
  songs: Chart<SongChartSort>;
  videos: Chart<MusicVideoChartSort>;
  stations: RadioStation[];
  /** The whole Radio and Stages tabs, and every music video under its chart. */
  radio: ReactNode;
  stages: ReactNode;
  talks: ReactNode;
  /** A stage is live or coming up: only then do they show on All. */
  stagesOn: boolean;
  moreVideos: ReactNode;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<VideoItem | null>(null);
  const [press, setPress] = useState({ id: '', times: 0 });
  const [playing, setPlaying] = useState(false);
  const [songSearch, setSongSearch] = useState('');
  const songQuery = songSearch.trim().toLocaleLowerCase();
  const songsFound = useChartSearch('audio', songSearch, searchAudioUploads);

  const sorts: { value: SongChartSort; label: string }[] = [
    { value: 'trending', label: t('music.mostPlayed', { defaultValue: 'Most played' }) },
    { value: 'popular', label: t('music.mostLiked', { defaultValue: 'Most liked' }) },
    { value: 'new', label: t('music.mostRecent', { defaultValue: 'Most recent' }) },
  ];

  const chart = useMemo<RankedSong[]>(() => spaceMusicChart(
    songs.items.map((item, index) => ({ id: item.id, artist: item.creatorId || item.creatorUsername, item, rank: index + 1 })), songs.sort),
  [songs.items, songs.sort]);
  const rows = useMemo<RankedSong[]>(() => {
    if (!songQuery) return chart;
    const matches = chart.filter(({ item }) => `${item.title} ${item.channel}`.toLocaleLowerCase().includes(songQuery));
    const shown = new Set(matches.map(row => row.id));
    return [...matches, ...songsFound.items.filter(item => !shown.has(item.id)).map(item => ({ id: item.id, item, rank: null }))];
  }, [chart, songQuery, songsFound.items]);

  const song = picked ?? chart[0]?.item;
  const place = song ? chart.find(row => row.id === song.id)?.rank : undefined;
  const choose = (item: VideoItem) => {
    if (item.id !== song?.id) setPlaying(false);
    setPicked(item);
    setPress(last => ({ id: item.id, times: last.times + 1 }));
  };
  const step = (by: 1 | -1) => {
    const at = rows.findIndex(row => row.id === song?.id);
    choose(rows[at < 0 ? 0 : (at + by + rows.length) % rows.length].item);
  };
  const canStep = rows.length > 1;

  const onSongs = tab === 'all' || tab === 'tracks';
  const sortLabel = sorts.find(option => option.value === songs.sort)?.label;
  const views = (item: VideoItem) => {
    const n = parseFormattedCount(item.views);
    return n > 0 ? t('stories.activity.spot.views', { defaultValue: '{{n}} views', count: n, n: formatCount(n) }) : '';
  };

  const songChart = (
    <section data-song-chart aria-label={t('music.tracks', { defaultValue: 'Tracks' })}>
      <ShelfTitle title={t('music.tracks', { defaultValue: 'Tracks' })} onMore={tab === 'all' ? () => onTab('tracks') : undefined} />
      <SearchField value={songSearch} onChange={setSongSearch} label={t('music.tracks', { defaultValue: 'Tracks' })} />
      <Sorts options={sorts} value={songs.sort} onChange={songs.onSort} label={t('music.chartOrder', { defaultValue: 'Audio chart order' })} />
      <div data-song-rows>
        {songs.isLoading ? <RowSkeletons /> : rows.length === 0 && !songQuery && songs.onRetry ? <LoadFailed onRetry={songs.onRetry} /> : rows.length === 0 ? (
          <p data-music-none>{songsFound.isSearching ? t('explorePage.searching', { defaultValue: 'Searching...' }) : t('explorePage.noResults', { defaultValue: 'No results found' })}</p>
        ) : rows.map(({ id, item, rank }) => {
          const current = id === song?.id;
          return (
            <button key={id} type="button" data-song-row aria-current={current || undefined} onClick={() => choose(item)}>
              <span data-song-rank>{current && playing ? <span data-song-bars aria-hidden><i /><i /><i /></span> : rank ?? '–'}</span>
              <DiscArt item={item} />
              <span data-song-words>
                <strong>{item.title || t('audioPost.untitled')}</strong>
                <small>{[item.channel, views(item)].filter(Boolean).join(' · ')}</small>
              </span>
              {item.duration && item.duration !== '0:00' && <span data-song-length>{item.duration}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <div data-music-page data-music-tab={tab}>
      <Tabs tabs={tabs} value={tab} onChange={onTab} />

      <div data-music-lead hidden={!onSongs}>
        {song && <div data-music-glow aria-hidden key={song.id}><img src={fitImage(songCover(song) || song.channelAvatar, 120)} alt="" /></div>}
        <div data-music-stage>
          <div data-audio-deck-box>
            {song ? (
              <VideoCard
                key={song.id}
                video={song}
                hideActions
                audioDeck={{
                  kicker: place ? `#${place} · ${sortLabel}` : undefined,
                  meta: <>
                    <Link to={song.creatorUsername ? profilePath(song.creatorUsername.replace('@', '')) : `/app/profile?id=${song.creatorId}`}>
                      {song.channelAvatar && <img src={song.channelAvatar} alt="" />}
                      <span>{song.channel}</span>
                    </Link>
                    {views(song) && <span>{views(song)}</span>}
                  </>,
                  aside: <SongHeart item={song} />,
                  onPrevious: canStep ? () => step(-1) : undefined,
                  onNext: canStep ? () => step(1) : undefined,
                  presses: press.id === song.id ? press.times : 0,
                  onPlayingChange: setPlaying,
                }}
              />
            ) : songs.isLoading ? <DeckSkeleton /> : songs.onRetry ? (
              <LoadFailed icon="audio" onRetry={songs.onRetry} size="section" />
            ) : (
              <AppState icon="audio" title={t('copy.cccec0619e2d', { defaultValue: 'No audio uploads yet' })} size="section" />
            )}
          </div>
        </div>
        {songChart}
      </div>

      {tab === 'all' && <>
        {(videos.isLoading || videos.items.length > 0) && <section>
          <ShelfTitle title={t('music.chartVideos', { defaultValue: 'Music videos' })} onMore={() => onTab('videos')} />
          <div data-music-shelf="videos" data-no-swipe>
            {videos.isLoading ? Array.from({ length: 5 }, (_, i) => <VideoTileSkeleton key={i} />)
              : videos.items.slice(0, 12).map(item => <VideoTile key={item.id} item={item} views={views(item)} />)}
          </div>
        </section>}
        {stations.length > 0 && <section>
          <ShelfTitle title={t('copy.38be740dac96', { defaultValue: 'Radio stations' })} onMore={() => onTab('radio')} />
          <div data-music-shelf="radio" data-no-swipe>
            {stations.slice(0, 14).map(station => <StationTile key={station.stationuuid} station={station} />)}
          </div>
        </section>}
        {stagesOn && stages}
      </>}
      {tab === 'videos' && <VideosTab videos={videos} views={views} more={moreVideos} />}
      {tab === 'radio' && radio}
      {tab === 'stages' && stages}
      {tab === 'talks' && talks}
    </div>
  );
}

function VideosTab({ videos, views, more }: { videos: Chart<MusicVideoChartSort>; views: (item: VideoItem) => string; more: ReactNode }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const found = useChartSearch('music-videos', search, searchMusicVideos);
  const matches = videos.items.filter(item => !query || `${item.title} ${item.channel}`.toLocaleLowerCase().includes(query));
  const shown = new Set(matches.map(item => item.id));
  const items = query ? [...matches, ...found.items.filter(item => !shown.has(item.id))] : matches;
  const title = t('music.chartVideos', { defaultValue: 'Music videos' });
  return <>
    <section>
      <div data-music-tools>
        <SearchField value={search} onChange={setSearch} label={title} />
        <Sorts options={MUSIC_VIDEO_CHART_SORTS} value={videos.sort} onChange={videos.onSort} label={t('music.videoChartOrder', { defaultValue: 'Music video chart order' })} />
      </div>
      {!videos.isLoading && items.length === 0 && !query && videos.onRetry
        ? <LoadFailed onRetry={videos.onRetry} />
        : !videos.isLoading && items.length === 0
        ? <p data-music-none>{found.isSearching ? t('explorePage.searching', { defaultValue: 'Searching...' }) : t('explorePage.noResults', { defaultValue: 'No results found' })}</p>
        : <div data-music-grid>
          {videos.isLoading ? Array.from({ length: 8 }, (_, i) => <VideoTileSkeleton key={i} />)
            : items.map(item => <VideoTile key={item.id} item={item} views={views(item)} />)}
        </div>}
    </section>
    {!query && <section><ShelfTitle title={t('music.newest', { defaultValue: 'Newest' })} />{more}</section>}
  </>;
}

function Tabs({ tabs, value, onChange }: { tabs: { value: ImmersiveMusicTab; label: string }[]; value: ImmersiveMusicTab; onChange: (tab: ImmersiveMusicTab) => void }) {
  const still = useReducedMotion();
  return (
    <div data-music-tabs data-no-swipe role="tablist">
      {tabs.map(tab => (
        <button key={tab.value} type="button" role="tab" aria-selected={tab.value === value} onClick={() => onChange(tab.value)}>
          {tab.value === value && <motion.i layoutId="immersive-music-tab" aria-hidden transition={still ? { duration: 0 } : { duration: 0.28, ease: [0.25, 0.8, 0.25, 1] }} />}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

function Sorts<S extends string>({ options, value, onChange, label }: { options: { value: S; label: string }[]; value: S; onChange: (value: S) => void; label: string }) {
  return (
    <div data-music-sorts data-no-swipe role="group" aria-label={label}>
      {options.map(option => <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  );
}

function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const { t } = useTranslation();
  const words = `${t('common.search', { defaultValue: 'Search' })} · ${label}`;
  return (
    <div data-music-search>
      <Search aria-hidden />
      <input type="search" value={value} onChange={event => onChange(event.target.value)} aria-label={words} placeholder={words} />
    </div>
  );
}

function ShelfTitle({ title, onMore }: { title: string; onMore?: () => void }) {
  const { t } = useTranslation();
  return (
    <div data-music-title>
      <h2>{title}</h2>
      {onMore && <button type="button" onClick={onMore}>{t('common.seeAll', { defaultValue: 'See all' })}<ChevronRight aria-hidden /></button>}
    </div>
  );
}

function VideoTile({ item, views }: { item: VideoItem; views: string }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const cover = failed ? undefined : songCover(item);
  return (
    <Link data-music-video to={`/app/post/${item.articleSlug || item.id}`} state={{ fromFeed: true }}>
      <span data-music-cover>
        {cover ? <img src={cover} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Play aria-hidden />}
        {item.duration && item.duration !== '0:00' && <span data-music-length>{item.duration}</span>}
      </span>
      <strong>{item.title || t('audioPost.untitled')}</strong>
      <small>{[item.channel, views].filter(Boolean).join(' · ')}</small>
    </Link>
  );
}

function StationTile({ station }: { station: RadioStation }) {
  const { t } = useTranslation();
  const { currentStation, isPlaying, play, togglePlayPause } = useRadioPlayer();
  const [failed, setFailed] = useState(false);
  const current = currentStation?.stationuuid === station.stationuuid;
  const on = current && isPlaying;
  const logo = failed ? undefined : getCustomLogo(station.name) || station.favicon || undefined;
  return (
    <button type="button" data-music-station aria-current={current || undefined}
      aria-label={on
        ? t('copy.7a4ebea4b617', { defaultValue: 'Pause {{value1}}', value1: station.name })
        : t('copy.f2598220db3e', { defaultValue: 'Play {{value1}}', value1: station.name })}
      onClick={() => (current ? togglePlayPause() : play(station))}>
      <span data-music-cover>
        {logo ? <img src={logo} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Radio aria-hidden />}
        <span data-music-station-key aria-hidden>{on ? <Pause /> : <Play />}</span>
      </span>
      <strong>{station.name}</strong>
      <small>{getPrimaryTags(station.tags).join(', ') || station.country}</small>
    </button>
  );
}

const VideoTileSkeleton = () => (
  <div data-music-video aria-hidden><Skeleton className="aspect-video w-full rounded-xl" /><Skeleton className="h-3.5 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
);

const RowSkeletons = () => <>{Array.from({ length: SHORT_CHART }, (_, i) => (
  <div key={i} data-song-row aria-hidden>
    <span data-song-rank /><Skeleton className="h-11 w-11 shrink-0 rounded-lg" />
    <span data-song-words><Skeleton className="h-3.5 w-3/4" /><Skeleton className="h-3 w-1/3" /></span>
  </div>
))}</>;

/** Takes the deck's size, so nothing under it moves when the song arrives. */
const DeckSkeleton = () => (
  <div data-deck-skeleton aria-hidden>
    <Skeleton className="rounded-2xl" />
    <div><Skeleton className="h-6 w-4/5" /><Skeleton className="h-4 w-2/5" /><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-3/4" /></div>
  </div>
);
