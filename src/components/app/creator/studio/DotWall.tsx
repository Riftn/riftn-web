import { memo, useEffect, useRef } from 'react';
import { DOT_WALL_SETTLE } from '@/lib/creator/dot-wall-shader';
import { dropWallPicture, paintDotWall, rgb, wallPicture, type Rgb, type WallPicture } from '@/lib/creator/dotWall';
import { pixelPalette, type PaintPalette } from '@/lib/creator/paintPalette';

export const WALL_GROUND = { dark: '#0a0b0d', light: '#f6f5f2' } as const;

/** One look at the waves for people who asked for less motion. */
const STILL_AT = 9;
/** A wait is long, so it runs at half the frames. The picture's arrival gets them all. */
const WAITING_FRAME_MS = 32;
const PALETTE_MS = 700;

const lessMotion = () => document.documentElement.classList.contains('reduce-motion') || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

interface Drawable {
  image: CanvasImageSource;
  width: number;
  height: number;
}

async function loadImage(url: string): Promise<Drawable> {
  try {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return { image, width: image.naturalWidth, height: image.naturalHeight };
  } catch {
    // A copy cached by a plain <img> carries no permission to be drawn. Ask for a new one.
    const answer = await fetch(url, { cache: 'reload' });
    if (!answer.ok) throw new Error('picture');
    const image = await createImageBitmap(await answer.blob());
    return { image, width: image.width, height: image.height };
  }
}

function firstFrame(url: string): Promise<Drawable> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const late = window.setTimeout(() => reject(new Error('slow video')), 6000);
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onloadeddata = () => {
      window.clearTimeout(late);
      resolve({ image: video, width: video.videoWidth, height: video.videoHeight });
    };
    video.onerror = () => {
      window.clearTimeout(late);
      reject(new Error('video'));
    };
    video.src = url;
  });
}

interface DotWallProps {
  width: number;
  height: number;
  /** Where this wall starts on the stage. */
  left: number;
  top: number;
  /** When the stage opened (performance.now()), so every wall on it is in step. */
  since: number;
  palette: PaintPalette;
  /** The picture being worked from. Its colours take over from the palette's. */
  reference?: string;
  light: boolean;
  /** What came back. The wall turns into it. */
  result: { kind: 'image' | 'video'; url: string } | null;
  /** Finished with no picture to show, or failed: the waves stop. */
  stopped: boolean;
  /** The result can go on top. `painted` is false when it never came through the dots. */
  onSettled: (painted: boolean, ratio: number | null) => void;
}

/**
 * The dots themselves. Under the canvas lies a still version in plain CSS, seen
 * only where WebGL is not to be had.
 */
