import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NameBadgeStill } from '@/components/app/NameBadgeStill';
import Repeat2 from '@/components/ui/cut-icons/repost';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { badgeImage } from '@/lib/staking-badges';
import { formatCount } from '@/lib/format-count';
import { MomentHeart } from '../moment-icons';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { inviteText, prepareYearSlide, qrModules, yearStatLabel } from './year-card';
import { badgeSpot, hourName, spent, yearWishes, yearWords, yearLabels } from './year-words';
import { YearScene } from './YearScene';
import type { YearSlide } from './year';

/** Twelve months side by side, the biggest one lit. */
function Bars({ values, labels, peak }: { values: number[]; labels: string[]; peak: number }) {
  const max = Math.max(1, ...values);
  return (
    <div data-year-bars role="presentation" style={{ '--n': values.length } as React.CSSProperties}>
      {values.map((v, i) => (
        <span key={i} data-peak={i === peak || undefined}>
          <i data-mark="bar" data-peak={i === peak || undefined} style={{ height: `calc((100% - 24px) * ${Math.max(0.025, v / max)})` }} />
          <small>{labels[i]}</small>
        </span>
      ))}
    </div>
  );
}

/** Hours named on the clock, midnight at the top. */
const CLOCK = [[0, 12], [12, 88]];

function Face({ src, ...rest }: { src: string | null } & React.HTMLAttributes<HTMLElement>) {
  return src ? <img src={src} alt="" draggable={false} {...rest} /> : <i {...rest} />;
}

/** A name with its badge. A long one is cut short before the badge is. */
function Named({ name, badge }: { name: string; badge?: string | null }) {
  return badge ? <span data-year-named><span>{name}</span><NameBadgeStill src={badge} /></span> : <>{name}</>;
}

/** How much wider a badge makes a big name, in characters. */
const wide = (name: string, badge?: string | null) => ({ '--len': [...name].length + (badge ? 1.9 : 0) }) as React.CSSProperties;

