import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { buildAvatarUrl } from '@/lib/media-url';
import './arrival.css';
import { advance, draw, nextWay, OPENING, type Way, type Words } from './arrival';

/** One arrival, kept while the page swaps the first loading screen for the room behind the second. */
let trip: { way: Way; began: number; loaded: number; ready: number } | null = null;
let showing = 0;

/** The way into HQ: a loading screen that opens onto the room when it is ready. `loaded` is how much is here, up to 1. */
export function Arrival({ loaded, leave, done }: { loaded: number; leave: () => void; done?: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const name = user?.displayName || user?.username || 'Riftn';
  const words: Words = {
    loading: t('hq.loading', 'Loading…'), opening: t('hq.airlock', 'Opening the airlock'), aboard: t('hq.aboard', 'Welcome aboard'),
    checking: t('hq.checkingPass', 'Checking your pass'), cleared: t('hq.cleared', { defaultValue: 'You’re in, {{name}}', name }),
    name, handle: (user?.username ? '@' + user.username + '  ·  ' : '') + t('hq.visiting', 'Visiting HQ'),
  };
  const latest = useRef({ loaded, words, done }); latest.current = { loaded, words, done };
  const picture = user?.avatarImageUrl && user?.address ? buildAvatarUrl(user.address, user.avatarImageUrl) : undefined;
  const face = useRef<HTMLImageElement>();
  useEffect(() => {
    if (!picture) return;
    face.current = new Image(); face.current.src = picture;
  }, [picture]);
  useEffect(() => {
    const surface = canvas.current, g = surface?.getContext('2d');
    if (!surface || !g) { latest.current.done?.(); return; }
    showing++;
    const now = trip ??= { way: nextWay(), began: performance.now(), loaded: 0, ready: 0 };
    const logo = new Image(); logo.src = '/hq/logo.svg';
    let last = performance.now(), timer = 0;
    const step = (at: number) => {
      const { loaded, words, done } = latest.current, wide = surface.clientWidth, tall = surface.clientHeight, sharp = Math.min(devicePixelRatio, 2);
      // A long pause while the room is being built is not a jump.
      now.loaded = advance(now.loaded, loaded, Math.min(0.06, (at - last) / 1000)); last = at;
      if (now.loaded >= 1 && !now.ready) now.ready = at;
      const open = now.ready ? (at - now.ready) / 1000 : 0;
      if (surface.width !== Math.round(wide * sharp) || surface.height !== Math.round(tall * sharp)) { surface.width = Math.round(wide * sharp); surface.height = Math.round(tall * sharp); }
      draw(now.way, { g, wide, tall, sharp, time: Math.max(0, at - now.began) / 1000, loaded: now.loaded, open, words, logo, face: face.current });
      // The room is yours as soon as the way in starts to open.
      if (open > 0.5) surface.parentElement!.dataset.open = '';
      if (open >= OPENING) { trip = null; done?.(); return; }
      timer = requestAnimationFrame(step);
    };
    timer = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(timer); showing--;
      setTimeout(() => { if (!showing) trip = null; }, 400);
    };
  }, []);
  return <div className="hq-arrival">
    <canvas ref={canvas} aria-hidden="true" />
    <p className="sr-only" role="status">{t('hq.loading', 'Loading…')}</p>
    <button type="button" onClick={leave}>{t('hq.cancel', 'Cancel loading HQ')}</button>
  </div>;
}
