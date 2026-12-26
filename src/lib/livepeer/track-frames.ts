/**
 * Frames in and out of a broadcast canvas without the page's rendering.
 *
 * A canvas composite (camera bubble, studio program) used to read its inputs
 * through hidden <video> elements and publish with canvas.captureStream().
 * Both hang off the page's rendering: once the creator switches to the tab,
 * window or game they are sharing, Chrome stops updating a hidden page's
 * video elements and capture, and viewers get a frozen or stuttering picture
 * until the creator comes back to Riftn.
 *
 * MediaStreamTrackProcessor hands over each captured frame as it arrives and
 * MediaStreamTrackGenerator takes frames we push, so neither depends on the
 * page being on screen. Browsers without them keep the old element path.
 */
import { tuneDisplayTrack } from './display-capture';

type FrameProcessor = new (options: { track: MediaStreamTrack; maxBufferSize?: number }) => {
  readable: ReadableStream<VideoFrame>;
};
type FrameGenerator = new (options: { kind: 'video' }) => MediaStreamTrack & {
  writable: WritableStream<VideoFrame>;
};

function breakoutBox() {
  const g = globalThis as typeof globalThis & {
    MediaStreamTrackProcessor?: FrameProcessor;
    MediaStreamTrackGenerator?: FrameGenerator;
  };
  return {
    Processor: typeof g.VideoFrame === 'function' ? g.MediaStreamTrackProcessor : undefined,
    Generator: typeof g.VideoFrame === 'function' ? g.MediaStreamTrackGenerator : undefined,
  };
}

/** A live input for drawImage: the newest frame of a track. */
export interface FrameSource {
  /** What to draw right now, or null before the first frame. */
  image: () => CanvasImageSource | null;
  /** Pixel size of that image, 0x0 before the first frame. */
  size: () => { w: number; h: number };
  /** Called on every new frame (frame-driven sources only). */
  onFrame: (listener: (() => void) | null) => void;
  /** Resolves on the first frame, or after `ms` regardless. */
  ready: (ms: number) => Promise<void>;
  /** True when frames arrive without the page rendering. */
  frameDriven: boolean;
  /** Leaves the track itself running. */
  stop: () => void;
}

function elementSource(track: MediaStreamTrack): FrameSource {
  const video = document.createElement('video');
  video.srcObject = new MediaStream([track]);
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  void video.play().catch(() => undefined);
  return {
    image: () => (video.readyState >= 2 && video.videoWidth ? video : null),
    size: () => ({ w: video.videoWidth, h: video.videoHeight }),
    onFrame: () => undefined,
    ready: (ms) =>
      new Promise<void>((resolve) => {
        if (video.readyState >= 2) return resolve();
        const done = () => resolve();
        video.addEventListener('loadeddata', done, { once: true });
        setTimeout(done, ms);
      }),
    frameDriven: false,
    stop: () => {
      video.srcObject = null;
    },
  };
}

/** Reads `track` frame by frame where the browser allows, else via a <video>. */
export function openFrameSource(track: MediaStreamTrack): FrameSource {
  const { Processor } = breakoutBox();
  if (!Processor) return elementSource(track);

  let reader: ReadableStreamDefaultReader<VideoFrame>;
  try {
    reader = new Processor({ track, maxBufferSize: 1 }).readable.getReader();
  } catch {
    return elementSource(track);
  }

  let latest: VideoFrame | null = null;
  let stopped = false;
  let listener: (() => void) | null = null;
  const waiters: Array<() => void> = [];

  void (async () => {
    try {
      while (!stopped) {
        const { done, value } = await reader.read();
        if (done) break;
        if (stopped) {
          value.close();
          break;
        }
        latest?.close();
        latest = value;
        waiters.splice(0).forEach((resolve) => resolve());
        listener?.();
      }
    } catch {
      /* the track ended or the reader was cancelled */
    }
  })();

  return {
    image: () => latest,
    size: () => (latest ? { w: latest.displayWidth, h: latest.displayHeight } : { w: 0, h: 0 }),
    onFrame: (next) => {
      listener = next;
    },
    ready: (ms) =>
      new Promise<void>((resolve) => {
        if (latest) return resolve();
        waiters.push(resolve);
        setTimeout(resolve, ms);
      }),
    frameDriven: true,
    stop: () => {
      if (stopped) return;
      stopped = true;
      listener = null;
      void reader.cancel().catch(() => undefined);
      latest?.close();
      latest = null;
    },
  };
}

/** The published track of a canvas, fed one frame per `push()`. */
export interface CanvasOutput {
  track: MediaStreamTrack;
  /** The canvas stream, for a local preview. */
  stream: MediaStream;
  /** Send what is on the canvas now. */
  push: () => void;
  stop: () => void;
}

/**
 * Frames are pushed by the caller after each draw, so the output keeps its
 * rate in a background tab. Without a generator the browser's own canvas
 * capture is used, as before.
 */
export function openCanvasOutput(canvas: HTMLCanvasElement, fps: number): CanvasOutput {
  const { Generator } = breakoutBox();
  if (Generator) {
    try {
      const track = new Generator({ kind: 'video' });
      const writer = track.writable.getWriter();
      tuneDisplayTrack(track);
      let writing = false;
      let lastTimestamp = 0;
      let failed = false;
      return {
        track,
        stream: new MediaStream([track]),
        push: () => {
          // A frame still being handed over: this one is skipped, the next
          // draw carries the newer picture anyway.
          if (writing || failed || !canvas.width || !canvas.height) return;
          const timestamp = Math.max(lastTimestamp + 1, Math.round(performance.now() * 1000));
          let frame: VideoFrame;
          try {
            frame = new VideoFrame(canvas, { timestamp, alpha: 'discard' });
          } catch {
            return;
          }
          lastTimestamp = timestamp;
          writing = true;
          void writer
            .write(frame)
            .catch(() => {
              failed = true;
            })
            .finally(() => {
              frame.close();
              writing = false;
            });
        },
        stop: () => {
          failed = true;
          void writer.close().catch(() => undefined);
          track.stop();
        },
      };
    } catch {
      /* fall through to canvas capture */
    }
  }
  const stream = canvas.captureStream(fps);
  const track = stream.getVideoTracks()[0];
  if (!track) throw new Error('The canvas produced no video track.');
  tuneDisplayTrack(track);
  return { track, stream, push: () => undefined, stop: () => track.stop() };
}
