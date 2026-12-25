/**
 * Responsive lanes of selected clips above the email-first login. The drawer and
 * phone screen share the catalogue, with a new order on each mount.
 */
import { memo, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { shouldSkipInlineAutoplay } from '@/lib/embedded-browser';
import { loginClipLanes } from '@/lib/login-clip-lanes';
import { createClipBudget, useClipBudget, type ClipBudget } from '@/lib/clip-budget';
import { LOGIN_CLIP_IDS } from './login-clip-assets';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMediaQuery } from '@/hooks/use-media-query';
import '@/styles/login-stack.css';

type ClipName = typeof LOGIN_CLIP_IDS[number];

/**
 * Loads and plays only while on screen. A tile builds no <video> at all (no
 * element, no clip, no poster) until it is actually in view, so opening the
 * sheet costs only the handful of clips you can see; the rest are built as the
 * lanes drift them in. A <video> is not cheap even empty: Chrome gives each
 * one ~100 elements of built-in controls to style, and 16 of them in the
 * opening frame were most of the delay between tap and sheet. Until its first
 * frame is ready the tile stays plain; the clip then fades in over it. Once built, a clip stays so drifting back does not refetch.
 *
 * How many play at once is up to the machine (lib/clip-budget): a slow one
 * keeps the stills, so the form under them stays quick.
 *
 * Reduced motion stops the lanes; the clips are the picture and keep playing.
 * The wall is decoration behind the sign-in form, never a player: a clip only
 * shows once it is actually playing, it never takes taps, and when the
 * browser refuses to start it on its own (iPhone Low Power Mode, in-app
 * browsers) the tile keeps its still. Starting clips on the next tap used to
 * pop them open full screen in in-app browsers and leave play buttons on the
 * paused ones.
 */
/**
 * The wordmark mask and each tile's still go first; clips only start
 * downloading once those are in, so a slow connection shows the logo and a
 * picture in every tile instead of blank boxes while videos crawl in.
 */
const LOGO_SRC = '/brand-kit/brand/riftn-logo-white.png';
let logoReady: Promise<void> | null = null;
function whenLogoReady() {
  if (!logoReady) {
    logoReady = typeof Image === 'undefined'
      ? Promise.resolve()
      : new Promise<void>((done) => {
        const logo = new Image();
        logo.onload = () => done();
        logo.onerror = () => done();
        logo.src = LOGO_SRC;
        // Never hold the clips back for long.
        setTimeout(done, 4000);
      });
  }
  return logoReady;
}

let blurLoad: Promise<Record<string, string> | null> | null = null;
/**
 * Start the wordmark and the blurred frames (about 15 KB). Called when the
 * sheet is warmed (idle prefetch for guests, or intent) and again on open, so
 * they are usually in before the sheet paints, without riding on every page.
 */
export function warmLoginStack() {
  void whenLogoReady();
  if (!blurLoad) blurLoad = import('./login-clip-blur').then((m) => m.LOGIN_CLIP_BLUR).catch(() => { blurLoad = null; return null; });
  return blurLoad;
}

/** Stills still on their way across every tile; clips wait until they are all in. */
let stillsPending = 0;
const stillsListeners = new Set<() => void>();
function stillStarted() { stillsPending += 1; }
function stillSettled() {
  stillsPending = Math.max(0, stillsPending - 1);
  if (stillsPending === 0) stillsListeners.forEach((fn) => fn());
}

