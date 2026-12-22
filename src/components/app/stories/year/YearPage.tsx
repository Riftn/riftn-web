import { useEffect, useMemo, useState } from 'react';
import { Check, MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Repeat2 from '@/components/ui/cut-icons/repost';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { badgeImage } from '@/lib/staking-badges';
import { formatCount } from '@/lib/format-count';
import { MomentHeart } from '../moment-icons';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { inviteText, prepareYearSlide, qrModules, yearStatLabel } from './year-card';
import { hourName, spent, yearWords, yearLabels } from './year-words';
import { artLoop, artStill, CUT_ART, PAGE_ART, warmYearArt, type YearArt } from './year-art';
import { DIAL_HOURS, dialRays } from './year-shapes';
import type { YearSlide } from './year';

/** The year as twelve windows onto one picture: the biggest month lit, the rest dimmed. */
function Bars({ values, labels, peak, art }: { values: number[]; labels: string[]; peak: number; art: string }) {
  const max = Math.max(1, ...values);
  const n = values.length;
  return (
    <div data-year-bars role="presentation" style={{ '--n': n } as React.CSSProperties}>
      {values.map((v, i) => (
        <span key={i} data-peak={i === peak || undefined}>
          <i style={{
            height: `calc((100% - 24px) * ${Math.max(0.025, v / max)})`, animationDelay: `${120 + i * 40}ms`,
            backgroundImage: `url(${art})`, backgroundSize: `${n * 100}% auto`, backgroundPosition: `${(i / (n - 1)) * 100}% 100%`,
          }} />
          <small>{labels[i]}</small>
        </span>
      ))}
    </div>
  );
}

function Dial({ hours, peak, locale }: { hours: number[]; peak: number; locale: string }) {
  return (
    <svg data-year-dial viewBox="-200 -200 400 400" aria-hidden>
      {dialRays(hours, peak).map((ray, h) => <path key={h} d={ray.d} data-peak={ray.peak || undefined} style={{ animationDelay: `${200 + h * 24}ms` }} />)}
      {DIAL_HOURS.map(({ hour, x, y }) => <text key={hour} x={x} y={y} textAnchor="middle">{hourName(hour, locale)}</text>)}
    </svg>
  );
}

/** A full-page loop. The still is there from the first frame and stays for anyone who asks for less motion. */
function Art({ art }: { art: YearArt }) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return still
    ? <img data-year-art src={artStill(art)} alt="" aria-hidden draggable={false} />
    : <video data-year-art src={artLoop(art)} poster={artStill(art)} autoPlay muted loop playsInline disablePictureInPicture aria-hidden />;
}

function Face({ src, ...rest }: { src: string | null } & React.HTMLAttributes<HTMLElement>) {
  return src ? <img src={src} alt="" draggable={false} {...rest} /> : <i {...rest} />;
}

/** A number that runs up to where it lands, or a word drawn just as large. */
function Big({ value }: { value: number | string }) {
  const target = typeof value === 'number' ? value : 0;
  const [n, setN] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? target : 0));
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setN(target);
    let frame = 0;
    const from = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - from) / 700));
      setN(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  const text = typeof value === 'number' ? formatCount(n) : value;
  const whole = typeof value === 'number' ? formatCount(value) : value;
  return <strong data-year-big style={{ '--len': [...whole].length } as React.CSSProperties} aria-label={typeof value === 'number' ? formatCount(value) : undefined}>{text}</strong>;
}

/** Everyone after the first, smaller and in order. */
function Rows({ people, from = 1 }: { people: { name: string; avatar: string | null; value: React.ReactNode }[]; from?: number }) {
  return people.length ? (
    <div data-year-rows>
      {people.map((p, i) => <div key={i} style={{ animationDelay: `${160 + i * 60}ms` }}><em>{i + from}</em><Face src={p.avatar} /><b>{p.name}</b><span>{p.value}</span></div>)}
    </div>
  ) : null;
}

/** A few numbers side by side. Zeros are left out. */
function Totals({ items }: { items: [value: number | string, label: string][] }) {
  const shown = items.filter(([v]) => v !== 0);
  return shown.length ? <div data-year-totals>{shown.map(([v, label]) => <p key={label}><b>{typeof v === 'number' ? formatCount(v) : v}</b><small>{label}</small></p>)}</div> : null;
}

function Invite({ url }: { url: string }) {
  const path = useMemo(() => {
    const { n, dark } = qrModules(url);
    return { n, d: dark.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('') };
  }, [url]);
  return <svg data-year-qr viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} aria-hidden><path d={path.d} fill="#0b0b0c" /></svg>;
}

