import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { AgeMove } from '@/lib/api/dehub/age-check';
import { making, placing, shapeOf, tooDark, type FaceShape, type Placing } from '@/lib/age-check/moves';
import { playFollowBackChime } from '@/lib/follow-back-chime';
import type { FaceTracker } from '@/lib/studio/face-tracker';
import './face-camera.css';

export type FacePhotos = { front: Blob; first: Blob; second: Blob };
/** Why there is no picture: refused, no camera on this device, or in use by something else. */
export type CameraTrouble = 'blocked' | 'missing' | 'busy';

interface FaceCameraProps {
  /** Asks the server for the two moves. Called once the camera is on, so a permission question costs nothing. */
  begin: () => Promise<AgeMove[]>;
  onDone: (photos: FacePhotos) => void;
  onTrouble: (trouble: CameraTrouble) => void;
}

const SIDE = 768;
/** How long a pose is held before the photo. */
const HOLD_MS = 450;
/** Without the tracker, or for a raised hand, the photo is taken on a timer. */
const TIMED_MS = 3_500;
/** A move the camera hasn't seen by now gets a tip, and later the photo is taken anyway and the server decides. */
const TIP_MS = 5_000;
const GIVE_UP_MS = 14_000;
/** A face the tracker can't place gets a button to take the photo by hand. */
const STUCK_MS = 10_000;
/** A dark room holds the photo back for this long and no longer. */
const DARK_MS = 7_000;
/** A line stays up this long, so advice doesn't flicker. */
const LINE_MS = 700;

type Advice = Placing | 'dark' | 'tip';

function snap(video: HTMLVideoElement): Promise<Blob> {
  const side = Math.min(video.videoWidth, video.videoHeight);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(side, SIDE);
  canvas.getContext('2d')!.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('No photo'))), 'image/jpeg', 0.9));
}

function troubleOf(error: unknown): CameraTrouble {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'blocked';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'missing';
}

/**
 * The camera in a circle with a ring in three parts, one per photo: look
 * straight ahead, then two moves. A part fills while the pose is held.
 */
