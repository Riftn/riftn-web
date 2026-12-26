/**
 * Desktop Immersive profile rows: the newest Videos, Live replays and Images side by
 * side above the full feed. Each row reads the same query as its tab, so
 * "See all" opens a list that is already loaded. An empty row takes no space.
 */
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import ChevronLeft from '@/components/ui/cut-icons/back';
import ChevronRight from '@/components/ui/cut-icons/next';
import { SwipeableCarousel } from '@/components/app/SwipeableCarousel';
import { FeedListCard, type FeedListEntry } from '@/components/app/feeds/FeedListCard';
import {
  EMPTY_PROFILE_FILTERS,
  separateUserContent,
  useDeHubUserContent,
  type ProfileContentFilters,
  type ProfileSortMode,
} from '@/hooks/use-dehub-profile';

export type SpotlightTab = 'videos' | 'live' | 'images';

const ROW_LIMIT = 10;
const ROWS: Array<{ tab: SpotlightTab; postType: string }> = [
  { tab: 'videos', postType: 'video' },
  { tab: 'live', postType: 'live' },
  { tab: 'images', postType: 'feed-images' },
];

interface Props {
  userId: string;
  viewerAddress?: string;
  sortMode: ProfileSortMode;
  includeOwnScheduled: boolean;
  /** Tab totals: null while they load, so a row is only seated once it is real. */
  counts: Record<SpotlightTab, number | null>;
  onSeeAll: (tab: SpotlightTab) => void;
}

export default function ProfileSpotlightRows({ counts, onSeeAll, ...query }: Props) {
  return (
    <div data-spotlight-rows>
      {ROWS.map((row, index) => (
        <SpotlightRow key={row.tab} {...row} {...query} count={counts[row.tab]} eager={index === 0} onSeeAll={onSeeAll} />
      ))}
    </div>
  );
}

function SpotlightRow({ tab, postType, count, eager, onSeeAll, ...query }: Omit<Props, 'counts'> & {
  tab: SpotlightTab;
  postType: string;
  count: number | null;
  eager: boolean;
}) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const filters = useMemo(() => ({ ...EMPTY_PROFILE_FILTERS, postType: postType as ProfileContentFilters['postType'] }), [postType]);
  const { data, isLoading } = useDeHubUserContent({ ...query, filters, enabled: count !== 0 });
  const entries = useMemo<FeedListEntry[]>(() => {
    const parts = separateUserContent((data?.pages ?? []).flatMap(page => page.data || []));
    const picked: FeedListEntry[] = tab === 'images'
      ? parts.images.map(item => ({ type: 'image', data: item }))
      : (tab === 'live' ? parts.lives : parts.videos).map(item => ({ type: 'video', data: item }));
    return picked.slice(0, ROW_LIMIT);
  }, [data, tab]);

  const seated = isLoading && !!count;
  if (!entries.length && !seated) return null;

  const label = tab === 'videos' ? t('copy.c9a9639463c2', { defaultValue: 'Videos' })
    : tab === 'live' ? t('copy.b64ac05f17e6', { defaultValue: 'Live' })
    : t('copy.be7e2f201293', { defaultValue: 'Images' });
  const move = (direction: number) => {
    const row = scroller.current;
    if (!row) return;
    const sign = getComputedStyle(row).direction === 'rtl' ? -1 : 1;
    row.scrollBy({ left: direction * sign * Math.max(240, row.clientWidth - 120), behavior: 'smooth' });
  };

  return (
    <section data-spotlight-row={tab} aria-label={label}>
      <header>
        <h3>{label}</h3>
        <button type="button" data-spotlight-all aria-label={`${t('feed.seeAll', { defaultValue: 'See all' })}: ${label}`} onClick={() => onSeeAll(tab)}>
          {t('feed.seeAll', { defaultValue: 'See all' })}
          <ChevronRight className="size-4" />
        </button>
        {entries.length > 3 && (
          <span data-spotlight-arrows>
            <button type="button" aria-label={t('common.previous', { defaultValue: 'Previous' })} onClick={() => move(-1)}><ChevronLeft className="size-4" /></button>
            <button type="button" aria-label={t('common.next', { defaultValue: 'Next' })} onClick={() => move(1)}><ChevronRight className="size-4" /></button>
          </span>
        )}
      </header>
      <SwipeableCarousel ref={scroller} className="spotlight-track scrollbar-hide">
        {entries.length
          ? entries.map((entry, index) => <FeedListCard key={entry.data.id} entry={entry} eager={eager && index < 4} />)
          : Array.from({ length: 4 }, (_, index) => <div key={index} data-spotlight-seat aria-hidden><i /><b /><b /></div>)}
      </SwipeableCarousel>
    </section>
  );
}