const Clip = memo(function Clip({ name, blur, postersOnly, budget }: { name: ClipName; blur?: string; postersOnly: boolean; budget: ClipBudget }) {
  const tileRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [built, setBuilt] = useState(false);
  const [ready, setReady] = useState(false);
  const [stillIn, setStillIn] = useState(false);
  const [logoIn, setLogoIn] = useState(false);
  const stillCounted = useRef(false);
  const settleStill = () => {
    if (!stillCounted.current) return;
    stillCounted.current = false;
    stillSettled();
  };
  useEffect(() => {
    if (postersOnly) {
      setReady(false);
      setVisible(false);
      return;
    }
    let live = true;
    void whenLogoReady().then(() => { if (live) setLogoIn(true); });
    // A cached poster can finish before effects run or while motion is off.
    if (!posterRef.current?.complete) {
      stillCounted.current = true;
      stillStarted();
    }
    const allIn = () => { if (live) setStillIn(true); };
    stillsListeners.add(allIn);
    queueMicrotask(() => { if (!stillsPending) allIn(); });
    // A still that never arrives must not hold the clips back for good.
    const t = setTimeout(allIn, 5000);
    return () => { live = false; clearTimeout(t); stillsListeners.delete(allIn); settleStill(); };
  }, [postersOnly]);
  const wantsToPlay = !postersOnly && loaded && visible && stillIn && logoIn;
  useEffect(() => {
    if (!wantsToPlay) return;
    const leave = budget.want((yes) => { setAllowed(yes); if (yes) setBuilt(true); });
    return () => { leave(); setAllowed(false); };
  }, [wantsToPlay, budget]);
  const mountVideo = !postersOnly && built;
  useEffect(() => {
    const tile = tileRef.current;
    if (postersOnly || !tile) return;
    // Older engines (and jsdom) have no observer: treat every tile as visible.
    if (typeof IntersectionObserver === 'undefined') { setLoaded(true); setVisible(true); return; }
    const io = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) setLoaded(true);
    });
    io.observe(tile);
    return () => io.disconnect();
  }, [postersOnly]);
  useEffect(() => {
    const video = ref.current as (HTMLVideoElement & { webkitExitFullscreen?: () => void }) | null;
    if (!video || !mountVideo) return;
    // Some in-app browsers open a clip full screen even with playsInline: close it and keep the still.
    const close = () => { video.webkitExitFullscreen?.(); video.pause(); };
    video.addEventListener('webkitbeginfullscreen', close);
    return () => video.removeEventListener('webkitbeginfullscreen', close);
  }, [mountVideo]);
  useEffect(() => {
    const video = ref.current;
    if (!video || !mountVideo) return;
    // React does not reflect `muted` as an attribute, and Safari refuses to
    // autoplay a video it cannot see is muted.
    video.muted = true;
    if (!allowed) { video.pause(); return; }
    let cancelled = false;
    // Older engines (and jsdom) return nothing from play() rather than a promise.
    video.play()?.catch?.(() => {
      if (!cancelled) setReady(false);
    });
    return () => { cancelled = true; };
  }, [mountVideo, allowed]);
  return (
    <div
      ref={tileRef}
      className="login-stack__tile"
      // A tiny blurred frame shows the instant the tile exists, under the still and the clip.
      style={blur ? { backgroundImage: `url(${blur})` } : undefined}
    >
      <img
        ref={posterRef}
        src={`/login-stack/${name}.jpg`}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="login-stack__still"
        onLoad={settleStill}
        onError={settleStill}
      />
      {mountVideo && (
        <video
          ref={ref}
          src={`/login-stack/${name}.mp4`}
          poster={`/login-stack/${name}.jpg`}
          onPlaying={() => setReady(true)}
          onPause={() => setReady(false)}
          muted
          loop
          playsInline
          webkit-playsinline="true"
          controls={false}
          disablePictureInPicture
          disableRemotePlayback
          x-webkit-airplay="deny"
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          className={ready ? 'login-stack__video is-ready' : 'login-stack__video'}
        />
      )}
    </div>
  );
});

function Lane({ clips, reverse, blurs, postersOnly, budget }: { clips: ClipName[]; reverse?: boolean; blurs: Record<string, string> | null; postersOnly: boolean; budget: ClipBudget }) {
  return (
    <div className={reverse ? 'login-stack__lane login-stack__lane--down' : 'login-stack__lane'}>
      {[...clips, ...clips].map((name, i) => <Clip key={`${i}-${name}`} name={name} blur={blurs?.[name]} postersOnly={postersOnly} budget={budget} />)}
    </div>
  );
}

/** Desktop shows four lanes; phones keep two. */
const DESKTOP_LANES = 4;

/** A step further into signing in (the 2FA code) keeps the wall and the logo and only changes the words. */
export interface LoginStackHeadline {
  top: string;
  accent: string;
}


function LoginSign({ headline }: { headline?: LoginStackHeadline }) {
  const { t } = useTranslation();
  return (
    <div className="login-stack__title">
      <div className="login-stack__logo" role="img" aria-label="Riftn">
        <span className="login-stack__logo-mark" />
      </div>
      <h2 className="login-stack__headline">
        {headline?.top ?? t('loginStack.headlineTop', 'You will own everything')}
        <span>{headline?.accent ?? t('loginStack.headlineAccent', 'and be happy.')}</span>
      </h2>
    </div>
  );
}

export function LoginShortsStack({ headline, active = true }: { headline?: LoginStackHeadline; active?: boolean } = {}) {
  const isMobile = useIsMobile();
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const away = !active || hidden;
  const postersOnly = away || shouldSkipInlineAutoplay();
  const [budget] = useState(createClipBudget);
  const tooMuch = useClipBudget(budget, !postersOnly);
  const paused = away || reduced || tooMuch;
  const count = DESKTOP_LANES;
  const [lanes] = useState(() => loginClipLanes(LOGIN_CLIP_IDS, Math.random, 12));
  // The blurred frames (about 15 KB) and the wordmark load with the sheet, not with every page.
  const [blurs, setBlurs] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void warmLoginStack().then((b) => { if (live && b) setBlurs(b); });
    return () => { live = false; };
  }, []);
  const selected = [...lanes.first, ...lanes.second];
  const perLane = Math.ceil(selected.length / count);
  // Phones keep two lanes of four so they drift at the same speed as before.
  const columns = isMobile
    ? [selected.slice(0, 4), selected.slice(4, 8)]
    : Array.from({ length: count }, (_, i) => selected.slice(i * perLane, (i + 1) * perLane));
  return (
    <div className="login-stack" data-login-stack data-paused={paused || undefined}>
      <div className="login-stack__lanes" aria-hidden="true">
        {columns.map((clips, index) => <Lane key={index} clips={clips} reverse={index % 2 === 1} blurs={blurs} postersOnly={postersOnly} budget={budget} />)}
      </div>
      <LoginSign headline={headline} />
    </div>
  );
}

export default LoginShortsStack;