export function FaceCamera({ begin, onDone, onTrouble }: FaceCameraProps) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [moves, setMoves] = useState<AgeMove[] | null>(null);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [advice, setAdvice] = useState<Advice>('ok');
  /** How long the part being filled takes, or 0 while nothing is held. */
  const [filling, setFilling] = useState(0);
  const [stuck, setStuck] = useState(false);
  const byHand = useRef(false);
  const latest = useRef({ begin, onDone, onTrouble });
  latest.current = { begin, onDone, onTrouble };

  useEffect(() => {
    let off = false;
    let frame = 0;
    let stream: MediaStream | null = null;
    let tracker: FaceTracker | null = null;
    let restart = () => {};

    void (async () => {
      const el = video.current!;
      // Fetched while the browser asks about the camera. The check works without it, only less smoothly.
      const loading = import('@/lib/studio/face-tracker').then(m => m.createFaceTracker()).catch(() => null);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
        if (off) return stream.getTracks().forEach(track => track.stop());
        el.srcObject = stream;
        await el.play();
      } catch (error) {
        void loading.then(late => late?.close());
        stream?.getTracks().forEach(track => track.stop());
        if (!off) latest.current.onTrouble(troubleOf(error));
        return;
      }
      const [asked, ready] = await Promise.all([
        latest.current.begin().catch(() => null),
        Promise.race([loading, new Promise<null>(resolve => setTimeout(resolve, 6_000, null))]),
      ]);
      tracker = ready;
      if (!tracker) void loading.then(late => late?.close());
      if (off) return tracker?.close();
      // The parent has already said what is wrong.
      if (!asked) return;
      setMoves(asked);
      setReady(true);

      const photos: Blob[] = [];
      const light = document.createElement('canvas');
      light.width = light.height = 24;
      const lightCtx = light.getContext('2d', { willReadFrequently: true });
      let rest: FaceShape | null = null;
      const openedAt = performance.now();
      let since = openedAt;
      let held = 0;
      let taking = false;
      let dark = false;
      let lightAt = 0;
      let saidAt = 0;

      // The tab was away: that time doesn't count as trying.
      restart = () => { if (!document.hidden) { since = performance.now(); held = 0; } };
      document.addEventListener('visibilitychange', restart);

      const say = (next: Advice, now: number) => {
        if (now - saidAt < LINE_MS) return;
        saidAt = now;
        setAdvice(next);
      };

      const tick = async () => {
        if (off || taking) return;
        frame = requestAnimationFrame(() => void tick());
        if (!el.videoWidth) return;
        const now = performance.now();
        const move = photos.length ? asked[photos.length - 1] : null;
        const faces = tracker?.detect(el, now) ?? [];
        const place = tracker ? placing(faces) : 'ok';

        if (move === null && lightCtx && now - lightAt > 400) {
          lightAt = now;
          lightCtx.drawImage(el, 0, 0, 24, 24);
          dark = tooDark(lightCtx.getImageData(0, 0, 24, 24).data);
        }
        const waitForLight = move === null && dark && now - openedAt < DARK_MS;

        const timed = !tracker || (move !== null && (move === 'raise_hand' || !rest));
        if (timed && waitForLight) since = now;
        const waited = now - since;
        const posed = !timed && !waitForLight && (move === null ? place === 'ok' : faces.length === 1 && making(move, shapeOf(faces[0]), rest!));
        held = posed ? held || now : 0;
        setFilling(posed ? HOLD_MS : timed && !waitForLight ? TIMED_MS : 0);
        say(move === null ? (dark ? 'dark' : place) : waited > TIP_MS && !posed && !timed ? 'tip' : 'ok', now);
        if (move === null && tracker && waited > STUCK_MS) setStuck(true);

        const take = byHand.current || (held && now - held > HOLD_MS) || (timed && !waitForLight && waited > TIMED_MS) || (move !== null && waited > GIVE_UP_MS);
        if (!take) return;

        taking = true;
        byHand.current = false;
        cancelAnimationFrame(frame);
        try {
          if (move === null && faces.length === 1) rest = shapeOf(faces[0]);
          photos.push(await snap(el));
        } catch {
          if (!off) latest.current.onTrouble('busy');
          return;
        }
        if (off) return;
        // Heard and felt, for the moves where nobody is looking at the screen.
        navigator.vibrate?.(12);
        playFollowBackChime();
        setStep(photos.length);
        setFilling(0);
        setStuck(false);
        setAdvice('ok');
        if (photos.length === 3) return latest.current.onDone({ front: photos[0], first: photos[1], second: photos[2] });
        since = performance.now();
        held = 0;
        taking = false;
        frame = requestAnimationFrame(() => void tick());
      };
      void tick();
    })();

    return () => {
      off = true;
      document.removeEventListener('visibilitychange', restart);
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(track => track.stop());
      tracker?.close();
    };
  }, []);

  const words: Record<AgeMove, string> = {
    smile: t('ageCheck.moveSmile', 'Smile and show your teeth'),
    open_mouth: t('ageCheck.moveMouth', 'Open your mouth wide'),
    close_eyes: t('ageCheck.moveEyesHold', 'Close both eyes for two seconds'),
    look_up: t('ageCheck.moveUp', 'Tip your head back and look up'),
    raise_hand: t('ageCheck.moveHand', 'Hold an open hand next to your face'),
  };
  const places: Record<Advice, string> = {
    ok: t('ageCheck.lookStraight', 'Look straight at the camera'),
    none: t('ageCheck.findFace', 'Put your face in the circle'),
    many: t('ageCheck.onlyYou', 'Only one person can be in the picture'),
    far: t('ageCheck.closer', 'Come a little closer'),
    close: t('ageCheck.back', 'Move back a little'),
    side: t('ageCheck.middle', 'Move your face to the middle'),
    dark: t('ageCheck.tooDark', 'It is too dark. Turn on a light or face a window.'),
    tip: '',
  };
  const line = !ready || !moves
    ? t('ageCheck.cameraStarting', 'Starting your camera')
    : step === 0 ? places[advice] : step < 3 ? words[moves[step - 1]] : t('ageCheck.checking', 'Checking');

  return (
    <div className="flex flex-col items-center gap-5 pb-2 pt-5" data-face-camera>
      <FaceRing step={step} filling={filling} scanning={ready && step < 3}>
        <video ref={video} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
      </FaceRing>
      {/* Two lines tall from the start, so advice never moves the buttons. */}
      <div className="flex min-h-12 flex-col items-center gap-0.5 text-center">
        <p key={line} role="status" aria-live="polite" className="face-camera-line text-base font-semibold text-foreground">{line}</p>
        {advice === 'tip' && step > 0 && step < 3 && <p className="face-camera-line text-sm text-muted-foreground">{t('ageCheck.moveTip', 'Hold it a little longer')}</p>}
      </div>
      {stuck && step === 0 && (
        <Button size="lg" className="w-full rounded-[10px]" onClick={() => { byHand.current = true; }}>{t('ageCheck.takeNow', 'Take the photo now')}</Button>
      )}
    </div>
  );
}

/** The round picture with its ring. Also shown, with the first photo in it, while the server looks. */
export function FaceRing({ step, filling = 0, scanning, children }: { step: number; filling?: number; scanning: boolean; children: ReactNode }) {
  return (
    <div className="face-camera relative aspect-square w-[min(72vw,280px)]">
      <div className="absolute inset-[10px] overflow-hidden rounded-full bg-black">{children}</div>
      <div aria-hidden className="face-camera-scan absolute inset-[10px] overflow-hidden rounded-full" data-on={scanning || undefined} />
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        {[0, 1, 2].map(part => {
          const held = step === part && filling > 0;
          const on = step > part || held;
          return (
            <g key={part} transform={`rotate(${part * 120 + 4} 50 50)`}>
              <circle cx="50" cy="50" r="48.5" pathLength={360} strokeDasharray="112 360" className="face-camera-track" />
              <circle cx="50" cy="50" r="48.5" pathLength={360} strokeDasharray="112 360" strokeDashoffset={on ? 0 : 112} data-on={on || undefined} style={held ? { transitionDuration: `${filling}ms`, transitionTimingFunction: 'linear' } : undefined} className="face-camera-fill" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
