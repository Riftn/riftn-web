/**
 * GeneratedEventCover: the banner an event gets when nobody added a picture.
 * Drawn from the event's own details (lib/event-cover) in the house banner
 * style, so the same event shows the same banner on web and in the app.
 *
 * It fills whatever frame it is given. Sizes are in `u`: 1% of the width of
 * the largest 16:9 box that fits, so a wide card strip and a full page keep
 * the same composition. Small frames drop the fine print (index.css).
 *
 * `variant`: "banner" (title), "day" (the date as headline, for tiles whose
 * title sits underneath) or "art" (no words, for a page that writes its own).
 *
 * The art is a picture, so it stays dark in every theme ([data-keep-dark]);
 * [data-gsc-chrome] shields the see-through headline from the light themes.
 */

import { useMemo, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { EVENT_HEROES, buildEventCover, eventCoverTitleSize, type EventCoverSource } from '@/lib/event-cover';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
const KIT = '/brand-kit';
const u = (n: number) => `calc(var(--u) * ${n})`;

const CORNERS: CSSProperties[] = [
  { left: 0, top: 0, borderLeftWidth: 1, borderTopWidth: 1 },
  { right: 0, top: 0, borderRightWidth: 1, borderTopWidth: 1 },
  { left: 0, bottom: 0, borderLeftWidth: 1, borderBottomWidth: 1 },
  { right: 0, bottom: 0, borderRightWidth: 1, borderBottomWidth: 1 },
];

export function GeneratedEventCover({
  event,
  variant = 'banner',
  className,
}: {
  event: EventCoverSource;
  variant?: 'banner' | 'day' | 'art';
  className?: string;
}) {
  const { t } = useTranslation();
  const m = useMemo(
    () => buildEventCover(event),
    // Only the fields the banner reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event.id, event.title, event.location, event.starts_at, event.creator_username],
  );
  const art = variant === 'art';
  const headline = variant === 'day' ? m.day : m.title;
  const heroWidth = art ? 96 : 47;

  return (
    <div
      data-keep-dark
      data-event-cover={variant}
      dir="ltr"
      role="img"
      aria-label={m.title ? t('copy.99ca327a47b5', { defaultValue: 'Cover graphic for {{value1}}', value1: m.title }) : undefined}
      className={cn('relative h-full w-full overflow-hidden select-none', className)}
      style={{ containerType: 'size', backgroundColor: '#050506', color: '#fff', fontFamily: 'Manrope, system-ui, sans-serif' }}
    >
      <div className="absolute inset-0" style={{ '--u': art ? '1cqw' : 'min(1cqw, 1.7778cqh)' } as CSSProperties}>
        <img aria-hidden alt="" src={`${KIT}/bg/${m.background}.jpg`} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(5,5,6,0.72) 0%, rgba(5,5,6,0.4) 60%, rgba(5,5,6,0.2) 100%)' }} />
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.3) 0.5px, transparent 1px)',
            backgroundSize: `${u(3.4)} ${u(3.4)}`,
            maskImage: 'linear-gradient(135deg, #000 0%, transparent 65%)',
          }}
        />
        <div aria-hidden className="absolute inset-0" style={{ background: art ? 'radial-gradient(circle at 60% 45%, rgba(255,255,255,0.2), transparent 55%)' : 'radial-gradient(circle at 82% 62%, rgba(255,255,255,0.2), transparent 45%)' }} />

        <img
          aria-hidden
          data-gec-hero
          alt=""
          src={`${KIT}/icons/${m.hero}-480.webp`}
          loading="lazy"
          decoding="async"
          className="absolute max-w-none"
          style={{
            width: u(heroWidth),
            aspectRatio: 1 / EVENT_HEROES[m.hero],
            right: u(art ? -14 : -5),
            ...(art ? { top: '20%' } : { bottom: u(-7) }),
            transform: `rotate(${m.tilt}deg)`,
            filter: `drop-shadow(0 ${u(1.6)} ${u(2.6)} rgba(0,0,0,0.7))`,
          }}
        />
        {m.sparkles.map((sp, i) => (
          <span key={i} aria-hidden className="absolute" style={{ left: `${sp.x * 100}%`, top: `${sp.y * 100}%`, width: u(sp.size), height: u(sp.size), transform: 'translate(-50%, -50%)' }}>
            <span className="absolute left-0 top-1/2 h-px w-full" style={{ background: 'linear-gradient(90deg, transparent, #fff, transparent)' }} />
            <span className="absolute left-1/2 top-0 h-full w-px" style={{ background: 'linear-gradient(180deg, transparent, #fff, transparent)' }} />
          </span>
        ))}
        <div aria-hidden className="absolute inset-0" style={{ backgroundImage: `url(${KIT}/brand/grain-web.webp)`, backgroundSize: '240px', opacity: 0.18, mixBlendMode: 'overlay' }} />

        {!art && (
          <>
            {variant === 'banner' && (
              <span data-gec-fine aria-hidden className="absolute" style={{ right: u(4.2), top: u(4.2), padding: `${u(0.9)} ${u(1.5)}`, fontFamily: MONO, fontSize: u(1.6), lineHeight: 1.4, background: 'rgba(5,5,6,0.8)' }}>
                {CORNERS.map((pos, i) => (
                  <span key={i} className="absolute" style={{ width: u(1), height: u(0.8), borderStyle: 'solid', borderWidth: 0, borderColor: 'rgba(255,255,255,0.5)', ...pos }} />
                ))}
                <span className="block" style={{ color: 'rgba(255,255,255,0.55)' }}>{'// type ='}</span>
                <span className="block lowercase">{`"${t('profile.gridCard.event', { defaultValue: 'Event' })}"`}</span>
              </span>
            )}
            <div
              data-gec-copy
              className="absolute flex flex-col justify-center"
              style={{ left: u(5), top: u(4), bottom: variant === 'day' ? u(4) : u(13), width: variant === 'day' ? '70%' : `calc(100cqw - ${u(42)})`, gap: u(1.6) }}
            >
              {variant === 'banner' && m.when && (
                <span data-gec-when aria-hidden className="truncate font-medium uppercase" style={{ color: 'rgba(255,255,255,0.86)' }}>{m.when}</span>
              )}
              {headline && (
                <p
                  data-gsc-chrome
                  dir="auto"
                  className={cn('break-words font-bold uppercase', variant === 'day' ? 'whitespace-nowrap' : 'line-clamp-4')}
                  style={{
                    fontSize: u(variant === 'day' ? 17 : eventCoverTitleSize(headline)),
                    lineHeight: 1,
                    letterSpacing: '-0.022em',
                    textAlign: 'left',
                    background: 'linear-gradient(90deg, #a4a4ab 0%, #ffffff 66%, #d8d8dd 100%)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                    filter: `drop-shadow(0 ${u(0.4)} ${u(1)} rgba(0,0,0,0.65))`,
                  }}
                >
                  {headline}
                </p>
              )}
              {variant === 'banner' && (m.where || m.host) && (
                <span data-gec-fine aria-hidden className="truncate" style={{ fontFamily: MONO, fontSize: u(1.8), color: 'rgba(255,255,255,0.62)' }}>
                  {m.where && <>where = <span style={{ color: '#fff' }}>{m.where}</span></>}
                  {m.where && m.host && ' · '}
                  {m.host && <>host = <span style={{ color: '#fff' }}>{m.host}</span></>}
                </span>
              )}
            </div>
            {variant === 'banner' && (
              <img data-gec-logo aria-hidden alt="" src={`${KIT}/brand/riftn-logo-white.png`} className="absolute w-auto max-w-none" style={{ left: u(5), bottom: u(4.6), filter: `drop-shadow(0 0 ${u(1)} rgba(0,0,0,0.8))` }} />
            )}
            <div aria-hidden data-gec-fine className="absolute" style={{ inset: u(1.4), borderRadius: u(1.8), border: '1px solid', borderColor: 'rgba(255,255,255,0.34) rgba(255,255,255,0.1) rgba(255,255,255,0.26) rgba(255,255,255,0.22)' }} />
          </>
        )}
      </div>
    </div>
  );
}

export default GeneratedEventCover;
