import { displaySurfaceOf, tuneDisplayTrack } from './display-capture';

type FrameProcessor = new (options: { track: MediaStreamTrack; maxBufferSize: number }) => {
  readable: ReadableStream<VideoFrame>;
};
type FrameGenerator = new (options: { kind: 'video' }) => MediaStreamTrack & {
  writable: WritableStream<VideoFrame>;
};

/** The frame pump's latest five-second reading, for the host's health reports. */
export interface DisplayPacerStats {
  inFps: number;
  outFps: number;
  repeats: number;
  avgWriteMs: number;
  maxWriteMs: number;
  /** True when the studio layer was being drawn over the picture. */
  mixed?: boolean;
}

let latestStats: DisplayPacerStats | null = null;

/** The running screen share's pump reading, or null when none is running. */
export function displayPacerStats(): DisplayPacerStats | null {
  return latestStats;
}

/** The studio mixer takes over the reading while it feeds the sender. */
export function setDisplayPacerStats(stats: DisplayPacerStats | null): void {
  latestStats = stats;
}

export interface DisplayFramePacer {
  /** The capture the frames come from. */
  source: MediaStreamTrack;
  track: MediaStreamTrack;
  syncEnabled: () => void;
  stop: () => void;
}

/** Chromium's display capturer can go quiet when a tab shows static artwork. */
export function paceDisplayFrames(
  source: MediaStreamTrack,
  onFailure: () => void,
): DisplayFramePacer | undefined {
  if (source.readyState !== 'live' || displaySurfaceOf(source) === 'unknown') return;

  const { MediaStreamTrackProcessor: Processor, MediaStreamTrackGenerator: Generator } =
    globalThis as typeof globalThis & {
      MediaStreamTrackProcessor?: FrameProcessor;
      MediaStreamTrackGenerator?: FrameGenerator;
    };
  if (!Processor || !Generator || typeof Worker !== 'function') return;

  let track: InstanceType<FrameGenerator> | undefined;
  let worker: Worker | undefined;
  try {
    track = new Generator({ kind: 'video' });
    const { readable } = new Processor({ track: source, maxBufferSize: 1 });
    const { writable } = track;
    // Only the creator's own pause turns the picture off. A capture the
    // browser mutes (the shared tab or window went to the background) keeps
    // its last frame on air: disabling it here sent viewers black frames.
    const enabled = source.enabled;
    track.enabled = enabled;
    tuneDisplayTrack(track);
    worker = new Worker(new URL('./display-frame-pacer.worker.ts', import.meta.url), { type: 'module' });
    worker.postMessage({ type: 'start', readable, writable, enabled }, [readable, writable]);
  } catch {
    worker?.terminate();
    track?.stop();
    return;
  }

  const output = track;
  const frameWorker = worker;
  const syncEnabled = () => {
    const enabled = source.enabled && source.readyState === 'live';
    if (output.enabled === enabled) return;
    output.enabled = enabled;
    frameWorker.postMessage({ type: 'enabled', enabled });
  };
  const stop = () => {
    source.removeEventListener('mute', syncEnabled);
    source.removeEventListener('unmute', syncEnabled);
    source.removeEventListener('ended', syncEnabled);
    frameWorker.terminate();
    output.stop();
    latestStats = null;
  };
  frameWorker.onerror = onFailure;
  frameWorker.onmessage = ({ data }: MessageEvent) => {
    if (data && typeof data === 'object' && data.type === 'stats') {
      const { inFps, outFps, repeats, avgWriteMs, maxWriteMs } = data as DisplayPacerStats & { type: string };
      latestStats = { inFps, outFps, repeats, avgWriteMs, maxWriteMs };
      return;
    }
    onFailure();
  };
  source.addEventListener('mute', syncEnabled);
  source.addEventListener('unmute', syncEnabled);
  source.addEventListener('ended', syncEnabled);
  return { source, track: output, stop, syncEnabled };
}
