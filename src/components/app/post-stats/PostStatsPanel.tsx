import { tokenLabel } from '@/lib/token-label';
/**
 * Full post stats on Post Info, creator only. Every number that can be told
 * apart is split into members (signed in) and visitors (signed out).
 */

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatPostDate } from '@/i18n/post-timestamp';
import { Loader2 } from 'lucide-react';
import { getBestTimes, type PostStats, type PostWatchSummary } from '@/lib/api/dehub/post-stats';
import { buildAvatarUrl } from '@/lib/media-url';
import { usePostStats } from './PostStatsSheet';
import { TokenAmount } from '@/components/app/DhbAmount';
import { BadgeBreakdown } from './BadgeBreakdown';
import { EarningsDashboard } from './EarningsDashboard';
import { AreaChart, ChartLegend, SplitBar, StatTile, StatsSection, VsUsual, fmt, fmtDuration } from './stats-parts';
import { ReachSources } from './ReachSources';
import { rangeForDays, type StatsRange } from './range';
import { asReaction, reactionMeta } from '@/lib/reactions';

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const DAY_DEFAULTS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The UTC week grid moved into the viewer's own time zone, in 3-hour blocks. */
function localBlocks(grid: number[][]): number[][] {
  const offsetH = -new Date().getTimezoneOffset() / 60;
  const out = Array.from({ length: 7 }, () => new Array(8).fill(0));
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const total = d * 24 + h + offsetH;
      const wrapped = ((Math.round(total) % 168) + 168) % 168;
      out[Math.floor(wrapped / 24)][Math.floor((wrapped % 24) / 3)] += grid[d]?.[h] ?? 0;
    }
  }
  return out;
}

function WatchRow({ label, s }: { label: string; s: PostWatchSummary | null }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-3 text-xs tabular-nums items-baseline">
      <span className="text-white/60 truncate">{label}</span>
      <span className="text-white">{s ? fmt(s.plays) : '0'} <span className="text-white/50">{t('postStats.playsLower', 'plays')}</span></span>
      <span className="text-white">{s ? fmtDuration(s.avgSeconds) : '–'}</span>
      <span className="text-white">{s ? `${s.finishedPct}%` : '–'}</span>
    </div>
  );
}

export type StatsPart = 'all' | 'overview' | 'reach' | 'audience' | 'earnings';
export type { StatsRange };

/** Last `range` days of a per-day series (the whole series for 'all'). */
export function sliceRange(values: number[] | undefined, range: StatsRange): number[] {
  const list = values ?? [];
  if (range === 'all') return list;
  // Per-day series can't split a day: 24 hours reads as the last day.
  return list.slice(-(range === '24h' ? 1 : Number(range)));
}
const sum = (list: number[]) => list.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);

/** "weighted · 33 people": what the big number above it is, and the people behind it. */
function WeightedPeople({ people }: { people: number }) {
  const { t } = useTranslation();
  return <>{t('postStats.weightedPeople', { defaultValue: 'weighted · {{n}} people', n: fmt(people) })}</>;
}

/**
 * The picked date range. Overview shows viewers and likes with a per-day
 * chart; Earnings shows only the tips, so the two tabs never repeat each other.
 */