/** Runs from 0 to 1 once, after `wait`. */
function useRun(length: number, wait = 0) {
  const [p, setP] = useState(0);
  useEffect(() => {
    let frame = 0;
    const from = performance.now() + wait;
    const step = (now: number) => {
      const at = Math.min(1, Math.max(0, (now - from) / length));
      setP(at);
      if (at < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [length, wait]);
  return p;
}

// A line never breaks beside one of these. At a "/", "?" or "%" it may, and the words took a line more for a moment.
const NOISE = '#@&*=<>';
/** Words that are worked out letter by letter. Every letter keeps its place, so lines never move. */
function Decode({ text, wait = 0 }: { text: string; wait?: number }) {
  const p = useRun(Math.min(1100, 280 + text.length * 16), wait);
  // Scripts whose letters join, or are wider than our noise, simply appear.
  if (p >= 1 || !/^[\u0020-\u024f\u2000-\u206f]*$/.test(text)) return <>{text}</>;
  const done = Math.floor(p * (text.length + 6)) - 6;
  return (
    <>
      <span className="sr-only">{text}</span>
      {/* A place of its own for every letter: a run of noise that wanders along the line counts as the page moving. */}
      <span aria-hidden>
        {[...text].map((c, i) => (i < done ? <i key={i}>{c}</i>
          : i >= done + 6 ? <i key={i} data-year-later>{c}</i>
            : <i key={i} data-year-noise>{/[\p{L}\p{N}]/u.test(c) ? NOISE[((i - Math.max(0, done)) * 5 + Math.floor(p * 40)) % NOISE.length] : c}</i>))}
      </span>
    </>
  );
}

/** A line, with a badge beside the person it names. */
function Said({ text, wait, name, badge }: { text: string; wait: number; name: string; badge?: string | null }) {
  const spot = badge ? badgeSpot(text, name) : null;
  if (!spot) return <Decode text={text} wait={wait} />;
  // A picture lets the line break on both sides of it: the end of the name, the badge and the comma stay in one piece.
  const [, before, end] = /^(.*\s|)(\S{1,14})$/su.exec(spot[0]) ?? ['', spot[0], ''];
  const [, comma, after] = /^([^\s\p{L}\p{N}]*)(.*)$/su.exec(spot[1])!;
  return (
    <>
      {before && <Decode text={before} wait={wait} />}
      <span data-year-end><Decode text={end} wait={wait} /><span data-year-tick><NameBadgeStill src={badge} /></span>{comma}</span>
      {after && <Decode text={after} wait={wait} />}
    </>
  );
}

/** A small number running up to where it lands. */
function Count({ value, wait = 0 }: { value: number; wait?: number }) {
  const p = useRun(900, wait);
  return <>{formatCount(Math.round(value * (1 - (1 - p) ** 3)))}</>;
}

/** A number, or a word drawn just as large. The scene rolls it into place. */
function Big({ value }: { value: number | string }) {
  const counted = typeof value === 'number';
  // Two long words stand on two lines, so both can be big.
  const lines = counted ? [formatCount(value)] : value.length > 7 && value.split(' ').length === 2 ? value.split(' ') : [value];
  const len = Math.max(...lines.map(l => [...l].length));
  return (
    <strong data-year-big data-worded={!counted || undefined} style={{ '--len': counted ? len : len * 1.1 } as React.CSSProperties}>
      {lines.map(l => <span key={l} data-mark="word">{l}</span>)}
    </strong>
  );
}

/** Everyone after the first, smaller and in order. */
function Rows({ people, from = 1 }: { people: { name: string; avatar: string | null; badge?: string | null; value: React.ReactNode }[]; from?: number }) {
  return people.length ? (
    <div data-year-rows>
      {people.map((p, i) => <div key={i} style={{ animationDelay: `${160 + i * 60}ms` }}><em>{i + from}</em><Face src={p.avatar} /><b><Named {...p} /></b><span>{p.value}</span></div>)}
    </div>
  ) : null;
}

/** A few numbers side by side. Zeros are left out. */
function Totals({ items }: { items: [value: number | string, label: string][] }) {
  const shown = items.filter(([v]) => v !== 0);
  return shown.length ? <div data-year-totals>{shown.map(([v, label], i) => <p key={label}><b>{typeof v === 'number' ? <Count value={v} wait={300 + i * 120} /> : v}</b><small>{label}</small></p>)}</div> : null;
}

function Invite({ url }: { url: string }) {
  const path = useMemo(() => {
    const { n, dark } = qrModules(url);
    return { n, d: dark.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('') };
  }, [url]);
  return <svg data-year-qr viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} aria-hidden><path d={path.d} fill="#0b0b0c" /></svg>;
}

/** One page of someone's year inside the story viewer. */
export function YearPage({ slide, name, badge, face, year, onReady }: {
  slide: YearSlide;
  name: string;
  badge?: string | null;
  face?: string | null;
  year: string;
  onReady: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const tierLabel = useBadgeTierLabel();
  useEffect(() => { onReady(); }, [slide, onReady]);
  // Drawn once they settle on a page and it has turned: a share sheet only opens right inside a tap.
  useEffect(() => {
    const id = window.setTimeout(() => void prepareYearSlide(slide, { t, locale, year, name, badge, tier: tierLabel, face: face ?? null }), 1500);
    return () => window.clearTimeout(id);
  }, [slide, t, locale, year, name, badge, tierLabel, face]);
  const months = Array.from({ length: 12 }, (_, m) => new Date(2026, m, 1).toLocaleDateString(locale, { month: 'narrow' }));
  const top = (values: number[]) => values.indexOf(Math.max(...values));
  const day = (at: string, options: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString(locale, options);
  const words = yearWords(slide, { t, locale, year, name, tier: tierLabel });
  const say = (
    <div data-year-words>
      <b><Said key={words.title} text={words.title} wait={250} {...(slide.type === 'stayed' ? { name: slide.host, badge: slide.badge } : { name, badge })} /></b>
      {words.detail && <span><Decode key={words.detail} text={words.detail} wait={550} /></span>}
    </div>
  );
  const big = words.big !== undefined && <Big value={words.big} />;
  const label = yearLabels(t);
  /** What is said, then what is shown. A phone stacks them; a wide window puts them side by side. */
  const page = (): [said: React.ReactNode, shown?: React.ReactNode] => {
    switch (slide.type) {
      case 'cover': return [<><strong data-year-digits aria-hidden><span data-mark="word">{year.slice(0, 2)}</span><span data-mark="word">{year.slice(2)}</span></strong>{say}</>];
      case 'hours': return [<>{big}{say}</>, <Bars values={slide.months} labels={months} peak={top(slide.months)} />];
      case 'clock': return [
        <>
          <div data-year-sun data-year-held>
            <i data-mark="dial" data-hours={slide.hours.join()} data-peak={slide.peak} />
            {CLOCK.map(([hour, y]) => <small key={hour} style={{ top: `${y}%` }}>{hourName(hour, locale)}</small>)}
            {big}
          </div>
          {say}
        </>,
      ];
      case 'streak': return [
        <>
          {big}
          <div data-year-days aria-hidden>{Array.from({ length: Math.min(slide.days, 45) }, (_, i) => <i key={i} data-mark="bar" data-peak style={{ animationDelay: `${i * 18}ms` }} />)}</div>
          {say}
          <p data-year-pair><b>{formatCount(slide.active)}</b><small>{t('year.daysActive', { defaultValue: 'Days on Riftn' })}</small></p>
        </>,
      ];
      case 'people': {
        const [first, ...rest] = slide.people;
        return [
          <>
            {say}
            <div data-year-first><strong style={wide(first.name, first.badge)}><Named {...first} /></strong><b>{spent(first.minutes, t)}</b></div>
            {rest.length > 0 && (
              <div data-year-tiles style={{ '--n': Math.max(rest.length, 3) } as React.CSSProperties}>
                {rest.map((p, i) => <div key={i} style={{ animationDelay: `${160 + i * 60}ms` }}><Face src={p.avatar} /><b><Named {...p} /></b><small>{spent(p.minutes, t)}</small></div>)}
              </div>
            )}
          </>,
          <Face src={first.avatar} data-year-lead data-year-held data-mark="picture" data-tilt="0" />,
        ];
      }
      case 'stayed': return [<><div data-year-core data-year-held><Face src={slide.avatar} /></div>{big}{say}{slide.title && <p data-year-note>{slide.title}</p>}</>];
      case 'hosted': return [<>{big}{say}<Totals items={[[slide.lives, label.lives], [spent(slide.minutes, t), label.onAir], [spent(slide.longest, t), label.longest]]} /></>];
      case 'reach': return [<>{big}{say}<Totals items={[[slide.views ? slide.likes : 0, label.likes], [slide.comments, label.comments], [slide.followers, label.followers]]} /></>];
      case 'fan': return [
        <>
          <strong data-year-name style={wide(slide.name, slide.badge)}><Named {...slide} /></strong>
          {say}
          <Totals items={[[slide.likes, label.likes], [slide.comments, label.comments], [slide.lives, label.lives], [slide.tips, label.tips]]} />
        </>,
        <Face src={slide.avatar} data-year-hero data-mark="picture" />,
      ];
      case 'likers': {
        const most = Math.max(1, ...slide.people.map(p => p.likes));
        return [say, (
          <div data-year-race>
            {slide.people.map((p, i) => (
              <div key={i}>
                <i data-mark="bar" data-lying data-peak={i === 0 || undefined} style={{ width: `calc(64px + (100% - 64px) * ${(p.likes / most).toFixed(3)})`, animationDelay: `${i * 90}ms` }}><Face src={p.avatar} /></i>
                <p><b><Named {...p} /></b><span><MomentHeart className="size-[14px]" filled /><Count value={p.likes} wait={200 + i * 90} /></span></p>
              </div>
            ))}
          </div>
        )];
      }
      case 'friends': {
        const [first, ...rest] = slide.people;
        return [
          <>
            {say}
            <div data-year-first><strong style={wide(first.name, first.badge)}><Named {...first} /></strong><b><MessageCircle className="size-[18px]" />{formatCount(first.messages)}</b></div>
            <Rows from={2} people={rest.map(p => ({ ...p, value: <><MessageCircle className="size-[16px]" />{formatCount(p.messages)}</> }))} />
          </>,
          <div data-year-duo data-year-held><Face src={face ?? null} data-mark="picture" data-tilt="0.05" /><Face src={first.avatar} data-mark="picture" data-tilt="0.04" /></div>,
        ];
      }
      case 'post': return [
        <>
          {big}
          {say}
          <div data-year-counts>
            <span><MomentHeart className="size-[20px]" filled />{formatCount(slide.likes)}</span>
            <span><MessageCircle className="size-[20px]" />{formatCount(slide.comments)}</span>
            <span><Repeat2 className="size-[20px]" />{formatCount(slide.reposts)}</span>
          </div>
        </>,
        slide.picture && <img data-year-whole src={slide.picture} alt="" draggable={false} />,
      ];
      case 'builds': return [<>{big}{say}</>, (
        <div data-year-rows data-plain>
          {slide.ideas.map((idea, i) => <div key={i} style={{ animationDelay: `${160 + i * 60}ms` }}>{idea.live && <Check className="size-[18px]" aria-hidden />}<b>{idea.title}</b><span>{day(idea.at, { month: 'short' })}</span></div>)}
        </div>
      )];
      case 'badge': return [
        <>
          <img data-year-badge data-year-held src={badgeImage(slide.steps[slide.steps.length - 1].tier) ?? undefined} alt="" draggable={false} />
          {big}
          {say}
          {slide.steps.length > 1 && (
            <div data-year-steps>
              {slide.steps.map(s => <span key={s.tier}><img src={badgeImage(s.tier) ?? undefined} alt="" draggable={false} /><b>{tierLabel(s.tier)}</b>
                <small>{s.at ? day(s.at, { month: 'short', timeZone: 'UTC' }) : t('year.now', { defaultValue: 'Now' })}</small></span>)}
            </div>
          )}
        </>,
      ];
      case 'games': return [<>{big}{say}</>, (
        <div data-year-games>
          {slide.games.map(g => <div key={g.name}><img src={g.cover} alt="" draggable={false} /><p><b>{g.name}</b>
            <span>{t('year.best', { score: g.best, defaultValue: 'Best {{score}}' })}</span></p></div>)}
        </div>
      )];
      case 'tips': return [
        <>
          {big}
          {say}
          <Totals items={[[slide.sent, t('year.tokensSent', { defaultValue: 'Tokens sent' })], [slide.earned, t('year.tokensEarned', { defaultValue: 'Tokens earned' })]]} />
        </>,
        slide.sent > 0 && <Bars values={slide.months} labels={months} peak={top(slide.months)} />,
      ];
      case 'kind': return [<><div data-year-ring data-year-held aria-hidden />{big}{say}</>];
      case 'wishes': {
        const wishes = yearWishes(t);
        const longest = (lines: string[]) => Math.max(...lines.map(l => [...l].length));
        return [
          <>
            <strong data-year-wishes style={{ '--len': longest(wishes.flat()), '--line': longest(wishes.map(w => w.join(' '))) } as React.CSSProperties}>
              {wishes.map((lines, i) => (
                <span key={i} aria-label={lines.join(' ')}>{lines.map((l, j) => <span key={l}>{l.split(' ').map(w => <span key={w} data-mark="word" data-wait={(i * 1.5 + j * 0.35).toFixed(2)}>{w}</span>)}</span>)}</span>
              ))}
            </strong>
            {say}
          </>,
        ];
      }
      case 'card': return [
        <strong data-year-digits data-year-held aria-label={year}><span data-mark="word">{year}</span></strong>,
        <>
          <div data-year-card-who>
            <Face src={face ?? null} />
            <b><Named name={name} badge={badge ?? (slide.tier && badgeImage(slide.tier))} /></b>
            <img data-wordmark src={wordmark} alt="Riftn" draggable={false} />
          </div>
          {slide.stats.length > 0 && (
            <div data-year-totals>
              {slide.stats.map(s => <p key={s.kind}><b>{formatCount(s.value)}</b><small>{yearStatLabel(s.kind, t)}</small></p>)}
            </div>
          )}
          <div data-year-invite><Invite url={slide.invite} />
            <span><b>{t('year.join', { defaultValue: 'Join me on Riftn' })}</b><small>{inviteText(slide.invite)}</small></span></div>
        </>,
      ];
    }
  };

  const [said, shown] = page();
  // In a wide window the button stands with the words it belongs to, not in a far corner.
  const seat = useRef<HTMLDivElement>(null);
  // The viewer's own bars and buttons dress for the year. Said with an attribute:
  // the same thing asked with `:has()` made every post in the feed behind restyle.
  useLayoutEffect(() => {
    const page = seat.current?.closest<HTMLElement>('[data-sv-page]');
    const around = [page, page?.closest<HTMLElement>('[data-story-viewer]')];
    around.forEach(el => el?.setAttribute('data-year-on', slide.type));
    return () => around.forEach(el => el?.removeAttribute('data-year-on'));
  }, [slide.type]);
  useLayoutEffect(() => {
    const el = seat.current;
    const frame = el?.closest<HTMLElement>('[data-sv-page]');
    const body = el?.closest<HTMLElement>('[data-sv-activity-body]');
    if (!el || !frame || !body) return;
    const place = () => {
      const [a, b] = [el.getBoundingClientRect(), frame.getBoundingClientRect()];
      frame.style.setProperty('--seat-x', `${a.left - b.left}px`);
      frame.style.setProperty('--seat-y', `${a.top - b.top}px`);
      frame.style.setProperty('--seat-w', `${a.width}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    [frame, body, ...body.children].forEach(c => watch.observe(c));
    return () => watch.disconnect();
  }, [slide]);
  const below = slide.type === 'card' || slide.type === 'likers';
  const button = <div ref={seat} data-year-seat />;
  return (
    <div data-sv-activity data-activity-kind="year" data-year-page={slide.type}>
      <YearScene type={slide.type} />
      <div key={slide.type} data-sv-activity-body data-shown={shown ? 'true' : undefined}>
        <div data-year-said>{said}{!below && button}</div>
        {shown && <div data-year-shown>{shown}{below && button}</div>}
      </div>
    </div>
  );
}
