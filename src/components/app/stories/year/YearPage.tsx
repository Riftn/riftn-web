import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Repeat2 from '@/components/ui/cut-icons/repost';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { badgeImage } from '@/lib/staking-badges';
import { formatCount } from '@/lib/format-count';
import { MomentHeart } from '../moment-icons';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import type { ThemeIconKey } from '@/components/app/war/WarHudIcon';
import { inviteText, prepareYearSlide, qrModules, yearStatLabel } from './year-card';
import { hourName, spent, yearWords } from './year-words';
import type { YearKind, YearSlide } from './year';

const KIND_ICONS: Record<YearKind, ThemeIconKey> = {
  owl: 'pinned', builder: 'features', host: 'live', creator: 'images', regular: 'stages', supporter: 'trophy', explorer: 'search',
};

/** The bars from My week: grey, with the one that matters in the theme's colour. */
function Bars({ values, labels, peak }: { values: number[]; labels: string[]; peak: number }) {
  const max = Math.max(1, ...values);
  return (
    <div data-year-bars role="presentation" style={{ '--n': values.length } as React.CSSProperties}>
      {values.map((v, i) => (
        <span key={i} data-peak={i === peak || undefined}>
          <i style={{ height: `calc((100% - 24px) * ${Math.max(0.02, v / max)})`, animationDelay: `${i * 18}ms` }} />
          <small>{labels[i]}</small>
        </span>
      ))}
    </div>
  );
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
  const size = typeof value === 'number' || value.length <= 5 ? 'xl' : value.length <= 14 ? 'l' : 'm';
  return <strong data-year-big={size} aria-label={typeof value === 'number' ? formatCount(value) : undefined}>{text}</strong>;
}

