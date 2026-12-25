/**
 * Draws the studio layer (widgets, cards, extra sources) over the live picture
 * off the page's thread. The picture arrives straight from the capture, and
 * the layer is whatever the page last painted, so a busy or hidden page can
 * only make a widget late. It can never hold back the video itself.
 */
import { coverSource, outputSize } from './frame-fit';

export type MixerMessage =
  | { type: 'start'; writable: WritableStream<VideoFrame>; fps: number; width: number; height: number }
  | { type: 'base'; id: number; readable: ReadableStream<VideoFrame> | null; width: number; height: number }
  | { type: 'layer'; bitmap: ImageBitmap | null };

/** A still picture is sent again this often, so viewers never wait on a silent track. */
const STILL_GAP_MS = 200;
const STATS_EVERY_MS = 5000;
/** How long a picture that is just starting is waited for before black goes out. */
const FIRST_PICTURE_MS = 1000;

let canvas: OffscreenCanvas;
let ctx: OffscreenCanvasRenderingContext2D;
let writer: WritableStreamDefaultWriter<VideoFrame>;
let interval = 33;

let baseId = 0;
let reader: ReadableStreamDefaultReader<VideoFrame> | null = null;
let picture: VideoFrame | null = null;
let layer: ImageBitmap | null = null;
let layerChanged = false;
let baseOpenedAt = 0;

let writing = false;
let lastSentAt = 0;
let lastTimestamp = 0;
let stats = { captured: 0, sent: 0, repeats: 0, writeMs: 0, writeMaxMs: 0 };
let statsSince = performance.now();

function resize(width: number, height: number) {
  const next = outputSize(width, height);
  if (canvas.width === next.width && canvas.height === next.height) return;
  canvas.width = next.width;
  canvas.height = next.height;
  self.postMessage({ type: 'size', ...next });
}

function send(repeat: boolean) {
  // A frame still being handed over: the next one carries the newer picture.
  if (writing) return;
  if (!picture && reader && performance.now() - baseOpenedAt < FIRST_PICTURE_MS) return;
  const { width, height } = canvas;
  if (picture) {
    const { sx, sy, sw, sh } = coverSource(picture.displayWidth, picture.displayHeight, width, height);
    ctx.drawImage(picture, sx, sy, sw, sh, 0, 0, width, height);
  } else {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
  }
  if (layer) ctx.drawImage(layer, 0, 0, width, height);
  layerChanged = false;

  const startedAt = performance.now();
  lastTimestamp = Math.max(lastTimestamp + 1, Math.round(startedAt * 1000));
  const frame = new VideoFrame(canvas, { timestamp: lastTimestamp, alpha: 'discard' });
  lastSentAt = startedAt;
  writing = true;
  if (repeat) stats.repeats++;
  void writer.write(frame).then(
    () => {
      const took = performance.now() - startedAt;
      stats.sent++;
      stats.writeMs += took;
      stats.writeMaxMs = Math.max(stats.writeMaxMs, took);
      writing = false;
    },
    () => self.postMessage({ type: 'closed' }),
  ).finally(() => frame.close());
}

async function readBase(id: number, source: ReadableStreamDefaultReader<VideoFrame>) {
  try {
    while (id === baseId) {
      const { done, value } = await source.read();
      if (done) break;
      if (id !== baseId) {
        value.close();
        break;
      }
      stats.captured++;
      picture?.close();
      picture = value;
      resize(value.displayWidth, value.displayHeight);
      // A 60 fps capture is thinned to the output rate here. The slack absorbs
      // delivery jitter, so a 30 fps capture loses nothing.
      if (performance.now() - lastSentAt >= interval * 0.6) send(false);
    }
  } catch {
    /* the capture ended or was swapped: its last picture stays up */
  }
}

function report(now: number) {
  const seconds = (now - statsSince) / 1000;
  self.postMessage({
    type: 'stats',
    inFps: Math.round((stats.captured / seconds) * 10) / 10,
    outFps: Math.round((stats.sent / seconds) * 10) / 10,
    repeats: stats.repeats,
    avgWriteMs: stats.sent ? Math.round(stats.writeMs / stats.sent) : 0,
    maxWriteMs: Math.round(stats.writeMaxMs),
  });
  stats = { captured: 0, sent: 0, repeats: 0, writeMs: 0, writeMaxMs: 0 };
  statsSince = now;
}

function tick() {
  const now = performance.now();
  if (now - statsSince >= STATS_EVERY_MS) report(now);
  const quietFor = now - lastSentAt;
  // An animated widget keeps moving over a still picture.
  if (quietFor >= STILL_GAP_MS || (layerChanged && quietFor >= interval * 1.5)) send(true);
}

self.onmessage = ({ data }: MessageEvent<MixerMessage>) => {
  if (data.type === 'start') {
    canvas = new OffscreenCanvas(data.width, data.height);
    // Kept in ordinary memory: the encoder drops most frames that live on the
    // graphics card, which is where a game leaves it no room to fetch them.
    const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D is unavailable in this worker');
    ctx = context;
    writer = data.writable.getWriter();
    interval = 1000 / data.fps;
    setInterval(tick, interval);
  } else if (data.type === 'base') {
    baseId = data.id;
    baseOpenedAt = performance.now();
    void reader?.cancel().catch(() => undefined);
    reader = data.readable?.getReader() ?? null;
    if (!reader) {
      picture?.close();
      picture = null;
    } else {
      if (data.width && data.height) resize(data.width, data.height);
      void readBase(data.id, reader);
    }
  } else {
    layer?.close();
    layer = data.bitmap;
    layerChanged = true;
    // The page paints the next layer only once this one is in, so a slow
    // machine paints fewer layers instead of queueing them up.
    self.postMessage({ type: 'layer' });
  }
};
