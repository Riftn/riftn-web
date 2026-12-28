/**
 * Showroom
 * ========
 * The layout Stores, Ads and Careers share: a plain title row with no box, one
 * large picture with a single button, then rows that slide sideways.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IslandAction, PageBody, PageIsland, isPhoneRootPath, usePhonePill } from '@/components/app/page-kit/PageKit';
import ArrowLeft from '@/components/ui/cut-icons/back';
import { useAppTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import type { CoverHero } from '@/lib/cover-art';
import { themeScene } from '@/lib/theme-scene';
import './showroom.css';

type IconKey = Parameters<typeof PageIsland>[0]['icon'];

/** Scroller and Immersive already draw their page titles without a box. */
function useOwnHeading() {
  const { theme } = useAppTheme();
  return theme === 'scroller' || theme === 'immersive';
}

interface ShowPageProps {
  /** Drawn, not a heading: each page keeps its own sr-only <h1>. */
  title: string;
  subtitle?: ReactNode;
  icon: IconKey;
  back?: boolean;
  backFallback?: string;
  onBack?: () => void;
  /** Use <ShowAction>. */
  actions?: ReactNode;
  tabs?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function ShowPage({ title, subtitle, icon, back, backFallback = '/', onBack, actions, tabs, className, children }: ShowPageProps) {
  const own = useOwnHeading();
  const island = (
    <PageIsland className="max-w-7xl mx-auto w-full" icon={icon} title={title} subtitle={subtitle} back={back} backFallback={backFallback} onBack={onBack} actions={actions} tabs={tabs} />
  );
  if (own) {
    return (
      <>
        {island}
        <PageBody className="max-w-7xl mx-auto"><div className={cn('show-body text-white', className)}>{children}</div></PageBody>
      </>
    );
  }
  return (
    <>
      {island}
      <div className="show-page text-white">
        <div className={cn('show-body', className)}>{children}</div>
      </div>
    </>
  );
}

export function ShowAction({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return <IslandAction label={label} onClick={onClick} active={active}>{children}</IslandAction>;
}

export interface ShowSlide {
  id: string;
  /** Fills the right side on computers and the top on phones. */
  picture?: string;
  /** Fills the whole space, for artwork with nothing to crop. */
  cover?: ReactNode;
  content: ReactNode;
}

const SLIDE_MS = 6000;
/** The words wait this long for a slow first picture, then come in without it. */
const PICTURE_WAIT_MS = 2500;

/** The large picture. With more than one slide it moves on by itself until touched. */
/** `framed`: product photos, mostly on white, stand whole on a card on computers instead of filling half the picture. */
export function ShowHero({ slides, label, framed, onBroken }: { slides: ShowSlide[]; label: string; framed?: boolean; onBroken?: (id: string) => void }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState(0);
  const [held, setHeld] = useState(false);
  const startX = useRef<number | null>(null);
  const total = slides.length;
  const index = total ? picked % total : 0;
  // The words come in with the first picture: one that turns out broken is
  // skipped (onBroken), and its name must not have been on screen by then.
  const [shown, setShown] = useState(!slides[0]?.picture);
  useEffect(() => {
    if (shown) return;
    const id = window.setTimeout(() => setShown(true), PICTURE_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [shown]);
  useEffect(() => {
    if (held || total < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => { if (!document.hidden) setPicked((now) => now + 1); }, SLIDE_MS);
    return () => window.clearInterval(id);
  }, [held, total]);
  const pick = (next: number) => { setHeld(true); setPicked((next + total) % total); };
  return (
    <section className="show-hero" data-framed={framed || undefined} data-waiting={!shown || undefined} data-on-media data-keep-dark aria-roledescription={total > 1 ? 'carousel' : undefined} aria-label={label}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHeld(true); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHeld(false); }}
      onFocus={() => setHeld(true)}
      onTouchStart={(event) => { startX.current = event.touches[0].clientX; }}
      onTouchEnd={(event) => {
        const moved = startX.current === null ? 0 : event.changedTouches[0].clientX - startX.current;
        startX.current = null;
        if (total > 1 && Math.abs(moved) > 48) pick(index + (moved < 0 ? 1 : -1));
      }}
    >
      {slides.map((slide, at) => (
        <div key={slide.id} className="show-slide" data-on={at === index || undefined}>
          {slide.cover && <div className="show-cover">{slide.cover}</div>}
          {slide.picture && (
            <>
              <img className="show-glow" src={slide.picture} alt="" loading={at ? 'lazy' : 'eager'} />
              <img className="show-picture" src={slide.picture} alt="" loading={at ? 'lazy' : 'eager'} onLoad={at ? undefined : () => setShown(true)} onError={() => onBroken?.(slide.id)} />
            </>
          )}
          <div className="show-words">{slide.content}</div>
        </div>
      ))}
      {total > 1 && (
        <div className="show-dots">
          {slides.map((slide, at) => (
            <button key={slide.id} type="button" aria-label={t('show.slide', { defaultValue: 'Picture {{number}}', number: at + 1 })} aria-current={at === index} onClick={() => pick(at)}><i /></button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Nothing here yet: a brand object in front of a backdrop lit in the theme's own colour. */
export function ShowEmpty({ object, title, body, action, small }: { object: CoverHero; title: ReactNode; body?: ReactNode; action?: ReactNode; small?: boolean }) {
  const { themeChoice } = useAppTheme();
  const scene = themeScene(themeChoice);
  // The backdrop, the object and the words come in as one, not one by one.
  const [left, setLeft] = useState(2);
  const ready = left <= 0;
  const arrived = () => setLeft((n) => n - 1);
  useEffect(() => {
    if (ready) return;
    const id = window.setTimeout(() => setLeft(0), PICTURE_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [ready]);
  return (
    <section className="show-hero show-empty" data-waiting={!ready || undefined} data-small={small || undefined} data-on-media data-keep-dark>
      <div className="show-slide" data-on>
        <div className="show-cover" style={{ background: scene.tint }}>
          <img src={`/brand-kit/bg/bg-${scene.art}.jpg`} alt="" style={{ opacity: scene.tint ? 0.4 : 1 }} onLoad={arrived} onError={arrived} />
        </div>
        <img className="show-object" src={`/brand-kit/icons/${object}-480.webp`} alt="" onLoad={arrived} onError={arrived} />
        <div className="show-words">
          <h2>{title}</h2>
          {body && <p>{body}</p>}
          {action}
        </div>
      </div>
    </section>
  );
}

/** A heading and a row that slides sideways. */
export function ShowShelf({ title, to, wide, children }: { title: string; to?: string; wide?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section>
      <div className="show-heading">
        <h2>{title}</h2>
        {to && <Link to={to}>{t('show.seeAll', { defaultValue: 'See all' })}</Link>}
      </div>
      <div className="show-shelf" data-wide={wide || undefined}>{children}</div>
    </section>
  );
}

/** One line of words with a button at its end. */
export function ShowLine({ children, action }: { children: ReactNode; action: ReactNode }) {
  return <div className="show-line"><div className="min-w-0">{children}</div>{action}</div>;
}
