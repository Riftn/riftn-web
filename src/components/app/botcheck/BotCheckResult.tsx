/**
 * The three results on /botcheck: the meter for an account, the same page for
 * one post, and two accounts side by side.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, TriangleAlert } from 'lucide-react';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { BOTCHECK_COPY, type BotCheckCopyKey } from '@/lib/botcheck-copy';
import {
  allStats,
  bandOf,
  pointsToBots,
  replyTotals,
  shortRate,
  type Band,
  type BotCheck,
  type CheckedPost,
  type Signal,
  type SignalKey,
  type Stat,
} from '@/lib/botcheck';

export function useBotCheckCopy() {
  const { t } = useTranslation();
  return (key: BotCheckCopyKey, opts?: Record<string, unknown>) =>
    t(`botCheckPage.${key}`, { defaultValue: BOTCHECK_COPY[key], ...opts });
}
type Tx = ReturnType<typeof useBotCheckCopy>;

const BAND_COPY: Record<Band, BotCheckCopyKey> = { few: 'bandFew', some: 'bandSome', strong: 'bandStrong', veryStrong: 'bandVeryStrong' };
const BAND_INK: Record<Band, string> = { few: 'var(--bc-good)', some: 'var(--bc-fair)', strong: 'var(--bc-warn)', veryStrong: 'var(--bc-bad)' };
const BAND_FILL: Record<Band, string> = { few: 'var(--bc-good-fill)', some: 'var(--bc-fair-fill)', strong: 'var(--bc-warn-fill)', veryStrong: 'var(--bc-bad-fill)' };
const SIGNAL_TITLE: Record<SignalKey, BotCheckCopyKey> = { pl: 'sigPl', pr: 'sigPr', q: 'sigQ', rpl: 'sigRpl' };
const SIGNAL_ROW: Record<SignalKey, BotCheckCopyKey> = { pl: 'rowPl', pr: 'rowPr', q: 'rowQ', rpl: 'rowRpl' };
const MUTED = 'text-[13px] leading-snug opacity-80';
const HAIRLINE = { borderColor: 'var(--kit-hairline)' };

const rate = (v: number) => formatCount(shortRate(v));

function Rule() {
  return <div className="my-5 border-t" style={HAIRLINE} />;
}

function Avatar({ post, className }: { post: CheckedPost; className: string }) {
  const { avatar } = post.author;
  return avatar ? (
    <img src={avatar} alt="" referrerPolicy="no-referrer" className={cn('shrink-0 rounded-[20%] object-cover', className)} />
  ) : (
    <span className={cn('shrink-0 rounded-[20%]', className)} style={{ background: 'var(--kit-chip-bg)' }} />
  );
}

function Who({ post, detail }: { post: CheckedPost; detail: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar post={post} className="h-11 w-11" />
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold text-white">{post.author.name}</p>
        <p className={cn('truncate', MUTED)} dir="ltr">@{post.author.handle} · {detail}</p>
      </div>
    </div>
  );
}

/** Half-circle meter: green on the left at 0, red on the right at 100. */
function Dial({ score, tx }: { score: number; tx: Tx }) {
  const at = (p: number, r: number) => {
    const a = Math.PI * (1 - p / 100);
    return `${(130 + r * Math.cos(a)).toFixed(2)} ${(122 - r * Math.sin(a)).toFixed(2)}`;
  };
  const arcs: [number, number, Band][] = [[0, 24.2, 'few'], [25.8, 49.2, 'some'], [50.8, 74.2, 'strong'], [75.8, 100, 'veryStrong']];
  const p = Math.min(98.5, Math.max(1.5, score));
  return (
    <div className="mx-auto w-full max-w-[290px]" dir="ltr">
      <svg viewBox="0 0 260 134" className="block w-full" role="img" aria-label={`${score} ${tx('outOf')}`}>
        <mask id="botcheck-gap">
          <rect width="260" height="134" fill="#fff" />
          <path d={`M${at(p, 88)}L${at(p, 120)}`} stroke="#000" strokeWidth="14" />
        </mask>
        <g mask="url(#botcheck-gap)" fill="none" strokeWidth="16">
          {arcs.map(([from, to, band]) => (
            <path key={band} d={`M${at(from, 104)}A104 104 0 0 1 ${at(to, 104)}`} style={{ stroke: BAND_FILL[band] }} />
          ))}
        </g>
        <path d={`M${at(p, 91)}L${at(p, 117)}`} strokeWidth="6" strokeLinecap="round" style={{ stroke: 'var(--bc-plain)' }} />
        <text x="130" y="112" textAnchor="middle" fontSize="58" fontWeight="700" letterSpacing="-2" style={{ fill: 'var(--bc-plain)' }}>
          {score}
        </text>
      </svg>
      <div className="mt-1 flex items-baseline justify-between gap-2 text-[13px] font-semibold">
        <span style={{ color: 'var(--bc-good)' }}>{tx('looksReal')}</span>
        <span className="font-normal opacity-80">{tx('outOf')}</span>
        <span style={{ color: 'var(--bc-bad)' }}>{tx('looksBotted')}</span>
      </div>
    </div>
  );
}

