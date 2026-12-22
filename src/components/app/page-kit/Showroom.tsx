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
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const phone = usePhonePill();
  if (useOwnHeading()) {
    return (
      <>
        <PageIsland className="max-w-7xl mx-auto" icon={icon} title={title} subtitle={subtitle} back={back} backFallback={backFallback} onBack={onBack} actions={actions} tabs={tabs} />
        <PageBody className="max-w-7xl mx-auto"><div className={cn('show-body text-white', className)}>{children}</div></PageBody>
      </>
    );
  }
  const goBack = () => {
    if (onBack) onBack();
    else if (location.key !== 'default') navigate(-1);
    else navigate(backFallback, { replace: true });
  };
  return (
    <div className="show-page text-white">
      <header className="show-top">
        {(back ?? (phone && !isPhoneRootPath(location.pathname))) && (
          <button type="button" className="show-action" data-swipe-back onClick={goBack} aria-label={t('copy.6aadac2f2b7a', { defaultValue: 'Go back' })}>
            <ArrowLeft className="size-[22px]" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <p className="show-title">{title}</p>
          {subtitle && <p className="show-muted">{subtitle}</p>}
        </div>
        {actions && <div className="show-actions">{actions}</div>}
      </header>
      {tabs && <div className="show-tabs">{tabs}</div>}
      <div className={cn('show-body', className)}>{children}</div>
    </div>
  );
}

export function ShowAction({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  if (useOwnHeading()) return <IslandAction label={label} onClick={onClick} active={active}>{children}</IslandAction>;
  return (
    <button type="button" className="show-action" aria-label={label} title={label} aria-pressed={active} onClick={onClick}>{children}</button>
  );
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

/** The large picture. With more than one slide it moves on by itself until touched. */
export function ShowHero({ slides, label, onBroken }: { slides: ShowSlide[]; label: string; onBroken?: (id: string) => void }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState(0);
  const [held, setHeld] = useState(false);
  const startX = useRef<number | null>(null);
  const total = slides.length;
  const index = total ? picked % total : 0;
  useEffect(() => {
    if (held || total < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => { if (!document.hidden) setPicked((now) => now + 1); }, SLIDE_MS);
    return () => window.clearInterval(id);
  }, [held, total]);
  const pick = (next: number) => { setHeld(true); setPicked((next + total) % total); };
  return (
    <section className="show-hero" data-on-media data-keep-dark aria-roledescription={total > 1 ? 'carousel' : undefined} aria-label={label}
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
              <img className="show-picture" src={slide.picture} alt="" loading={at ? 'lazy' : 'eager'} onError={() => onBroken?.(slide.id)} />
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
  return (
    <section className="show-hero show-empty" data-small={small || undefined} data-on-media data-keep-dark>
      <div className="show-slide" data-on>
        <div className="show-cover" style={{ background: scene.tint }}>
          <img src={`/brand-kit/bg/bg-${scene.art}.jpg`} alt="" style={{ opacity: scene.tint ? 0.4 : 1 }} />
        </div>
        <img className="show-object" src={`/brand-kit/icons/${object}-480.webp`} alt="" />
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