function RangeSummary({ daily, postedAt, range, part }: { daily: NonNullable<PostStats['daily']>; postedAt: string; range: StatsRange; part: 'overview' | 'earnings' }) {
  const { t } = useTranslation();
  const signedIn = sliceRange(daily.signedIn, range);
  const signedOut = sliceRange(daily.signedOut, range);
  const views = sum(signedIn) + sum(signedOut);
  const likers = sum(sliceRange(daily.likes, range));
  const likes = daily.likesWeighted ? Math.max(likers, sum(sliceRange(daily.likesWeighted, range))) : likers;
  const tips = sum(sliceRange(daily.tips, range));
  const olderThanSeries = Date.now() - new Date(postedAt).getTime() > 90 * 86_400_000;
  const title = range === 'all'
    ? t('postStats.rangeTitleAll', 'Since it was posted')
    : t('postStats.rangeTitleDays', { defaultValue: 'Last {{n}} days', n: range });
  const note = range === 'all' && olderThanSeries ? (
    <p className="text-[11px] text-white/40 mt-2">{t('postStats.range90Note', 'Per-day numbers cover the last 90 days.')}</p>
  ) : null;
  if (part === 'earnings') {
    return (
      <StatsSection title={title} aside={t('postStats.rangeTotals', 'totals')}>
        <StatTile label={t('postStats.rangeTips', 'Tips')} value={<TokenAmount amount={tips.toLocaleString()} coinClassName="h-4 w-4" />} />
        {note}
      </StatsSection>
    );
  }
  return (
    <StatsSection title={title} aside={t('postStats.rangeTotals', 'totals')}>
      <div className="grid grid-cols-2 gap-2">
        <StatTile label={t('postStats.rangeViewers', 'New viewers')} value={fmt(views)} />
        <StatTile
          label={t('postInfo.likes')}
          value={fmt(likes)}
          sub={daily.likesWeighted ? <WeightedPeople people={likers} /> : undefined}
        />
      </div>
      {views > 0 && signedIn.length > 1 ? (
        <div className="mt-3">
          <div className="text-xs text-white/60 mb-2">{t('postStats.perDayChart', 'Viewers per day')}</div>
          <AreaChart series={[signedIn, signedOut]} height={80} label={title} />
          <div className="mt-2">
            <ChartLegend items={[{ label: t('postStats.members', 'Members') }, { label: t('postStats.visitors', 'Signed out'), faint: true }]} />
          </div>
        </div>
      ) : views === 0 ? (
        <p className="text-xs text-white/50 mt-3">{t('postStats.rangeNoData', 'No new viewers in this range yet.')}</p>
      ) : null}
      {note}
    </StatsSection>
  );
}

/** Total time like "42h 10m", "12m" or "40s". */
function fmtTotalTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Overview's top card: the post itself and the six numbers a creator wants
 * first, so nobody has to open other tabs to know how it did.
 */
function AtAGlance({ data, views, post }: { data: PostStats; views?: number; post?: { title?: string | null; imageUrl?: string | null } }) {
  const { t, i18n } = useTranslation();
  const { reach, engagement, followers, money, usual } = data;
  const reactors = engagement.likers ?? engagement.likes;
  // Every action counts: reactions, comments, saves, reposts, quotes, shares.
  const actions = reactors + engagement.comments + (engagement.saves || 0) + (engagement.reposts || 0) + (engagement.quotes || 0)
    + (engagement.shares ? engagement.shares.signedIn + engagement.shares.signedOut : 0);
  const rate = reach.people > 0 ? (actions / reach.people) * 100 : 0;
  const earned = (money.tips || 0) + (money.ppvRevenue || 0);
  return (
    <StatsSection title={t('postStats.atAGlance', 'At a glance')}>
      <div className="flex items-center gap-3 mb-3 min-w-0">
        {post?.imageUrl ? (
          <img src={post.imageUrl} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
        ) : null}
        <div className="min-w-0">
          {post?.title ? <p className="text-sm font-semibold text-white line-clamp-2 leading-snug">{post.title}</p> : null}
          <p className="text-xs text-white/60 mt-0.5">
            {t('postStats.postedOn', { defaultValue: 'Posted {{date}}', date: formatPostDate(new Date(data.postedAt), i18n.language, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) })}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <StatTile label={t('postStats.totalViews', 'Total views')} value={fmt(Math.max(views ?? 0, reach.plays))} sub={<WeightedPeople people={reach.people} />} />
        <StatTile label={t('postStats.uniqueReach', 'Unique reach')} value={fmt(reach.people)} sub={<VsUsual value={reach.people} usual={usual?.people} />} />
        <StatTile
          label={t('postStats.peopleReacted', 'People who reacted')}
          value={fmt(reactors)}
          sub={engagement.likers != null ? t('postStats.weightedLikes', { defaultValue: '{{n}} weighted likes', n: fmt(engagement.likes) }) : undefined}
        />
        <StatTile label={t('postStats.engagementRate', 'Engagement rate')} value={`${rate >= 10 ? Math.round(rate) : rate.toFixed(1)}%`} sub={t('postStats.engagementRateSub', 'likes, comments, saves, reposts, shares ÷ reach')} />
        <StatTile label={t('postStats.newFollowers', 'New followers')} value={`+${fmt(followers.gained)}`} sub={t('postStats.afterWatching', 'followed after seeing it')} />
        <StatTile label={t('postInfo.comments')} value={fmt(engagement.comments)} sub={<VsUsual value={engagement.comments} usual={usual?.comments} />} />
        <StatTile className="col-span-2" label={t('postStats.totalEarned', 'Total earned')} value={<TokenAmount amount={earned.toLocaleString()} coinClassName="h-4 w-4" />} sub={t('postStats.totalEarnedSub', 'tips + pay-per-view')} />
      </div>
    </StatsSection>
  );
}