export const DotWall = memo(function DotWall(props: DotWallProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const now = useRef(props);
  now.current = props;
  const { width, height, light, palette, reference, result, stopped } = props;
  const wake = useRef<() => void>(() => {});
  const colours = useRef<{ from: readonly Rgb[]; to: readonly Rgb[]; at: number }>();
  colours.current ??= { from: palette.map(rgb), to: palette.map(rgb), at: 0 };
  const arrival = useRef<{ drawable: Drawable; picture: WallPicture | null; size: string; at: number | null } | null>(null);
  const settled = useRef(false);

  useEffect(() => {
    if (!reference) return;
    let live = true;
    loadImage(reference)
      .then(({ image }) => {
        const small = document.createElement('canvas');
        small.width = small.height = 28;
        const to = small.getContext('2d', { willReadFrequently: true })!;
        to.drawImage(image, 0, 0, 28, 28);
        const lent = pixelPalette(to.getImageData(0, 0, 28, 28).data);
        if (!live || !lent) return;
        colours.current = { from: colours.current!.to, to: lent.map(rgb), at: performance.now() };
        wake.current();
      })
      // The words' own colours stay.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [reference]);

  const [kind, url] = [result?.kind, result?.url];
  useEffect(() => {
    if (!url) return;
    let live = true;
    (kind === 'video' ? firstFrame(url) : loadImage(url))
      .then((drawable) => {
        if (!live) return;
        if (lessMotion()) {
          settled.current = true;
          now.current.onSettled(false, drawable.width / drawable.height);
          return;
        }
        arrival.current = { drawable, picture: null, size: '', at: null };
        wake.current();
      })
      .catch(() => {
        if (!live) return;
        settled.current = true;
        now.current.onSettled(false, null);
      });
    return () => {
      live = false;
    };
  }, [kind, url]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const target = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !target) return;
    let frame = 0;
    let last = 0;
    let seen = true;
    // One miss is a lost canvas, which comes back. More is a browser that can't.
    let misses = 0;

    const paint = (time: number) => {
      frame = 0;
      const p = now.current;
      if (!p.width || !p.height) return;
      const came = arrival.current;
      const still = lessMotion();
      if (!came && !still && time - last < WAITING_FRAME_MS - 4) {
        next();
        return;
      }
      last = time;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [Math.round(p.width * density), Math.round(p.height * density)];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (came && came.size !== `${w}x${h}`) {
        dropWallPicture(came.picture);
        came.picture = wallPicture(came.drawable.image, came.drawable.width, came.drawable.height, w, h);
        came.size = `${w}x${h}`;
      }
      if (came) came.at ??= time;
      const since = came ? (time - came.at!) / 1000 : 0;
      const mix = colours.current!.at ? Math.min(1, (time - colours.current!.at) / PALETTE_MS) : 1;
      const painted = paintDotWall(target, {
        width: w,
        height: h,
        dot: Math.round((p.width < 700 ? 11 : 14) * density),
        at: [p.left * density, p.top * density],
        density,
        ground: rgb(p.light ? WALL_GROUND.light : WALL_GROUND.dark),
        palette: colours.current!.to.map((to, n) => to.map((part, i) => colours.current!.from[n][i] + (part - colours.current!.from[n][i]) * mix) as unknown as Rgb),
        light: p.light,
        seconds: still ? STILL_AT : Math.max(0, time - p.since) / 1000,
        picture: came?.picture ?? null,
        arrived: settled.current ? 99 : since,
      });
      canvas.style.opacity = painted ? '1' : '0';
      if (!painted) {
        if (++misses < 3) {
          next();
          return;
        }
        if (came && !settled.current) {
          settled.current = true;
          p.onSettled(false, came.drawable.width / came.drawable.height);
        }
        return;
      }
      misses = 0;
      if (came && !settled.current && since >= DOT_WALL_SETTLE) {
        settled.current = true;
        p.onSettled(true, came.drawable.width / came.drawable.height);
      }
      if (settled.current || (still && mix === 1) || (p.stopped && !p.result)) return;
      next();
    };
    const next = () => {
      if (!frame && seen && !document.hidden) frame = requestAnimationFrame(paint);
    };
    wake.current = next;
    next();

    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      next();
    });
    watch.observe(canvas);
    document.addEventListener('visibilitychange', next);
    return () => {
      watch.disconnect();
      document.removeEventListener('visibilitychange', next);
      cancelAnimationFrame(frame);
      wake.current = () => {};
      dropWallPicture(arrival.current?.picture ?? null);
      if (arrival.current) arrival.current.size = '';
    };
  }, []);

  useEffect(() => wake.current(), [width, height, light, stopped]);

  return (
    <>
      <span data-cr-dots-still aria-hidden="true" style={{ backgroundImage: `radial-gradient(circle, transparent 4px, ${light ? WALL_GROUND.light : WALL_GROUND.dark} 4.6px), linear-gradient(115deg, ${palette.join(', ')})` }} />
      <canvas ref={canvasRef} aria-hidden="true" style={{ width, height }} className="absolute left-0 top-0 opacity-0" />
    </>
  );
});
