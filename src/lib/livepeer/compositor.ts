/**
 * Camera bubble compositor
 * ========================
 * Draws a screen share and a webcam into one canvas — the game-stream layout —
 * and hands back the canvas's own MediaStreamTrack, which the WHIP session
 * publishes in place of the bare screen track.
 *
 * WebRTC sends one video track per sender, so "screen AND camera" has to be
 * composited client-side; there is no second track to add without a
 * renegotiation and a player that knows what to do with it.
 *
 * The inputs are borrowed, never owned: `stop()` retires the canvas track and
 * the draw loop and leaves the screen and camera tracks running, because the
 * broadcaster still needs the screen track the moment the bubble is switched
 * off. Whoever captured them stops them.
 */

import { createLogger } from '@/lib/logger';
import { outputSize } from '@/lib/studio/frame-fit';
import { gapFiller, startFrameClock } from '@/lib/studio/frame-clock';
import { openProgramMixer } from '@/lib/studio/program-mixer';
import { openCanvasOutput, openFrameSource, type FrameSource } from './track-frames';

const logger = createLogger('Compositor');

export type BubbleCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export const BUBBLE_CORNERS: BubbleCorner[] = [
  'bottom-right',
  'bottom-left',
  'top-left',
  'top-right',
];

export interface CameraBubble {
  /** The composited track to publish. */
  track: MediaStreamTrack;
  setCorner: (corner: BubbleCorner) => void;
  /** Retires the canvas track and the draw loop. Inputs are left running. */
  stop: () => void;
}

export interface ComposeOptions {
  /** Fills the frame. */
  screen: MediaStreamTrack;
  /** Drawn as a circle in one corner. */
  camera: MediaStreamTrack;
  corner?: BubbleCorner;
}

/** Ceiling on the composited canvas; a 4K share would cost more CPU than it's worth. */
const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1080;
const FRAME_RATE = 30;

/** Bubble geometry, as fractions of the canvas width. */
const BUBBLE_DIAMETER = 0.22;
const BUBBLE_MARGIN = 0.025;
const MIN_BUBBLE_PX = 96;

/** Fits `source` into a square using cover semantics, returning the crop rect. */
function coverCrop(sourceWidth: number, sourceHeight: number) {
  const side = Math.min(sourceWidth, sourceHeight);
  return {
    sx: (sourceWidth - side) / 2,
    sy: (sourceHeight - side) / 2,
    size: side,
  };
}

type AnyContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The webcam circle, in its corner of a frame this size. */
function drawBubble(ctx: AnyContext, cameraIn: FrameSource, corner: BubbleCorner, width: number, height: number) {
  const cameraImage = cameraIn.image();
  const cam = cameraIn.size();
  if (!cameraImage || !(cam.w > 0) || !(cam.h > 0)) return;
  const diameter = Math.max(MIN_BUBBLE_PX, Math.round(width * BUBBLE_DIAMETER));
  const margin = Math.round(width * BUBBLE_MARGIN);
  const x = corner.endsWith('right') ? width - diameter - margin : margin;
  const y = corner.startsWith('bottom') ? height - diameter - margin : margin;
  const { sx, sy, size } = coverCrop(cam.w, cam.h);

  ctx.save();
  ctx.beginPath();
  ctx.arc(x + diameter / 2, y + diameter / 2, diameter / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  // Not mirrored: the preview shows the composite, so the creator sees
  // exactly what viewers see rather than a self-view that lies.
  ctx.drawImage(cameraImage, sx, sy, size, size, x, y, diameter, diameter);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(x + diameter / 2, y + diameter / 2, diameter / 2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(2, Math.round(diameter * 0.02));
  ctx.stroke();
}

/**
 * The bubble as a layer over the share, mixed in a worker: a busy or hidden
 * page can only slow the webcam circle, never the game behind it. Null where
 * the browser cannot, and the page draws both.
 */
async function mixCameraBubble({ screen, camera, corner = 'bottom-right' }: ComposeOptions): Promise<CameraBubble | null> {
  const settings = screen.getSettings?.() ?? {};
  let failed = false;
  const mixer = openProgramMixer(FRAME_RATE, outputSize(settings.width ?? 0, settings.height ?? 0), () => {
    failed = true;
    logger.warn('Camera bubble mixer stopped');
  });
  if (!mixer) return null;
  let cameraIn: FrameSource | null = null;
  try {
    mixer.setBase(screen);
    cameraIn = openFrameSource(camera);
    await cameraIn.ready(3000);
    if (failed) throw new Error('The mixer stopped while starting');
  } catch (error) {
    logger.warn('Camera bubble mixer unavailable; drawing on the page', error);
    cameraIn?.stop();
    mixer.stop();
    return null;
  }

  const input = cameraIn;
  let activeCorner = corner;
  const drawLayer = () => {
    if (mixer.busy()) return;
    mixer.paintLayer((ctx, width, height) => drawBubble(ctx, input, activeCorner, width, height));
  };
  drawLayer();
  const stopClock = startFrameClock(FRAME_RATE, drawLayer);
  logger.info('Camera bubble composited', { ...mixer.size(), pump: 'mixer' });

  return {
    track: mixer.track,
    setCorner: (next) => {
      activeCorner = next;
      drawLayer();
    },
    stop: () => {
      stopClock();
      mixer.stop();
      input.stop();
    },
  };
}

export async function composeCameraBubble(options: ComposeOptions): Promise<CameraBubble> {
  const mixed = await mixCameraBubble(options);
  if (mixed) return mixed;
  const { screen, camera, corner = 'bottom-right' } = options;
  // Read frame by frame where the browser allows: hidden <video> elements stop
  // updating once the creator is looking at the shared window instead of Riftn.
  const screenIn = openFrameSource(screen);
  const cameraIn = openFrameSource(camera);
  await Promise.all([screenIn.ready(3000), cameraIn.ready(3000)]);

  const settings = screen.getSettings?.() ?? {};
  const sourceWidth = settings.width || screenIn.size().w || 1280;
  const sourceHeight = settings.height || screenIn.size().h || 720;
  const scale = Math.min(MAX_WIDTH / sourceWidth, MAX_HEIGHT / sourceHeight, 1);

  const canvas = document.createElement('canvas');
  // Even dimensions: H.264 chroma subsampling needs them, and an odd width
  // makes some encoders silently pad or refuse the frame.
  canvas.width = Math.round((sourceWidth * scale) / 2) * 2;
  canvas.height = Math.round((sourceHeight * scale) / 2) * 2;

  // alpha:false lets the compositor skip blending — measurably cheaper at
  // 1080p30, and nothing here is transparent.
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    screenIn.stop();
    cameraIn.stop();
    throw new Error('Canvas 2D is unavailable, so the camera bubble cannot be composited.');
  }

  let activeCorner = corner;
  let stopped = false;
  const output = openCanvasOutput(canvas, FRAME_RATE);

  const drawFrame = () => {
    if (stopped) return;
    const { width, height } = canvas;

    const screenImage = screenIn.image();
    if (screenImage) {
      ctx.drawImage(screenImage, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
    }

    drawBubble(ctx, cameraIn, activeCorner, width, height);
    output.push();
  };

  /**
   * Frame pump. With frame-by-frame input every new screen frame draws one
   * composite, in the foreground or not. The worker clock fills the gaps (a
   * still screen while the camera moves) and is the whole pump on browsers
   * that only have the element path, where the timers are what keep a
   * background tab moving.
   */
  const filler = gapFiller(FRAME_RATE, drawFrame);
  if (screenIn.frameDriven) screenIn.onFrame(filler.draw);
  const stopClock = startFrameClock(FRAME_RATE, screenIn.frameDriven ? filler.fill : drawFrame);

  drawFrame();
  const track = output.track;

  logger.info('Camera bubble composited', {
    width: canvas.width,
    height: canvas.height,
    pump: screenIn.frameDriven ? 'frames' : 'clock',
  });

  return {
    track,
    setCorner: (next: BubbleCorner) => {
      activeCorner = next;
      drawFrame();
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      stopClock();
      output.stop();
      // The tracks being read belong to the caller and keep running.
      screenIn.stop();
      cameraIn.stop();
    },
  };
}
