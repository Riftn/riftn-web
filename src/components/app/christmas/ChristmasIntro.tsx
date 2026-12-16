import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { christmasIntroPlan } from '@/lib/christmas-intro';
import { playChristmasScene } from './christmasScene';
import './christmas-intro.css';

const PLAY_MS = 1600;
const FADE_MS = 350;

export default function ChristmasIntro({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const [{ scene, countdown }] = useState(() => christmasIntroPlan(new Date()));
  const greeting = countdown
    ? t('settings.christmasIntroCountdown', { defaultValue: 'Christmas is coming...' })
    : t('settings.christmasIntroGreeting', { defaultValue: 'Happy holidays' });
  const rtl = i18n.dir() === 'rtl';
  const canvas = useRef<HTMLCanvasElement>(null);
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!canvas.current) return;
    try {
      return playChristmasScene(canvas.current, scene, greeting, rtl);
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
    const timer = window.setTimeout(() => setLeaving(true), PLAY_MS);
    const onKey = () => setLeaving(true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [leaving]);

  return createPortal(
    <div
      className="riftn-xmas-intro"
      data-keep-dark
      data-scene={scene}
      data-leaving={leaving ? '' : undefined}
      role="button"
      tabIndex={-1}
      aria-label={greeting}
      onClick={() => setLeaving(true)}
    >
      <canvas ref={canvas} aria-hidden="true" />
    </div>,
    document.body,
  );
}
