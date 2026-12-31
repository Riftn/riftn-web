import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { buildAvatarUrl } from '@/lib/media-url';
import './arrival.css';
import { dropCurtain } from '@/components/app/arcade/loaders/curtain';
import { artwork, nextWay, type Way, type Words } from './arrival';
import { view, type Heard, type Tell } from './arrival-view';
import skyline from './night.webp';

/** One arrival. Its picture moves along when the page swaps the first loading screen for the room behind the second. */
type Trip = { way: Way; canvas: HTMLCanvasElement; drawn?: boolean; tell: (words: Tell, pass?: Transferable[]) => void; heard: (what: Heard) => void; stop: () => void };
let trip: Trip | null = null;
let showing = 0;

function depart(): Trip {
  const canvas = document.createElement('canvas'), way = nextWay(), one: Trip = { way, canvas, tell: () => {}, heard: () => {}, stop: () => {} };
  canvas.setAttribute('aria-hidden', 'true');
  try {
    const worker = new Worker(new URL('./arrival.worker.ts', import.meta.url), { type: 'module' }), stage = canvas.transferControlToOffscreen();
    worker.onmessage = ({ data }: MessageEvent<Heard>) => one.heard(data);
    worker.postMessage({ canvas: stage, way }, [stage]);
    const kept: Tell = {};
    one.tell = (words, pass = []) => { if (words.size) kept.size = words.size; if (words.loaded !== undefined) kept.loaded = words.loaded; worker.postMessage(words, pass); }; one.stop = () => worker.terminate();
    // The worker file did not arrive: carry on here, so the room still opens.
    worker.onerror = () => {
      worker.terminate(); one.drawn = false;
      const fresh = document.createElement('canvas'), here = view(fresh, way, what => one.heard(what));
      fresh.setAttribute('aria-hidden', 'true'); one.canvas.replaceWith(fresh); one.canvas = fresh; one.tell = here.tell; one.stop = here.stop; here.tell(kept);
    };
  } catch {
    // No drawing off the page in this browser: the same picture, on the page itself.
    const here = view(canvas, way, what => one.heard(what)); one.tell = here.tell; one.stop = here.stop;
  }
  return one;
}

const fetched = (source: string, cors = false) => new Promise<HTMLImageElement | undefined>(done => {
  const image = new Image(); if (cors) image.crossOrigin = 'anonymous';
  image.onload = () => done(image); image.onerror = () => done(undefined); image.src = source;
});

/** The way into HQ: a loading screen that opens onto the room when it is ready. `loaded` is how much is here, up to 1. */
export function Arrival({ loaded, leave, opening, done }: { loaded: number; leave: () => void; opening?: () => void; done?: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const place = useRef<HTMLDivElement>(null);
  const name = user?.displayName || user?.username || 'Riftn';
  const words: Words = {
    opening: t('hq.airlock', 'Opening the airlock'), aboard: t('hq.aboard', 'Welcome aboard'),
    checking: t('hq.checkingPass', 'Checking your pass'), cleared: t('hq.cleared', { defaultValue: 'You’re in, {{name}}', name }),
    name, handle: (user?.username ? '@' + user.username + '  ·  ' : '') + t('hq.visiting', 'Visiting HQ'),
  };
  const latest = useRef({ opening, done }); latest.current = { opening, done };
  const picture = user?.avatarImageUrl && user?.address ? buildAvatarUrl(user.address, user.avatarImageUrl) : undefined, spelled = JSON.stringify(words);
  useEffect(() => {
    const box = place.current;
    if (!box) return;
    showing++;
    const now = trip ??= depart();
    box.prepend(now.canvas); delete box.dataset.open;
    if (now.drawn) { box.dataset.drawn = ''; dropCurtain(); }
    now.heard = what => {
      if (what === 'drawn') { now.drawn = true; box.dataset.drawn = ''; dropCurtain(); }
      // The room is yours as soon as the way in starts to open.
      if (what === 'opening') { box.dataset.open = ''; latest.current.opening?.(); }
      if (what === 'open') { now.stop(); if (trip === now) trip = null; latest.current.opening?.(); latest.current.done?.(); }
    };
    const fit = () => now.tell({ size: [box.clientWidth, box.clientHeight, Math.min(devicePixelRatio || 1, 2)] }), watch = new ResizeObserver(fit); watch.observe(box); fit();
    if (now.way === 'pass') void fetched(skyline).then(async image => { if (image) { const sky = await createImageBitmap(image); now.tell({ sky }, [sky]); } });
    return () => {
      watch.disconnect(); showing--;
      setTimeout(() => { if (!showing && trip === now) { now.stop(); trip = null; } }, 400);
    };
  }, []);
  useEffect(() => { trip?.tell({ loaded }); }, [loaded]);
  useEffect(() => {
    let gone = false;
    const words = JSON.parse(spelled) as Words;
    void (async () => {
      const [logo] = await Promise.all([fetched('/hq/logo-door-plate.svg'), document.fonts?.load('700 60px Manrope').catch(() => undefined)]);
      const send = async (face?: HTMLImageElement) => {
        const now = trip;
        if (gone || !now) return;
        try { const art = await createImageBitmap(artwork(now.way, words, logo, face), { premultiplyAlpha: 'none' }); now.tell({ art }, [art]); } catch { if (face) await send(); }
      };
      await send();
      const face = picture && trip?.way === 'pass' ? await fetched(picture, true) : undefined;
      if (face) await send(face);
    })();
    return () => { gone = true; };
  }, [spelled, picture]);
  return <div className="hq-arrival" ref={place}>
    <p className="sr-only" role="status">{t('hq.loading', 'Loading…')}</p>
    <button type="button" onClick={leave}>{t('hq.cancel', 'Cancel loading HQ')}</button>
  </div>;
}