function Verdict({ check, tx }: { check: BotCheck; tx: Tx }) {
  if (check.score === null) {
    return (
      <div className="mt-3">
        <p className="text-[19px] font-semibold leading-tight text-white">{tx('noScore')}</p>
        <p className={cn('mt-1', MUTED)}>{tx(check.why === 'limit' ? 'noScoreLimit' : 'noScoreThin')}</p>
      </div>
    );
  }
  return (
    <div className="mt-3">
      <p className="text-[19px] font-semibold leading-tight text-white">{tx(BAND_COPY[bandOf(check.score)])}</p>
      <p className={cn('mt-1', MUTED)}>{tx('above', { above: check.above, others: check.others })}</p>
      <p className={cn('mt-2', MUTED)}>{tx('proof')}</p>
    </div>
  );
}

/** Likes on the post next to likes on each kind of reply, on one scale. */
function ReplyBars({ posts, tx }: { posts: CheckedPost[]; tx: Tx }) {
  const totals = replyTotals(posts);
  if (!totals) return null;
  const many = posts.length > 1;
  const top = Math.max(totals.post, totals.for, totals.against, totals.unclear, 1);
  const rows: [BotCheckCopyKey, number, string][] = [
    [many ? 'barPosts' : 'barPost', totals.post, 'var(--bc-plain)'],
    ['barFor', totals.for, 'var(--bc-good-fill)'],
    ['barAgainst', totals.against, 'var(--bc-bad-fill)'],
    ['barUnclear', totals.unclear, 'var(--bc-soft)'],
  ];
  return (
    <div data-botcheck-bars>
      <h2 className="sr-only">{tx('barsTitle')}</h2>
      <p className="text-[17px] font-semibold leading-snug text-white">
        {tx(many ? 'barsHeadlineMany' : 'barsHeadlineOne', { likes: formatCount(totals.post), supporters: formatCount(totals.for) })}
      </p>
      <dl className="mt-3 space-y-2.5">
        {rows.map(([label, value, color]) => (
          <div key={label} className="grid grid-cols-[116px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[160px_minmax(0,1fr)]">
            <dt className="text-[13px] leading-tight opacity-85">{tx(label)}</dt>
            <dd className="flex items-center gap-2.5">
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-6 min-w-[3px] rounded-[6px]"
                  style={{ width: `calc((100% - 56px) * ${(value / top).toFixed(4)})`, background: color }}
                />
                <span className="text-[14px] font-semibold tabular-nums text-white">{formatCount(value)}</span>
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className={cn('mt-3', MUTED)}>{tx('barsNote')}</p>
    </div>
  );
}

function SignalList({ title, ink, icon, signals, empty, tx }: { title: string; ink: string; icon: ReactNode; signals: Signal[]; empty: string; tx: Tx }) {
  return (
    <div>
      <h2 className="text-[15px] font-semibold" style={{ color: ink }}>{title}</h2>
      {signals.length ? (
        <ul className="mt-1">
          {signals.map((s) => (
            <li key={s.k} className="flex gap-3 border-b py-3 last:border-b-0" style={HAIRLINE}>
              <span aria-hidden="true" className="mt-px shrink-0" style={{ color: ink }}>{icon}</span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold leading-snug text-white">{tx(SIGNAL_TITLE[s.k], { value: rate(s.v) })}</p>
                <p className={cn('mt-0.5', MUTED)}>{tx('sigTypical', { typical: rate(s.mid) + (s.k === 'q' ? '%' : '') })}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn('mt-2', MUTED)}>{empty}</p>
      )}
    </div>
  );
}

function Signals({ check, tx }: { check: BotCheck; tx: Tx }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 sm:gap-7">
      <SignalList title={tx('pointsBots')} ink="var(--bc-bad)" icon={<TriangleAlert size={20} />} signals={check.signals.filter(pointsToBots)} empty={tx('nothingBots')} tx={tx} />
      <SignalList title={tx('pointsReal')} ink="var(--bc-good)" icon={<Check size={20} />} signals={check.signals.filter((s) => !pointsToBots(s))} empty={tx('nothingReal')} tx={tx} />
    </div>
  );
}

/** Every number the check read, one column per account. */
function AllStats({ checks, tx }: { checks: BotCheck[]; tx: Tx }) {
  const columns = checks.map(allStats);
  const lookup = columns.map((groups) => new Map(groups.flatMap((g) => g.stats.map((s) => [s.key, s] as const))));
  const show = (s: Stat | undefined) => (s ? `${rate(s.value)}${s.percent ? '%' : ''}` : '–');
  return (
    <PageSection title={tx('statsTitle')} className="mt-3" data-botcheck-stats>
      <p className={MUTED}>{tx('statsNote')}</p>
      {columns[0].map((group) => (
        <div key={group.key} className="mt-5">
          <h3 className="text-[14px] font-semibold text-white">{tx(group.key)}</h3>
          <dl className="mt-1">
            {group.stats.map((s) => (
              <div key={s.key} className="flex items-baseline justify-between gap-3 border-b py-2.5 last:border-b-0" style={HAIRLINE}>
                <dt className="min-w-0 text-[13px] leading-snug opacity-85">{tx(s.key)}</dt>
                {lookup.map((values, i) => (
                  <dd
                    key={i}
                    className={cn('shrink-0 text-end text-[14px] font-semibold tabular-nums text-white', i === 0 && 'ms-auto', checks.length > 1 && 'w-16')}
                  >
                    {show(values.get(s.key))}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        </div>
      ))}
    </PageSection>
  );
}

function TopReplies({ post, tx }: { post: CheckedPost; tx: Tx }) {
  if (!post.top.length) return null;
  const ink = { supportive: 'var(--bc-good)', critical: 'var(--bc-bad)', unclear: undefined };
  const label = { supportive: 'barFor', critical: 'barAgainst', unclear: 'barUnclear' } as const;
  return (
    <PageSection title={tx('repliesTitle')} className="mt-3">
      <ul>
        {post.top.map((r, i) => (
          <li key={i} className="flex gap-3 border-b py-3 last:border-b-0" style={HAIRLINE}>
            <span className="w-12 shrink-0 text-end text-[14px] font-semibold tabular-nums text-white">{formatCount(r.likes)}</span>
            <div className="min-w-0">
              <p className="text-[14px] leading-snug text-white [overflow-wrap:anywhere]" dir="auto">{r.text || tx('pictureOnly')}</p>
              {r.mood ? <p className="mt-0.5 text-[13px] font-semibold" style={{ color: ink[r.mood] }}>{tx(label[r.mood])}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

export function BotCheckResult({ check, onOpenPost, single }: { check: BotCheck; single: boolean; onOpenPost: (post: CheckedPost) => void }) {
  const tx = useBotCheckCopy();
  const first = check.posts[0];
  const detail = single
    ? tx('views', { views: formatCount(first.m.V ?? 0) })
    : tx('followers', { followers: formatCount(first.author.followers) });
  return (
    <>
      <PageSection className="mt-3" data-botcheck-result={single ? 'post' : 'account'}>
        <div className={cn('grid items-center gap-5', check.score !== null && 'sm:grid-cols-2 sm:gap-7')}>
          {check.score !== null ? <Dial score={check.score} tx={tx} /> : null}
          <div className="min-w-0">
            <Who post={first} detail={detail} />
            {single && first.text ? (
              <p className="mt-3 text-[15px] leading-snug text-white [overflow-wrap:anywhere]" dir="auto">{first.text}</p>
            ) : null}
            <Verdict check={check} tx={tx} />
          </div>
        </div>
        {replyTotals(check.posts) ? <Rule /> : null}
        <ReplyBars posts={check.posts} tx={tx} />
        <Rule />
        <Signals check={check} tx={tx} />
      </PageSection>
      <AllStats checks={[check]} tx={tx} />
      {single ? (
        <TopReplies post={first} tx={tx} />
      ) : (
        <PageSection title={tx('postsTitle')} className="mt-3">
          <ul>
            {check.posts.map((p) => (
              <li key={p.id} className="border-b last:border-b-0" style={HAIRLINE}>
                <button type="button" onClick={() => onOpenPost(p)} className="block w-full py-3 text-start active:opacity-70">
                  <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-white [overflow-wrap:anywhere]" dir="auto">{p.text || tx('pictureOnly')}</span>
                  <span className={cn('mt-0.5 block', MUTED)}>{tx('postStats', { likes: formatCount(p.m.L), replies: formatCount(p.replies) })}</span>
                </button>
              </li>
            ))}
          </ul>
        </PageSection>
      )}
    </>
  );
}

export function BotCheckCompare({ a, b, onOpen }: { a: BotCheck; b: BotCheck; onOpen: (handle: string) => void }) {
  const tx = useBotCheckCopy();
  const sides = [a, b];
  const keys = (['pl', 'pr', 'q', 'rpl'] as SignalKey[]).filter((k) => sides.every((s) => s.signals.some((x) => x.k === k)));
  const of = (s: BotCheck, k: SignalKey) => s.signals.find((x) => x.k === k)!;
  return (
    <>
      <PageSection className="mt-3" data-botcheck-result="compare">
        <div className="grid grid-cols-2 gap-3">
          {sides.map((s, i) => (
            <button key={i} type="button" onClick={() => onOpen(s.posts[0].author.handle)} className="flex min-w-0 flex-col items-center text-center active:opacity-70">
              <Avatar post={s.posts[0]} className="h-16 w-16" />
              <span className="mt-2 line-clamp-1 w-full text-[15px] font-semibold text-white">{s.posts[0].author.name}</span>
              <span className={MUTED}>{tx('followers', { followers: formatCount(s.posts[0].author.followers) })}</span>
              <span
                className="mt-3 text-[56px] font-bold leading-none tracking-[-0.04em] tabular-nums"
                style={{ color: s.score === null ? 'var(--bc-soft)' : BAND_INK[bandOf(s.score)] }}
              >
                {s.score ?? '–'}
              </span>
              <span className="mt-1.5 text-[14px] font-semibold text-white">{tx(s.score === null ? 'noScore' : BAND_COPY[bandOf(s.score)])}</span>
            </button>
          ))}
        </div>
        {sides.some((s) => s.score === null) ? (
          <p className={cn('mt-3 text-center', MUTED)}>{tx(sides.some((s) => s.why === 'limit') ? 'noScoreLimit' : 'noScoreThin')}</p>
        ) : (
          <div className="mt-7" dir="ltr">
            <div className="relative h-2.5 rounded-[5px]" style={{ background: 'linear-gradient(90deg, var(--bc-good-fill), var(--bc-fair-fill) 45%, var(--bc-warn-fill) 68%, var(--bc-bad-fill))' }}>
              {sides.map((s, i) => (
                <span
                  key={i}
                  className="absolute -top-2 h-[26px] w-[6px] -translate-x-1/2 rounded-[3px]"
                  style={{ left: `${Math.min(99, Math.max(1, s.score!))}%`, background: 'var(--bc-plain)' }}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-between text-[13px] font-semibold">
              <span style={{ color: 'var(--bc-good)' }}>0 · {tx('looksReal')}</span>
              <span style={{ color: 'var(--bc-bad)' }}>100 · {tx('looksBotted')}</span>
            </div>
          </div>
        )}
        <dl className="mt-4">
          {keys.map((k) => {
            const [x, y] = [of(a, k), of(b, k)];
            const cell = (s: Signal, other: Signal) => (
              <dd className={cn('text-[16px] font-semibold tabular-nums', s.pts <= other.pts && 'text-white')} style={s.pts > other.pts ? { color: 'var(--bc-warn)' } : undefined}>
                {rate(s.v)}{k === 'q' ? '%' : ''}
              </dd>
            );
            return (
              <div key={k} className="grid grid-cols-[1fr_minmax(0,150px)_1fr] items-center gap-2 border-b py-3 text-center sm:grid-cols-[1fr_230px_1fr]" style={HAIRLINE}>
                {cell(x, y)}
                <dt className="order-none text-[13px] leading-snug opacity-80">{tx(SIGNAL_ROW[k])}</dt>
                {cell(y, x)}
              </div>
            );
          })}
        </dl>
        <p className={cn('mt-3', MUTED)}>{tx('compareNote')} {tx('proof')}</p>
      </PageSection>
      <AllStats checks={sides} tx={tx} />
    </>
  );
}
