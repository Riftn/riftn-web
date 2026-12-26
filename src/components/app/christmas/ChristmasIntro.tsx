import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { christmasIntroPlan } from '@/lib/christmas-intro';
import './christmas-intro.css';

const PLAY_MS = 4500;
const FADE_MS = 350;

export default function ChristmasIntro({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const [{ scene, countdown }] = useState(() => christmasIntroPlan(new Date()));
  const greeting = countdown
    ? t('settings.christmasIntroCountdown', { defaultValue: 'Christmas is coming...' })
    : t('settings.christmasIntroGreeting', { defaultValue: 'Happy holidays' });
  const rtl = i18n.dir() === 'rtl';
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (leaving) return;
    let active = true;
    let stop: (() => void) | undefined;
    // Keep the first render independent of the canvas chunk. A late import
    // must never start a scene after a skip or an account-level cancellation.
    void import('./christmasScene').then(({ playChristmasScene }) => {
      if (!active || !canvas.current) return;
      stop = playChristmasScene(canvas.current, scene, greeting, rtl);
      setReady(true);
    }).catch(() => {
      if (active) setLeaving(true);
    });
    return () => {
      active = false;
      stop?.();
    };
  }, [scene, greeting, rtl, leaving]);

  useEffect(() => {
    if (leaving) {
      const timer = window.setTimeout(() => doneRef.current(), FADE_MS);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setLeaving(true), PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  return createPortal(
    <button
      type="button"
      className="riftn-xmas-intro"
      data-keep-dark
      data-scene={scene}
      data-ready={ready ? '' : undefined}
      data-leaving={leaving ? '' : undefined}
      aria-label={greeting}
      onClick={() => setLeaving(true)}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <span aria-hidden="true" dir={rtl ? 'rtl' : 'ltr'}>{greeting}</span>
    </button>,
    document.body,
  );
}
