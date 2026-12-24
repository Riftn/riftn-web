import type { VideoDownloadRequest } from '@/lib/editor/downloadProject';
import { exportFilename } from '@/lib/editor/exportName';
import { videoDownloadFailure } from '@/lib/editor/videoDownloadFailure';
import { requestDownloadCopy } from '@/lib/api/dehub/post-stats';
import type { DownloadProgress, DownloadResult } from './store';

const POLL_MS = 1500;
const BUILD_GIVE_UP_MS = 4 * 60_000;

interface RunContext { signal: AbortSignal; report: (progress: DownloadProgress) => void }

const abortError = () => new DOMException('Download cancelled', 'AbortError');
const isAbort = (error: unknown) => (error as { name?: string } | null)?.name === 'AbortError';

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); reject(abortError()); };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function saveBlob(blob: Blob, filename: string): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  return url;
}

/** The server's copy URL once it is ready, or null when the device has to make it. */
async function readyCopy(postId: string | number, ctx: RunContext): Promise<{ url: string; bytes: number | null } | null> {
  const began = Date.now();
  for (;;) {
    let reply;
    try {
      reply = await requestDownloadCopy(postId, ctx.signal);
    } catch (error) {
      if (isAbort(error) || ctx.signal.aborted) throw abortError();
      return null;
    }
    if (reply.kind === 'ready') return { url: reply.url, bytes: reply.bytes };
    if (reply.kind !== 'building') return null;
    ctx.report({ state: 'preparing' });
    if (Date.now() - began > BUILD_GIVE_UP_MS) return null;
    await wait(POLL_MS, ctx.signal);
  }
}

class StreamLost extends Error {
  constructor(message: string, readonly started: boolean) { super(message); this.name = 'StreamLost'; }
}

/** Reads the file with real byte progress. Throws StreamLost (started=false) when nothing arrived. */
async function streamFile(url: string, knownBytes: number | null, ctx: RunContext): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(url, { signal: ctx.signal });
  } catch (error) {
    if (isAbort(error) || ctx.signal.aborted) throw abortError();
    throw new StreamLost(error instanceof Error ? error.message : 'Network error', false);
  }
  if (!response.ok) throw new StreamLost('Download copy failed: ' + response.status, false);
  const header = Number(response.headers.get('content-length'));
  const total = Number.isFinite(header) && header > 0 ? header : knownBytes ?? 0;
  ctx.report({ state: 'saving', received: 0, total });
  if (!response.body) {
    const blob = await response.blob();
    ctx.report({ state: 'saving', received: blob.size, total: blob.size });
    return new Blob([blob], { type: 'video/mp4' });
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        ctx.report({ state: 'saving', received, total: Math.max(total, received) });
      }
    }
  } catch (error) {
    if (isAbort(error) || ctx.signal.aborted) throw abortError();
    throw new StreamLost(error instanceof Error ? error.message : 'Connection lost', received > 0);
  }
  return new Blob(chunks as unknown as BlobPart[], { type: 'video/mp4' });
}

/** The old path: fetch the original and add the ending on this device. */
async function renderOnDevice(request: VideoDownloadRequest, ctx: RunContext): Promise<DownloadResult> {
  ctx.report({ state: 'preparing', received: 0, total: 1 });
  let lastProgress = 0, lastStage = 'Preparing';
  try {
    const { renderVideoDownload } = await import('@/lib/editor/downloadVideo');
    const out = await renderVideoDownload(request, ctx.signal, (fraction, label) => {
      lastProgress = fraction; lastStage = label || lastStage;
      ctx.report({ state: 'preparing', received: Math.max(0, Math.min(1, fraction)), total: 1 });
    });
    ctx.signal.throwIfAborted();
    const openUrl = saveBlob(out.blob, out.filename);
    return { bytes: out.blob.size, openUrl };
  } catch (error) {
    if (isAbort(error) || ctx.signal.aborted) throw abortError();
    console.warn('[Video download] Failed', videoDownloadFailure(error, { stage: lastStage, progress: lastProgress }));
    throw error;
  }
}

export async function runDownload(request: VideoDownloadRequest, ctx: RunContext): Promise<DownloadResult> {
  ctx.report({ state: 'preparing', received: 0, total: 0 });
  if (request.postId != null && String(request.postId)) {
    const copy = await readyCopy(request.postId, ctx);
    if (copy) {
      try {
        const blob = await streamFile(copy.url, copy.bytes, ctx);
        ctx.signal.throwIfAborted();
        const openUrl = saveBlob(blob, exportFilename(request.title, 'mp4'));
        return { bytes: blob.size, openUrl };
      } catch (error) {
        if (isAbort(error) || ctx.signal.aborted) throw abortError();
        // Lost part-way: report it as lost so Retry picks it up again.
        if (error instanceof StreamLost && error.started) throw error;
        // Nothing arrived from the copy: make it here instead.
      }
    }
  }
  return renderOnDevice(request, ctx);
}
