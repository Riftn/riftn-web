import { useEffect, useMemo } from 'react';
import { Check, Clock, Eye, MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Repeat2 from '@/components/ui/cut-icons/repost';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { badgeImage } from '@/lib/staking-badges';
import { formatCount } from '@/lib/format-count';
import { MomentHeart } from '../moment-icons';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { inviteText, qrModules, yearStatLabel } from './year-card';
import type { YearSlide } from './year';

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

function Words({ title, detail }: { title: string; detail?: string }) {
  return <div data-sv-activity-text><b>{title}</b>{detail && <span>{detail}</span>}</div>;
}

const hourName = (h: number, locale: string) => new Date(2026, 0, 1, h).toLocaleTimeString(locale, { hour: 'numeric' });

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
  const months = Array.from({ length: 12 }, (_, m) => new Date(2026, m, 1).toLocaleDateString(locale, { month: 'narrow' }));
  const monthName = (m: number) => new Date(2026, m, 1).toLocaleDateString(locale, { month: 'long' });
  const top = (values: number[]) => values.indexOf(Math.max(...values));

  const picture = slide.type === 'night' || slide.type === 'post' ? slide.picture : null;
  const day = (at: string, options: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString(locale, options);
  const spent = (minutes: number) => minutes >= 60
    ? t('year.hoursShort', { hours: formatCount(Math.round(minutes / 60)), defaultValue: '{{hours}}h' })
    : t('year.minutesShort', { minutes, defaultValue: '{{minutes}}m' });
  const page = () => {
    switch (slide.type) {
      case 'cover': {
        // A full wall of twelve, else four, else one, else just their face.
        const wall = slide.pictures.length >= 12 ? 12 : slide.pictures.length >= 4 ? 4 : slide.pictures.length ? 1 : 0;
        const words = (
          <Words title={t('year.coverTitle', { name, year, defaultValue: '{{name}}, this was your {{year}}' })}
            detail={t('year.coverDetail', { defaultValue: 'What you watched, made and played on Riftn' })} />
        );
        if (!wall) return <><div data-sv-activity-face>{face ? <img src={face} alt="" draggable={false} /> : <span />}</div>{words}</>;
        return (
          <>
            <div data-year-grid={wall}>{slide.pictures.slice(0, wall).map(src => <img key={src} src={src} alt="" draggable={false} />)}</div>
            <div data-year-foot>{words}</div>
          </>
        );
      }
      case 'hours':
        return (
          <>
            <Words title={t('year.hoursTitle', { count: slide.total, hours: formatCount(slide.total), defaultValue_one: 'You watched for {{hours}} hour', defaultValue_other: 'You watched for {{hours}} hours' })}
              detail={t('year.hoursDetail', { month: monthName(top(slide.months)), defaultValue: '{{month}} was your biggest month' })} />
            <Bars values={slide.months} labels={months} peak={top(slide.months)} />
          </>
        );
      case 'clock':
        return (
          <>
            <Words title={t('year.clockTitle', { hour: hourName(slide.peak, locale), defaultValue: 'You show up at {{hour}}' })}
              detail={t('year.clockDetail', { share: slide.share, defaultValue: '{{share}}% of your watching was after 8 PM' })} />
            <Bars values={slide.hours} labels={slide.hours.map((_, h) => (h % 6 === 0 ? hourName(h, locale) : ''))} peak={slide.peak} />
          </>
        );
      case 'people':
        return (
          <>
            <Words title={t('year.peopleTitle', { defaultValue: 'The people you watched most' })} />
            <div data-year-rows>
              {slide.people.map((p, i) => (
                <div key={i}><em>{i + 1}</em>{p.avatar ? <img src={p.avatar} alt="" draggable={false} /> : <i />}<b>{p.name}</b><span>{spent(p.minutes)}</span></div>
              ))}
            </div>
          </>
        );
      case 'night':
        return (
          <>
            {slide.picture && <img data-sv-activity-cover src={slide.picture} alt="" draggable={false} />}
            <Words title={t('year.nightTitle', { defaultValue: 'Your longest live' })}
              detail={[slide.title, slide.host, day(slide.at, { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')} />
            <div data-year-counts><span><Clock className="size-[18px]" />{slide.minutes >= 60
              ? t('year.hoursMinutes', { h: Math.floor(slide.minutes / 60), m: slide.minutes % 60, defaultValue: '{{h}}h {{m}}m' }) : spent(slide.minutes)}</span></div>
          </>
        );
      case 'post':
        return (
          <>
            {slide.picture && <img data-sv-activity-cover src={slide.picture} alt="" draggable={false} />}
            <Words title={t('year.postTitle', { defaultValue: 'Your biggest post' })} detail={slide.text} />
            <div data-year-counts>
              <span><MomentHeart className="size-[18px]" filled />{formatCount(slide.likes)}</span>
              <span><MessageCircle className="size-[18px]" />{formatCount(slide.comments)}</span>
              <span><Repeat2 className="size-[18px]" />{formatCount(slide.reposts)}</span>
              <span><Eye className="size-[18px]" />{formatCount(slide.views)}</span>
            </div>
          </>
        );
      case 'builds': {
        const posted = t('year.buildsPosted', { count: slide.posted, posted: formatCount(slide.posted), defaultValue_one: 'You posted {{posted}} idea', defaultValue_other: 'You posted {{posted}} ideas' });
        return (
          <>
            <ThemedIcon icon="features" data-year-icon />
            {slide.live
              ? <Words title={t('year.buildsTitle', { count: slide.live, live: formatCount(slide.live), defaultValue_one: '{{live}} of your ideas went live', defaultValue_other: '{{live}} of your ideas went live' })} detail={posted} />
              : <Words title={posted} detail={t('year.buildsNone', { defaultValue: 'Next year they could go live' })} />}
            <div data-year-rows>
              {slide.ideas.map((idea, i) => <div key={i}>{idea.live && <Check className="size-[18px]" aria-hidden />}<b>{idea.title}</b><span>{day(idea.at, { month: 'short' })}</span></div>)}
            </div>
          </>
        );
      }
      case 'badge': {
        const now = slide.steps[slide.steps.length - 1];
        const climbed = slide.steps.length > 1;
        return (
          <>
            <img data-year-badge src={badgeImage(now.tier) ?? undefined} alt="" draggable={false} />
            {climbed
              ? <Words title={t('year.badgeTitle', { tier: tierLabel(now.tier), defaultValue: 'You made it to {{tier}}' })}
                  detail={t('year.badgeDetail', { first: tierLabel(slide.steps[0].tier), defaultValue: 'You started the year at {{first}}' })} />
              : <Words title={t('year.badgeHeld', { tier: tierLabel(now.tier), defaultValue: 'You wore the {{tier}} badge' })} />}
            {climbed && (
              <div data-year-steps>
                {slide.steps.map(s => <span key={s.tier}><img src={badgeImage(s.tier) ?? undefined} alt="" draggable={false} /><b>{tierLabel(s.tier)}</b>
                  <small>{s.at ? day(s.at, { month: 'short', timeZone: 'UTC' }) : t('year.now', { defaultValue: 'Now' })}</small></span>)}
              </div>
            )}
          </>
        );
      }
      case 'games':
        return (
          <>
            <Words title={t('year.gamesTitle', { count: slide.played, played: formatCount(slide.played), defaultValue_one: 'You finished {{played}} arcade run', defaultValue_other: 'You finished {{played}} arcade runs' })} />
            <div data-year-rows data-covers>
              {slide.games.map(g => <div key={g.name}><img src={g.cover} alt="" draggable={false} /><b>{g.name}</b>
                <span>{t('year.best', { score: g.best, defaultValue: 'Best {{score}}' })}</span></div>)}
            </div>
          </>
        );
      case 'tips':
        return (
          <>
            <Words title={slide.sent > 0
              ? t('year.tipsTitle', { count: slide.people, people: formatCount(slide.people), defaultValue_one: 'You tipped {{people}} person', defaultValue_other: 'You tipped {{people}} people' })
              : t('year.tipsEarned', { defaultValue: 'People tipped you' })} />
            <div data-year-totals>
              {slide.sent > 0 && <p><small>{t('year.sent', { defaultValue: 'Sent' })}</small><b>{formatCount(slide.sent)}</b><small>{t('year.tokens', { defaultValue: 'Tokens' })}</small></p>}
              {slide.earned > 0 && <p><small>{t('year.earned', { defaultValue: 'Earned' })}</small><b>{formatCount(slide.earned)}</b><small>{t('year.tokens', { defaultValue: 'Tokens' })}</small></p>}
            </div>
            {slide.sent > 0 && <Bars values={slide.months} labels={months} peak={top(slide.months)} />}
          </>
        );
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

  return (
    <div data-sv-activity data-activity-kind="year" data-year-page={slide.type}>
      {picture && <img data-sv-activity-blur src={picture} alt="" aria-hidden draggable={false} />}
      <div key={slide.type} data-sv-activity-body data-bare={slide.type === 'cover' && !slide.pictures.length ? '' : undefined}>{page()}</div>
    </div>
  );
}