function Rows({ people }: { people: { name: string; avatar: string | null; value: React.ReactNode }[] }) {
  return (
    <div data-year-rows data-ranked>
      {people.map((p, i) => (
        <div key={i}><em>{i + 1}</em>{p.avatar ? <img src={p.avatar} alt="" draggable={false} /> : <i />}<b>{p.name}</b><span>{p.value}</span></div>
      ))}
    </div>
  );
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
  // Drawn once they settle on a page: a share sheet only opens right inside a tap.
  useEffect(() => {
    const id = window.setTimeout(() => void prepareYearSlide(slide, { t, locale, year, name, tier: tierLabel, face: face ?? null }), 500);
    return () => window.clearTimeout(id);
  }, [slide, t, locale, year, name, tierLabel, face]);
  const months = Array.from({ length: 12 }, (_, m) => new Date(2026, m, 1).toLocaleDateString(locale, { month: 'narrow' }));
  const top = (values: number[]) => values.indexOf(Math.max(...values));
  const day = (at: string, options: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString(locale, options);
  const words = yearWords(slide, { t, locale, year, name, tier: tierLabel });
  const heading = (
    <div data-year-words>
      {words.big !== undefined && <Big value={words.big} />}
      <b>{words.title}</b>
      {words.detail && <span>{words.detail}</span>}
    </div>
  );
  const label = {
    likes: t('year.likes', { defaultValue: 'Likes' }), comments: t('year.comments', { defaultValue: 'Comments' }),
    tips: t('year.tips', { defaultValue: 'Tips' }), lives: t('year.lives', { defaultValue: 'Lives' }),
    followers: t('year.newFollowers', { defaultValue: 'New followers' }), onAir: t('year.onAir', { defaultValue: 'On air' }), longest: t('year.longest', { defaultValue: 'Longest' }),
  };
  const page = () => {
    switch (slide.type) {
      case 'cover': {
        // A full wall of twelve, else four, else one, else just their face.
        const wall = slide.pictures.length >= 12 ? 12 : slide.pictures.length >= 4 ? 4 : slide.pictures.length ? 1 : 0;
        return (
          <>
            {wall > 0 && <div data-year-grid={wall}>{slide.pictures.slice(0, wall).map(src => <img key={src} src={src} alt="" draggable={false} />)}</div>}
            {!wall && face && <img data-year-portrait src={face} alt="" draggable={false} />}
            {heading}
          </>
        );
      }
      case 'hours': return <>{heading}<Bars values={slide.months} labels={months} peak={top(slide.months)} /></>;
      case 'clock': return <>{heading}<Bars values={slide.hours} labels={slide.hours.map((_, h) => (h % 6 === 0 ? hourName(h, locale) : ''))} peak={slide.peak} /></>;
      case 'streak': return <>{heading}<Totals items={[[slide.active, t('year.daysActive', { defaultValue: 'Days on Riftn' })]]} /></>;
      case 'people': return <>{heading}<Rows people={slide.people.map(p => ({ ...p, value: spent(p.minutes, t) }))} /></>;
      case 'likers': return <>{heading}<Rows people={slide.people.map(p => ({ ...p, value: <><MomentHeart className="size-[16px]" filled />{formatCount(p.likes)}</> }))} /></>;
      case 'friends': return <>{heading}<Rows people={slide.people.map(p => ({ ...p, value: <><MessageCircle className="size-[16px]" />{formatCount(p.messages)}</> }))} /></>;
      case 'stayed': return <>{heading}{slide.title && <p data-year-note>{slide.title}</p>}</>;
      case 'hosted': return <>{heading}<Totals items={[[slide.lives, label.lives], [spent(slide.minutes, t), label.onAir], [spent(slide.longest, t), label.longest]]} /></>;
      case 'reach': return <>{heading}<Totals items={[[slide.likes, label.likes], [slide.comments, label.comments], [slide.followers, label.followers]]} /></>;
      case 'fan': return (
        <>
          {slide.avatar && <img data-year-portrait src={slide.avatar} alt="" draggable={false} />}
          {heading}
          <Totals items={[[slide.likes, label.likes], [slide.comments, label.comments], [slide.lives, label.lives], [slide.tips, label.tips]]} />
        </>
      );
      case 'post': return (
        <>
          {slide.picture && <img data-year-whole src={slide.picture} alt="" draggable={false} />}
          {heading}
          <div data-year-counts>
            <span><MomentHeart className="size-[18px]" filled />{formatCount(slide.likes)}</span>
            <span><MessageCircle className="size-[18px]" />{formatCount(slide.comments)}</span>
            <span><Repeat2 className="size-[18px]" />{formatCount(slide.reposts)}</span>
            <span><Eye className="size-[18px]" />{formatCount(slide.views)}</span>
          </div>
        </>
      );
      case 'builds': return (
        <>
          <ThemedIcon icon="features" data-year-icon />
          {heading}
          <div data-year-rows>
            {slide.ideas.map((idea, i) => <div key={i}>{idea.live && <Check className="size-[18px]" aria-hidden />}<b>{idea.title}</b><span>{day(idea.at, { month: 'short' })}</span></div>)}
          </div>
        </>
      );
      case 'badge': return (
        <>
          <img data-year-badge src={badgeImage(slide.steps[slide.steps.length - 1].tier) ?? undefined} alt="" draggable={false} />
          {heading}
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
          {heading}
          <div data-year-rows data-covers>
            {slide.games.map(g => <div key={g.name}><img src={g.cover} alt="" draggable={false} /><b>{g.name}</b>
              <span>{t('year.best', { score: g.best, defaultValue: 'Best {{score}}' })}</span></div>)}
          </div>
        </>
      );
      case 'tips': return (
        <>
          {heading}
          <Totals items={[[slide.sent, t('year.tokensSent', { defaultValue: 'Tokens sent' })], [slide.earned, t('year.tokensEarned', { defaultValue: 'Tokens earned' })]]} />
          {slide.sent > 0 && <Bars values={slide.months} labels={months} peak={top(slide.months)} />}
        </>
      );
      case 'kind': return <><ThemedIcon icon={KIND_ICONS[slide.kind]} data-year-icon />{heading}</>;
      case 'card':
        return (
          <div data-year-card>
            <div data-year-card-art>
              {slide.picture ? <img src={slide.picture} alt="" draggable={false} /> : <i />}
              <img src={wordmark} alt="Riftn" draggable={false} /><span>{year}</span>
            </div>
            <div data-year-card-who>
              {face ? <img src={face} alt="" draggable={false} /> : <i />}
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

  const back = slide.type === 'post' ? slide.picture : slide.back;
  return (
    <div data-sv-activity data-activity-kind="year" data-year-page={slide.type}>
      {back && <img key={back} {...(slide.type === 'post' ? { 'data-sv-activity-blur': '' } : { 'data-year-back': '' })} src={back} alt="" aria-hidden draggable={false} />}
      <div key={slide.type} data-sv-activity-body>{page()}</div>
    </div>
  );
}
