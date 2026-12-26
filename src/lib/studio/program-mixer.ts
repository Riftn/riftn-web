import { setDisplayPacerStats, type DisplayPacerStats } from '@/lib/livepeer/display-frame-pacer';
import { tuneDisplayTrack } from '@/lib/livepeer/display-capture';
import type { MixerMessage } from './program-mixer.worker';

type FrameProcessor = new (options: { track: MediaStreamTrack; maxBufferSize?: number }) => {
  readable: ReadableStream<VideoFrame>;
};
type FrameGenerator = new (options: { kind: 'video' }) => MediaStreamTrack & {
  writable: WritableStream<VideoFrame>;
};

export interface ProgramMixer {
  /** The mixed picture, for the sender and the creator's preview. */
  track: MediaStreamTrack;
  /** What the layer has to be painted at. Follows the base picture. */
  size: () => { width: number; height: number };
  setBase: (track: MediaStreamTrack | null) => void;
  /** True while the last layer is still on its way: painting another is wasted work. */
  busy: () => boolean;
  /** Paints a fresh, transparent layer and hands it over. */
  paintLayer: (paint: (ctx: OffscreenCanvasRenderingContext2D, width: number, height: number) => void) => void;
  stop: () => void;
}

/**
 * Mixes the studio layer over the live picture in a worker, or null where the
 * browser cannot (Safari, Firefox). `onFailure` fires at most once.
 */
export function openProgramMixer(
  fps: number,
  start: { width: number; height: number },
  onFailure: () => void,
): ProgramMixer | null {
  const { MediaStreamTrackProcessor: Processor, MediaStreamTrackGenerator: Generator } =
    globalThis as typeof globalThis & {
      MediaStreamTrackProcessor?: FrameProcessor;
      MediaStreamTrackGenerator?: FrameGenerator;
    };
  if (!Processor || !Generator || typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') return null;

  const canvas = new OffscreenCanvas(start.width, start.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  let track: InstanceType<FrameGenerator> | undefined;
  let worker: Worker | undefined;
  try {
    track = new Generator({ kind: 'video' });
    tuneDisplayTrack(track);
    worker = new Worker(new URL('./program-mixer.worker.ts', import.meta.url), { type: 'module' });
    const { writable } = track;
    worker.postMessage({ type: 'start', writable, fps, ...start } satisfies MixerMessage, [writable]);
  } catch {
    worker?.terminate();
    track?.stop();
    return null;
  }

  const output = track;
  const mixing = worker;
  let size = start;
  let layerInFlight = false;
  let baseId = 0;
  let stopped = false;

  const fail = () => {
    if (stopped) return;
    stopped = true;
    onFailure();
  };
  mixing.onerror = fail;
  mixing.onmessage = ({ data }: MessageEvent) => {
    if (stopped) return;
    if (data.type === 'size') size = { width: data.width, height: data.height };
    else if (data.type === 'layer') layerInFlight = false;
    else if (data.type === 'closed') fail();
    else if (data.type === 'stats') {
      const { inFps, outFps, repeats, avgWriteMs, maxWriteMs } = data as DisplayPacerStats;
      setDisplayPacerStats({ inFps, outFps, repeats, avgWriteMs, maxWriteMs, mixed: true });
    }
  };

  return {
    track: output,
    size: () => size,
    setBase: (base) => {
      const id = ++baseId;
      const settings = base?.getSettings?.() ?? {};
      const readable = base?.readyState === 'live' ? new Processor({ track: base, maxBufferSize: 1 }).readable : null;
      mixing.postMessage(
        { type: 'base', id, readable, width: settings.width ?? 0, height: settings.height ?? 0 } satisfies MixerMessage,
        readable ? [readable] : [],
      );
    },
    busy: () => stopped || layerInFlight,
    paintLayer: (paint) => {
      if (stopped || layerInFlight) return;
      const { width, height } = size;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.clearRect(0, 0, width, height);
      paint(ctx, width, height);
      const bitmap = canvas.transferToImageBitmap();
      layerInFlight = true;
      mixing.postMessage({ type: 'layer', bitmap } satisfies MixerMessage, [bitmap]);
    },
    stop: () => {
      stopped = true;
      mixing.terminate();
      output.stop();
      setDisplayPacerStats(null);
    },
  };
}
