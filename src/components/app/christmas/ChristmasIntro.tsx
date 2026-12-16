import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { christmasIntroPlan } from '@/lib/christmas-intro';
import { playChristmasScene } from './christmasScene';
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
    if (!canvas.current) return;
    try {
      const stop = playChristmasScene(canvas.current, scene, greeting, rtl);
      // The first frame is drawn synchronously, so the page never sees an empty cover.
      setReady(true);
      return stop;
    } catch {
      // The intro is optional on devices without a working canvas.
      doneRef.current();
    }
  }, [scene, greeting, rtl]);

  useEffect(() => {
    if (leaving) {
      const timer = window.setTimeout(() => doneRef.current(), FADE_MS);
      return () => window.clearTimeout(timer);
    }
    if (!ready) return;
    const timer = window.setTimeout(() => setLeaving(true), PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, ready]);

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
    </button>,
    document.body,
  );
}
