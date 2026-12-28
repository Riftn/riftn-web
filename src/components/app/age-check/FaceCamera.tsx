import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AgeMove } from '@/lib/api/dehub/age-check';
import { framed, making, shapeOf, type FaceShape } from '@/lib/age-check/moves';
import type { FaceTracker } from '@/lib/studio/face-tracker';
import './face-camera.css';

export type FacePhotos = { front: Blob; first: Blob; second: Blob };

interface FaceCameraProps {
  moves: AgeMove[];
  onDone: (photos: FacePhotos) => void;
  /** No camera here, or it was refused. */
  onNoCamera: () => void;
}

const SIDE = 768;
/** How long a pose is held before the photo. */
const HOLD_MS = 450;
/** Without the tracker, or for a raised hand, the photo is taken on a timer. */
const TIMED_MS = 3_000;
/** Nobody gets stuck: after this the photo is taken and the server decides. */
const GIVE_UP_MS = 9_000;

function snap(video: HTMLVideoElement): Promise<Blob> {
  const side = Math.min(video.videoWidth, video.videoHeight);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(side, SIDE);
  canvas.getContext('2d')!.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('No photo'))), 'image/jpeg', 0.9));
}

/**
 * The camera in a circle with a ring in three parts, one per photo: look
 * straight ahead, then two moves. Each part fills as its photo is taken.
 */
export function FaceCamera({ moves, onDone, onNoCamera }: FaceCameraProps) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [seen, setSeen] = useState(false);
  const done = useRef(onDone);
  const noCamera = useRef(onNoCamera);
  done.current = onDone;
  noCamera.current = onNoCamera;

  useEffect(() => {
    let off = false;
    let frame = 0;
    let stream: MediaStream | null = null;
    let tracker: FaceTracker | null = null;

    void (async () => {
      const el = video.current!;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
        if (off) return stream.getTracks().forEach(track => track.stop());
        el.srcObject = stream;
        await el.play();
      } catch {
        if (!off) noCamera.current();
        return;
      }
      setReady(true);
      // The check works without it, only less smoothly.
      const loading = import('@/lib/studio/face-tracker').then(m => m.createFaceTracker()).catch(() => null);
      tracker = await Promise.race([loading, new Promise<null>(resolve => setTimeout(resolve, 6_000, null))]);
      if (off) return tracker?.close();
      if (!tracker) void loading.then(late => late?.close());

      const photos: Blob[] = [];
      let rest: FaceShape | null = null;
      let since = performance.now();
      let held = 0;
      let taking = false;

      const tick = async () => {
        if (off || taking) return;
        frame = requestAnimationFrame(() => void tick());
        if (!el.videoWidth) return;
        const now = performance.now();
        const move = photos.length ? moves[photos.length - 1] : null;
        const faces = tracker?.detect(el, now) ?? [];
        const inFrame = !tracker || framed(faces);
        setSeen(tracker ? faces.length === 1 : true);

        const timed = !tracker || move === 'raise_hand';
        const posed = !timed && (move === null ? inFrame : !!rest && faces.length === 1 && making(move, shapeOf(faces[0]), rest));
        held = posed ? held || now : 0;
        const take = (held && now - held > HOLD_MS) || (timed && now - since > TIMED_MS) || (move !== null && now - since > GIVE_UP_MS);
        if (!take) return;

        taking = true;
        cancelAnimationFrame(frame);
        try {
          if (move === null && faces.length === 1) rest = shapeOf(faces[0]);
          photos.push(await snap(el));
        } catch {
          if (!off) noCamera.current();
          return;
        }
        if (off) return;
        navigator.vibrate?.(12);
        setStep(photos.length);
        if (photos.length === 3) return done.current({ front: photos[0], first: photos[1], second: photos[2] });
        since = performance.now();
        held = 0;
        taking = false;
        frame = requestAnimationFrame(() => void tick());
      };
      void tick();
    })();

    return () => {
      off = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(track => track.stop());
      tracker?.close();
    };
  }, [moves]);

  const words: Record<AgeMove, string> = {
    smile: t('ageCheck.moveSmile', 'Smile and show your teeth'),
    open_mouth: t('ageCheck.moveMouth', 'Open your mouth wide'),
    close_eyes: t('ageCheck.moveEyes', 'Close both eyes'),
    look_up: t('ageCheck.moveUp', 'Tip your head back and look up'),
    raise_hand: t('ageCheck.moveHand', 'Hold an open hand next to your face'),
  };
  const line = !ready
    ? t('ageCheck.cameraStarting', 'Starting your camera')
    : step === 0
      ? seen ? t('ageCheck.lookStraight', 'Look straight at the camera') : t('ageCheck.findFace', 'Put your face in the circle')
      : step < 3 ? words[moves[step - 1]] : t('ageCheck.checking', 'Checking');

  return (
    <div className="flex flex-col items-center gap-5 pb-2 pt-5" data-face-camera>
      <div className="face-camera relative aspect-square w-[min(72vw,280px)]">
        <video ref={video} playsInline muted className="absolute inset-[10px] h-[calc(100%-20px)] w-[calc(100%-20px)] -scale-x-100 rounded-full bg-black object-cover" />
        <div aria-hidden className="face-camera-scan absolute inset-[10px] overflow-hidden rounded-full" data-on={(ready && step < 3) || undefined} />
        <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          {[0, 1, 2].map(part => (
            <g key={part} transform={`rotate(${part * 120 + 4} 50 50)`}>
              <circle cx="50" cy="50" r="48.5" pathLength={360} strokeDasharray="112 360" className="face-camera-track" />
              <circle cx="50" cy="50" r="48.5" pathLength={360} strokeDasharray="112 360" strokeDashoffset={step > part ? 0 : 112} data-on={step > part || undefined} className="face-camera-fill" />
            </g>
          ))}
        </svg>
      </div>
      <p key={line} role="status" aria-live="polite" className="face-camera-line min-h-6 text-center text-base font-semibold text-foreground">{line}</p>
    </div>
  );
}