/** One page of someone's year inside the story viewer. */
export function YearPage({ slide, name, face, year, onReady }: {
  slide: YearSlide;
  name: string;
  face?: string | null;
  year: string;
  onReady: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const tierLabel = useBadgeTierLabel();
  useEffect(() => { onReady(); }, [slide, onReady]);
  useEffect(warmYearArt, []);
  // Drawn once they settle on a page: a share sheet only opens right inside a tap.
  useEffect(() => {
    const id = window.setTimeout(() => void prepareYearSlide(slide, { t, locale, year, name, tier: tierLabel, face: face ?? null }), 500);
    return () => window.clearTimeout(id);
  }, [slide, t, locale, year, name, tierLabel, face]);
  const months = Array.from({ length: 12 }, (_, m) => new Date(2026, m, 1).toLocaleDateString(locale, { month: 'narrow' }));
  const top = (values: number[]) => values.indexOf(Math.max(...values));
  const day = (at: string, options: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString(locale, options);
  const words = yearWords(slide, { t, locale, year, name, tier: tierLabel });
  const cut = (type: 'cover' | 'card' | 'likers') => ({ backgroundImage: `url(${artStill(CUT_ART[type]!)})` });
  /** The words of the page, with the big one unless the page draws that itself. */
  const heading = (withBig = true) => (
    <div data-year-words>
      {withBig && words.big !== undefined && <Big value={words.big} />}
      <b>{words.title}</b>
      {words.detail && <span>{words.detail}</span>}
    </div>
  );
  const label = yearLabels(t);
  const page = () => {
    switch (slide.type) {
      case 'cover': return (
        <>
          <strong data-year-digits aria-hidden style={cut('cover')}><span>{year.slice(0, 2)}</span><span>{year.slice(2)}</span></strong>
          {heading(false)}
        </>
      );
      case 'hours': return <>{heading()}<Bars values={slide.months} labels={months} peak={top(slide.months)} art={artStill('silk')} /></>;
      case 'clock': return (
        <>
          <div data-year-sun><Dial hours={slide.hours} peak={slide.peak} locale={locale} /><strong>{words.big}</strong></div>
          {heading(false)}
        </>
      );
      case 'streak': return (
        <>
          {heading()}
          <div data-year-days aria-hidden>{Array.from({ length: Math.min(slide.days, 60) }, (_, i) => <i key={i} style={{ animationDelay: `${i * 18}ms` }} />)}</div>
          <p data-year-pair><b>{formatCount(slide.active)}</b><small>{t('year.daysActive', { defaultValue: 'Days on Riftn' })}</small></p>
        </>
      );
      case 'people': {
        const [first, ...rest] = slide.people;
        return (
          <>
            {heading()}
            <Face src={first.avatar} data-year-lead />
            <div data-year-first><strong style={{ '--len': [...first.name].length } as React.CSSProperties}>{first.name}</strong><b>{spent(first.minutes, t)}</b></div>
            {rest.length > 0 && (
              <div data-year-tiles style={{ '--n': Math.max(rest.length, 3) } as React.CSSProperties}>
                {rest.map((p, i) => <div key={i} style={{ animationDelay: `${160 + i * 60}ms` }}><Face src={p.avatar} /><b>{p.name}</b><small>{spent(p.minutes, t)}</small></div>)}
              </div>
            )}
          </>
        );
      }
      case 'stayed': return (
        <>
          <div data-year-core><Face src={slide.avatar} /></div>
          {heading()}
          {slide.title && <p data-year-note>{slide.title}</p>}
        </>
      );
      case 'hosted': return <>{heading()}<Totals items={[[slide.lives, label.lives], [spent(slide.minutes, t), label.onAir], [spent(slide.longest, t), label.longest]]} /></>;
      case 'reach': return <>{heading()}<Totals items={[[slide.views ? slide.likes : 0, label.likes], [slide.comments, label.comments], [slide.followers, label.followers]]} /></>;
      case 'fan': return (
        <>
          <Face src={slide.avatar} data-year-hero />
          {heading()}
          <Totals items={[[slide.likes, label.likes], [slide.comments, label.comments], [slide.lives, label.lives], [slide.tips, label.tips]]} />
        </>
      );
      case 'likers': {
        const most = Math.max(1, ...slide.people.map(p => p.likes));
        return (
          <>
            {heading()}
            <div data-year-race>
              {slide.people.map((p, i) => (
                <div key={i}>
                  <i style={{ width: `calc(64px + (100% - 64px) * ${(p.likes / most).toFixed(3)})`, animationDelay: `${i * 90}ms`, ...cut('likers') }}><Face src={p.avatar} /></i>
                  <p><b>{p.name}</b><span><MomentHeart className="size-[14px]" filled />{formatCount(p.likes)}</span></p>
                </div>
              ))}
            </div>
          </>
        );
      }
      case 'friends': {
        const [first, ...rest] = slide.people;
        return (
          <>
            {heading()}
            <div data-year-duo><Face src={face ?? null} /><Face src={first.avatar} /></div>
            <div data-year-first><strong style={{ '--len': [...first.name].length } as React.CSSProperties}>{first.name}</strong><b><MessageCircle className="size-[18px]" />{formatCount(first.messages)}</b></div>
            <Rows from={2} people={rest.map(p => ({ ...p, value: <><MessageCircle className="size-[16px]" />{formatCount(p.messages)}</> }))} />
          </>
        );
      }
      case 'post': return (
        <>
          {slide.picture && <img data-year-whole src={slide.picture} alt="" draggable={false} />}
          {heading()}
          <div data-year-counts>
            <span><MomentHeart className="size-[20px]" filled />{formatCount(slide.likes)}</span>
            <span><MessageCircle className="size-[20px]" />{formatCount(slide.comments)}</span>
            <span><Repeat2 className="size-[20px]" />{formatCount(slide.reposts)}</span>
          </div>
        </>
      );
      case 'builds': return (
        <>
          {heading()}
          <div data-year-rows data-plain>
            {slide.ideas.map((idea, i) => <div key={i} style={{ animationDelay: `${160 + i * 60}ms` }}>{idea.live && <Check className="size-[18px]" aria-hidden />}<b>{idea.title}</b><span>{day(idea.at, { month: 'short' })}</span></div>)}
          </div>
        </>
      );
      case 'badge': return (
        <>
          <img data-year-badge src={badgeImage(slide.steps[slide.steps.length - 1].tier) ?? undefined} alt="" draggable={false} />
          {heading()}
          {slide.steps.length > 1 && (
            <div data-year-steps>
              {slide.steps.map(s => <span key={s.tier}><img src={badgeImage(s.tier) ?? undefined} alt="" draggable={false} /><b>{tierLabel(s.tier)}</b>
                <small>{s.at ? day(s.at, { month: 'short', timeZone: 'UTC' }) : t('year.now', { defaultValue: 'Now' })}</small></span>)}
            </div>
          )}
        </>
      );
      case 'games': return (
        <>
          {heading()}
          <div data-year-games>
            {slide.games.map(g => <div key={g.name}><img src={g.cover} alt="" draggable={false} /><p><b>{g.name}</b>
              <span>{t('year.best', { score: g.best, defaultValue: 'Best {{score}}' })}</span></p></div>)}
          </div>
        </>
      );
      case 'tips': return (
        <>
          {heading()}
          <Totals items={[[slide.sent, t('year.tokensSent', { defaultValue: 'Tokens sent' })], [slide.earned, t('year.tokensEarned', { defaultValue: 'Tokens earned' })]]} />
          {slide.sent > 0 && <Bars values={slide.months} labels={months} peak={top(slide.months)} art={artStill('silk')} />}
        </>
      );
      case 'kind': return heading();
      case 'card':
        return (
          <div data-year-card>
            <div data-year-card-art>
              <img src={wordmark} alt="Riftn" draggable={false} />
              <strong aria-label={year} style={cut('card')}>{year}</strong>
            </div>
            <div data-year-card-who>
              <Face src={face ?? null} />
              <b>{name}</b>{slide.tier && <img data-tier src={badgeImage(slide.tier) ?? undefined} alt={tierLabel(slide.tier)} draggable={false} />}
            </div>
            {slide.stats.length > 0 && (
              <div data-year-totals>
                {slide.stats.map(s => <p key={s.kind}><b>{formatCount(s.value)}</b><small>{yearStatLabel(s.kind, t)}</small></p>)}
              </div>
            )}
            <div data-year-invite><Invite url={slide.invite} />
              <span><b>{t('year.join', { defaultValue: 'Join me on Riftn' })}</b><small>{inviteText(slide.invite)}</small></span></div>
          </div>
        );
    }
  };

  const art = PAGE_ART[slide.type];
  const soft = slide.type === 'fan' ? slide.avatar : null;
  return (
    <div data-sv-activity data-activity-kind="year" data-year-page={slide.type}>
      {art && <Art key={art} art={art} />}
      {soft && <img key={soft} data-sv-activity-blur src={soft} alt="" aria-hidden draggable={false} />}
      <div key={slide.type} data-sv-activity-body>{page()}</div>
    </div>
  );
}