/** Plain words on what each number counts, so nothing reads as a mystery. */
function HowCounted({ opens = false }: { opens?: boolean }) {
  const { t } = useTranslation();
  const rows = [
    t('postStats.howViews', 'Views: each signed-in person once, and each signed-out device once.'),
    t('postStats.howWeighted', 'Weighted: views and likes on the post count each person by their badge. No badge counts 1, Crab 2, up to Megalodon 14. People counts everyone once.'),
    opens
      ? t('postStats.howOpens', 'Post opens: every time it was opened, repeats included.')
      : t('postStats.howPlays', 'Plays: every time it was opened or played, repeats included.'),
    t('postStats.howLikes', 'Likes and dislikes: what people have right now (an undo takes it away).'),
    t('postStats.howWatch', 'Watch time: counted since 31 Oct 2026, so older plays show no watch time.'),
    t('postStats.howTaps', 'Shares, link clicks and taps to your profile: counted when someone taps them.'),
    t('postStats.howTips', 'Tips: tokens people tipped on this post, exact amount.'),
    t('postStats.howDays', 'Per-day numbers use UTC days.'),
  ];
  return (
    <details className="bg-white/5 rounded-xl p-4 border border-white/10 group">
      <summary className="text-sm font-medium text-white/60 cursor-pointer list-none flex items-center justify-between">
        {t('postStats.howCounted', 'How each number is counted')}
        <span className="text-white/40 group-open:rotate-180 transition-transform" aria-hidden>▾</span>
      </summary>
      <ul className="mt-3 flex flex-col gap-1.5 text-xs text-white/70 leading-relaxed">
        {rows.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </details>
  );
}

export function PostStatsPanel({ tokenId, views, post, part = 'all', range = '30' }: {
  tokenId: string;
  /** Title and picture for the Overview's post preview. */
  post?: { title?: string | null; imageUrl?: string | null };
  /** The post's view count, the same number its card shows. */
  views?: number;
  /** Which tab of Post Info this is drawn on; 'all' stacks every section. */
  part?: StatsPart;
  /** Date range for the per-day numbers. */
  range?: StatsRange;
}) {
  const show = (...parts: StatsPart[]) => part === 'all' || parts.includes(part);
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError } = usePostStats(tokenId);
  const best = useQuery({ queryKey: ['post-stats-best-times'], queryFn: getBestTimes, staleTime: 10 * 60_000, retry: false, enabled: part === 'all' || part === 'audience' });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-5 h-5 text-zinc-500 animate-spin" />
      </div>
    );
  }
  if (isError || !data) return null;

  const { reach, engagement, watching, followers, money, usual, hourly } = data;
  const total = hourly.signedIn.map((v, i) => v + (hourly.signedOut[i] ?? 0));
  const peakIdx = total.indexOf(Math.max(...total));
  const peakAt = new Date(new Date(hourly.start).getTime() + peakIdx * 3_600_000);
  const watch = watching.all;
  const devicesTotal = data.devices.ios + data.devices.android + data.devices.web;
  const blocks = best.data && best.data.total > 0 ? localBlocks(best.data.grid) : null;
  const blockMax = blocks ? Math.max(1, ...blocks.flat()) : 1;
  let bestCell: [number, number] | null = null;
  if (blocks) {
    blocks.forEach((row, d) => row.forEach((v, b) => {
      if (!bestCell || v > blocks[bestCell[0]][bestCell[1]]) bestCell = [d, b];
    }));
  }
  const likers = engagement.likers ?? null;
  const playable = !!data.duration || ['video', 'audio', 'music', 'live'].includes(String(data.postType || ''));
  const likeBoost = likers != null ? Math.max(0, engagement.likes - likers) : 0;
  const viewBoost = Math.max(0, reach.badgeWeight || 0);
  // Photo posts, or anything someone has saved a picture of.
  const downloads = engagement.downloads && (data.postType === 'feed-images' || engagement.downloads.people > 0) ? engagement.downloads : null;
  const inOut = (v: { signedIn: number; signedOut: number }) =>
    t('postStats.inOut', { defaultValue: '{{in}} members · {{out}} signed out', in: fmt(v.signedIn), out: fmt(v.signedOut) });

  return (
    <div className="space-y-6" data-post-stats-panel>
      {part === 'overview' ? <AtAGlance data={data} views={views} post={post} /> : null}

      {part === 'earnings' && data.earnings ? (
        <EarningsDashboard earnings={data.earnings} range={rangeForDays(range)} people={reach.people} />
      ) : data.daily && (part === 'overview' || part === 'earnings') ? (
        <RangeSummary daily={data.daily} postedAt={data.postedAt} range={rangeForDays(range)} part={part} />
      ) : null}

      {show('reach') ? (
      <>
      {part === 'reach' && data.sources ? <ReachSources stats={data} range={range} /> : null}
      <StatsSection title={t('postStats.reach', 'Reach')}>
        <div className="grid grid-cols-3 gap-2">
          {/* Lead with the number the post's card shows, so the two never
              disagree; unique people sit under it. */}
          {views != null ? (
            <StatTile label={t('postInfo.views', 'Views')} value={fmt(Math.max(views, reach.plays))} sub={<WeightedPeople people={reach.people} />} />
          ) : (
            <StatTile label={t('postStats.people', 'People')} value={fmt(reach.people)} sub={<VsUsual value={reach.people} usual={usual?.people} />} />
          )}
          <StatTile label={t('postStats.members', 'Members')} value={fmt(reach.signedIn)} sub={t('postStats.signedIn', 'signed in')} />
          <StatTile label={t('postStats.visitors', 'Signed out')} value={fmt(reach.signedOut)} sub={t('postStats.noAccount', 'no account')} />
          <StatTile label={playable ? t('postStats.plays', 'Plays') : t('postStats.opens', 'Post opens')} value={fmt(reach.plays)} sub={t('postStats.withRepeats', { defaultValue: '{{n}} repeats', n: fmt(reach.repeats) })} />
          <StatTile label={playable ? t('postStats.playsMembers', 'Plays by members') : t('postStats.opensMembers', 'Opens by members')} value={fmt(reach.playsSignedIn)} />
          <StatTile label={playable ? t('postStats.playsVisitors', 'Plays signed out') : t('postStats.opensVisitors', 'Opens signed out')} value={fmt(reach.playsSignedOut)} />
          {downloads ? (
            <StatTile icon={<span aria-hidden className="text-sm leading-none">📥</span>} className="col-span-3" label={t('postStats.downloads', 'Downloads')} value={fmt(downloads.people)} sub={t('postStats.downloadsSub', 'people who saved the photo, each once')} />
          ) : null}
        </div>
      </StatsSection>

      <StatsSection title={t('postStats.whoSawIt', 'Who saw it')} aside={t('postStats.byBadge', 'by badge')}>
        <BadgeBreakdown badges={data.badges} signedOut={reach.signedOut} />
      </StatsSection>

      <StatsSection
        title={t('postStats.first48', 'First 48 hours')}
        aside={total[peakIdx] > 0 ? t('postStats.peak', { defaultValue: 'Peak {{time}} · {{n}}', time: formatPostDate(peakAt, i18n.language, { weekday: 'short', hour: 'numeric' }), n: fmt(total[peakIdx]) }) : undefined}
      >
        <AreaChart series={[hourly.signedIn, hourly.signedOut]} height={96} label={t('postStats.first48', 'First 48 hours')} />
        <div className="mt-2">
          <ChartLegend items={[{ label: t('postStats.members', 'Members') }, { label: t('postStats.visitors', 'Signed out'), faint: true }]} />
        </div>
      </StatsSection>

      {data.duration ? (
        <StatsSection title={t('postStats.watching', 'Watching')} aside={fmtDuration(data.duration)}>
          {watch ? (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <StatTile label={t('postStats.avgWatch', 'Avg watch')} value={fmtDuration(watch.avgSeconds)} />
                <StatTile label={t('postStats.finished', 'Finished')} value={`${watch.finishedPct}%`} />
                <StatTile
                  label={t('postStats.bigDrop', 'Big drop')}
                  value={watch.biggestDropAt != null ? fmtDuration((watch.biggestDropAt / 100) * data.duration) : '–'}
                  sub={watch.biggestDropPct ? t('postStats.leave', { defaultValue: '{{pct}}% leave', pct: watch.biggestDropPct }) : undefined}
                />
                <StatTile className="col-span-3" label={t('postStats.totalWatch', 'Total watch time')} value={fmtTotalTime(watch.avgSeconds * watch.plays)} sub={t('postStats.totalWatchSub', { defaultValue: 'across {{n}} plays', n: fmt(watch.plays) })} />
              </div>
              <div className="bg-white/5 rounded-lg p-3">
                <div className="text-xs text-white/60 mb-2">{t('postStats.stillWatching', 'Still watching')}</div>
                <AreaChart series={[watch.retention]} height={80} marker={watch.biggestDropAt != null ? Math.round(watch.biggestDropAt / 5) : null} label={t('postStats.stillWatching', 'Still watching')} />
                <div className="flex justify-between text-[10px] text-white/50 mt-1 tabular-nums">
                  <span>0:00</span><span>{fmtDuration(data.duration / 2)}</span><span>{fmtDuration(data.duration)}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-3 text-[10px] uppercase tracking-wider text-white/40">
                  <span /><span>{t('postStats.playsLower', 'plays')}</span><span>{t('postStats.avg', 'avg')}</span><span>{t('postStats.finishedLower', 'finished')}</span>
                </div>
                <WatchRow label={t('postStats.members', 'Members')} s={watching.signedIn} />
                <WatchRow label={t('postStats.visitors', 'Signed out')} s={watching.signedOut} />
              </div>
            </div>
          ) : (
            <p className="text-xs text-white/50">{t('postStats.noWatchYet', 'Watch time shows here once people play it. It started counting on 31 Oct 2026.')}</p>
          )}
        </StatsSection>
      ) : null}
      </>
      ) : null}

      {show('overview') ? (
      <>
      <StatsSection title={t('postStats.engagement', 'Engagement')}>
        <div className="grid grid-cols-3 gap-2">
          <StatTile icon={<span aria-hidden className="text-sm leading-none">👍</span>}
            label={t('postInfo.likes')}
            value={fmt(engagement.likes)}
            sub={likers != null ? (
              <span className="flex flex-col gap-0.5">
                <span><WeightedPeople people={likers} /></span>
                <VsUsual value={engagement.likes} usual={usual?.likes} />
              </span>
            ) : <VsUsual value={engagement.likes} usual={usual?.likes} />}
          />
          <StatTile icon={<span aria-hidden className="text-sm leading-none">💬</span>} label={t('postInfo.comments')} value={fmt(engagement.comments)} sub={<VsUsual value={engagement.comments} usual={usual?.comments} />} />
          <StatTile icon={<span aria-hidden className="text-sm leading-none">🔖</span>} label={t('postStats.saves', 'Saves')} value={fmt(engagement.saves)} sub={<VsUsual value={engagement.saves} usual={usual?.saves} />} />
          <StatTile icon={<span aria-hidden className="text-sm leading-none">🔁</span>} label={t('postStats.reposts', 'Reposts')} value={fmt(engagement.reposts)} sub={<VsUsual value={engagement.reposts} usual={usual?.reposts} />} />
          <StatTile icon={<span aria-hidden className="text-sm leading-none">💭</span>} label={t('postStats.quotes', 'Quotes')} value={fmt(engagement.quotes)} />
          <StatTile icon={<span aria-hidden className="text-sm leading-none">👎</span>} label={t('postInfo.dislikes')} value={fmt(engagement.dislikes)} />
          {likeBoost + viewBoost > 0 ? (
            <StatTile icon={<span aria-hidden className="text-sm leading-none">⚡</span>}
              className="col-span-3"
              label={t('postStats.badgeBoost', 'Badge boost')}
              value={t('postStats.badgeBoostValue', { defaultValue: '+{{likes}} likes · +{{views}} views', likes: fmt(likeBoost), views: fmt(viewBoost) })}
              sub={t('postStats.badgeBoostSub', 'extra weight from viewers and likers with badges')}
            />
          ) : null}
          <StatTile icon={<span aria-hidden className="text-sm leading-none">❤️</span>} className="col-span-3" label={t('postInfo.likeRatio')} value={`${engagement.likes + engagement.dislikes > 0 ? Math.round((engagement.likes / (engagement.likes + engagement.dislikes)) * 100) : 100}%`} />
          <StatTile icon={<span aria-hidden className="text-sm leading-none">📤</span>} className="col-span-3" label={t('postStats.shares', 'Shares')} value={fmt(engagement.shares.signedIn + engagement.shares.signedOut)} sub={inOut(engagement.shares)} />
          {downloads ? (
            <StatTile icon={<span aria-hidden className="text-sm leading-none">📥</span>} className="col-span-3" label={t('postStats.downloads', 'Downloads')} value={fmt(downloads.people)} sub={inOut(downloads)} />
          ) : null}
          <StatTile icon={<span aria-hidden className="text-sm leading-none">🔗</span>} className="col-span-3" label={t('postStats.linkClicks', 'Link clicks')} value={fmt(engagement.linkClicks.signedIn + engagement.linkClicks.signedOut)} sub={inOut(engagement.linkClicks)} />
          <StatTile icon={<span aria-hidden className="text-sm leading-none">👤</span>} className="col-span-3" label={t('postStats.profileTaps', 'Taps to your profile')} value={fmt(engagement.profileTaps.signedIn + engagement.profileTaps.signedOut)} sub={inOut(engagement.profileTaps)} />
        </div>
        {Object.keys(engagement.reactions || {}).length ? (
          <div className="flex flex-wrap gap-2 mt-3">
            {Object.entries(engagement.reactions).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
              const r = asReaction(k);
              const meta = r ? reactionMeta(r) : null;
              return (
                <span key={k} title={meta?.label ?? k} className="text-xs px-2.5 py-1 rounded-full bg-white/10 text-white tabular-nums inline-flex items-center gap-1.5">
                  {meta ? <span aria-label={meta.label} className="text-sm leading-none">{meta.emoji}</span> : k}
                  {fmt(n)}
                </span>
              );
            })}
          </div>
        ) : null}
      </StatsSection>
      </>
      ) : null}

      {show('audience') ? (
      <>
      <StatsSection title={t('postStats.audience', 'Audience')}>
        <div className="flex flex-col gap-3">
          <StatTile label={t('postStats.newFollowers', 'New followers')} value={`+${fmt(followers.gained)}`} sub={t('postStats.afterWatching', 'followed after seeing it')} />
          {followers.viewersWhoFollow + followers.viewersNew > 0 ? (
            <SplitBar left={followers.viewersWhoFollow} percent right={followers.viewersNew} leftLabel={t('postStats.yourFollowers', 'your followers')} rightLabel={t('postStats.newToYou', 'new to you')} />
          ) : null}
          {devicesTotal > 0 ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-white/60">{t('postStats.devices', 'Device (members)')}</span>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden flex gap-0.5">
                <div className="h-full bg-white" style={{ width: `${(data.devices.ios / devicesTotal) * 100}%` }} />
                <div className="h-full bg-white/60" style={{ width: `${(data.devices.android / devicesTotal) * 100}%` }} />
                <div className="h-full bg-white/30" style={{ width: `${(data.devices.web / devicesTotal) * 100}%` }} />
              </div>
              <div className="flex justify-between text-xs text-white/60 tabular-nums">
                <span>iPhone <b className="text-white">{Math.round((data.devices.ios / devicesTotal) * 100)}%</b></span>
                <span>Android <b className="text-white">{Math.round((data.devices.android / devicesTotal) * 100)}%</b></span>
                <span>Web <b className="text-white">{Math.round((data.devices.web / devicesTotal) * 100)}%</b></span>
              </div>
            </div>
          ) : null}
        </div>
      </StatsSection>
      </>
      ) : null}

      {show('earnings') && money.topSupporters.length ? (
        <StatsSection title={t('postStats.topSupporters', 'Top supporters')} aside={`${fmt(money.tips)} ${tokenLabel()}`}>
          <ul className="flex flex-col gap-2">
            {money.topSupporters.map((s) => {
              const name = s.displayName || s.username || `${s.address.slice(0, 6)}…`;
              const avatar = buildAvatarUrl(s.address, s.avatarImageUrl || undefined);
              return (
                <li key={s.address} className="flex items-center gap-2.5 text-sm">
                  {avatar ? <img src={avatar} alt="" className="w-7 h-7 rounded-avatar object-cover" /> : <span className="w-7 h-7 rounded-avatar bg-white/10" />}
                  <span className="flex-1 min-w-0 truncate text-white">{name}</span>
                  <span className="font-semibold text-white tabular-nums">{fmt(s.amount)}</span>
                </li>
              );
            })}
          </ul>
        </StatsSection>
      ) : null}

      {show('audience') && blocks ? (
        <StatsSection title={t('postStats.bestTime', 'When your people watch')} aside={t('postStats.last30', 'last 30 days')}>
          <div className="grid grid-cols-[28px_repeat(8,minmax(0,1fr))] gap-[3px] text-[9px] text-white/50 items-center">
            <span />
            {['00', '03', '06', '09', '12', '15', '18', '21'].map((h) => <span key={h} className="text-center">{h}</span>)}
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <div key={d} className="contents">
                <span>{t(`postStats.day.${DAY_KEYS[d]}`, DAY_DEFAULTS[d])}</span>
                {blocks[d].map((v, b) => (
                  <i
                    key={b}
                    className="block h-4 rounded-[4px] bg-white"
                    style={{ opacity: 0.08 + (v / blockMax) * 0.92, outline: bestCell && bestCell[0] === d && bestCell[1] === b ? '1.5px solid currentColor' : undefined, outlineOffset: 1 }}
                    title={String(v)}
                  />
                ))}
              </div>
            ))}
          </div>
          {bestCell ? (
            <p className="text-xs text-white/70 mt-3">
              {t('postStats.bestTip', {
                defaultValue: 'Most of your viewers show up {{day}} around {{hour}}:00. Posting just before then gives a post the best start.',
                day: t(`postStats.day.${DAY_KEYS[bestCell[0]]}`, DAY_DEFAULTS[bestCell[0]]),
                hour: String(bestCell[1] * 3).padStart(2, '0'),
              })}
            </p>
          ) : null}
        </StatsSection>
      ) : null}

      {part === 'reach' ? <HowCounted opens={!playable} /> : null}
    </div>
  );
}

export default PostStatsPanel;
