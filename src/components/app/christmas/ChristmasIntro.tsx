import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import './christmas-intro.css';

/**
 * December snow intro: snow drifts down while the Riftn wordmark settles in,
 * then it fades to the page. Under two seconds; a click, tap or key skips it.
 * Same timing as the app (components/Christmas/ChristmasIntro.tsx).
 */
const PLAY_MS = 1600;
const FADE_MS = 350;
const FLAKES = 36;

export default function ChristmasIntro({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const flakes = useMemo(() => Array.from({ length: FLAKES }, () => ({
    left: Math.random() * 100,
    size: 2 + Math.random() * 4,
    delay: Math.random() * 500,
    fall: 1300 + Math.random() * 700,
    drift: (Math.random() - 0.5) * 40,
  })), []);

  useEffect(() => {
    if (leaving) {
      const timer = window.setTimeout(() => doneRef.current(), FADE_MS);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setLeaving(true), PLAY_MS);
    const onKey = () => setLeaving(true);
    window.addEventListener('keydown', onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener('keydown', onKey); };
  }, [leaving]);

  const greeting = t('settings.christmasIntroGreeting', { defaultValue: 'Happy holidays' });

  return createPortal(
    <div
      className="riftn-xmas-intro"
      data-keep-dark
      data-leaving={leaving ? '' : undefined}
      role="button"
      tabIndex={-1}
      aria-label={greeting}
      onClick={() => setLeaving(true)}
    >
      <div className="riftn-xmas-snow" aria-hidden>
        {flakes.map((f, i) => (
          <span
            key={i}
            style={{
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: 0.35 + 0.65 * (f.size / 6),
              animationDelay: `${f.delay}ms`,
              animationDuration: `${f.fall}ms`,
              '--xmas-drift': `${f.drift}px`,
            } as CSSProperties}
          />
        ))}
      </div>
      <div className="riftn-xmas-centre">
        <img className="riftn-xmas-logo" src="/brand/riftn-wordmark-white.svg" alt="Riftn" draggable={false} />
        <p className="riftn-xmas-greeting">{greeting}</p>
      </div>
    </div>,
    document.body,
  );
}
