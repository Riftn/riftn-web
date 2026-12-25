import { create } from 'zustand';
import type { VideoDownloadRequest } from '@/lib/editor/downloadProject';

/**
 * Video downloads in flight, shown by the download dock (tray on desktop,
 * strip on phones). Two run at once; the rest wait their turn. The work itself
 * lives in runDownload.ts, loaded on the first download so none of it rides
 * the boot path.
 */
export type DownloadState = 'waiting' | 'preparing' | 'saving' | 'done' | 'failed';

export interface DownloadItem {
  id: string;
  postId?: string;
  title: string;
  thumb?: string | null;
  state: DownloadState;
  /** Bytes so far while saving; a 0-1 fraction (with total 1) while the copy is made on the device. */
  received: number;
  total: number;
  error?: string;
  startedAt: number;
  /** When the bytes started arriving, for the time-left estimate. */
  savingStartedAt?: number;
  /** Size of the saved file. */
  bytes?: number;
  /** Where it got to before it failed, 0-1. */
  failedAt?: number;
  /** Blob URL of the saved file for "Open"; dropped after a minute. */
  openUrl?: string;
}

export type DownloadProgress = Partial<Pick<DownloadItem, 'state' | 'received' | 'total'>>;

export interface DownloadResult { bytes: number; openUrl?: string }

export type DownloadRunner = (
  request: VideoDownloadRequest,
  ctx: { signal: AbortSignal; report: (progress: DownloadProgress) => void },
) => Promise<DownloadResult>;

export const MAX_RUNNING = 2;
const OPEN_URL_LIFETIME = 60_000;

interface DownloadStore {
  items: DownloadItem[];
  /** The person closed the dock; it comes back with the next download. */
  hidden: boolean;
  enqueue: (request: VideoDownloadRequest) => string;
  retry: (id: string) => void;
  cancel: (id: string) => void;
  dismiss: (id: string) => void;
  clearFinished: () => void;
  close: () => void;
}

const requests = new Map<string, VideoDownloadRequest>();
const controllers = new Map<string, AbortController>();
let sequence = 0;

const defaultRunner: DownloadRunner = async (request, ctx) => {
  const { runDownload } = await import('./runDownload');
  return runDownload(request, ctx);
};
let runner: DownloadRunner = defaultRunner;

/** Tests swap the work out; pass nothing to restore the real one. */
export function setDownloadRunner(next?: DownloadRunner): void {
  runner = next ?? defaultRunner;
}

export const isActiveDownload = (item: DownloadItem) => item.state === 'waiting' || item.state === 'preparing' || item.state === 'saving';
export const isRunningDownload = (item: DownloadItem) => item.state === 'preparing' || item.state === 'saving';

/** 0-1 progress of one download. */
export function downloadFraction(item: DownloadItem): number {
  if (item.state === 'done') return 1;
  if (item.state === 'failed') return item.failedAt ?? 0;
  if (item.total > 0) return Math.max(0, Math.min(1, item.received / item.total));
  return 0;
}

function revoke(item: DownloadItem | undefined) {
  if (item?.openUrl) {
    try { URL.revokeObjectURL(item.openUrl); } catch { /* already gone */ }
  }
}

export const useDownloadStore = create<DownloadStore>()((set, get) => {
  const patch = (id: string, next: Partial<DownloadItem>) =>
    set((s) => ({ items: s.items.map((item) => (item.id === id ? { ...item, ...next } : item)) }));

  const start = (item: DownloadItem) => {
    const request = requests.get(item.id);
    if (!request) return;
    const controller = new AbortController();
    controllers.set(item.id, controller);
    patch(item.id, { state: 'preparing', received: 0, total: 0, error: undefined, failedAt: undefined, savingStartedAt: undefined, startedAt: Date.now() });
    const live = () => controllers.get(item.id) === controller && !controller.signal.aborted;
    const report = (progress: DownloadProgress) => {
      if (!live()) return;
      const current = get().items.find((i) => i.id === item.id);
      if (!current) return;
      const next: Partial<DownloadItem> = { ...progress };
      if (progress.state === 'saving' && current.state !== 'saving') next.savingStartedAt = Date.now();
      patch(item.id, next);
    };
    void Promise.resolve()
      .then(() => runner(request, { signal: controller.signal, report }))
      .then((result) => {
        if (!live()) {
          if (result.openUrl) { try { URL.revokeObjectURL(result.openUrl); } catch { /* ignore */ } }
          return;
        }
        patch(item.id, { state: 'done', bytes: result.bytes, received: result.bytes, total: result.bytes, openUrl: result.openUrl });
        if (result.openUrl) {
          const url = result.openUrl;
          setTimeout(() => {
            try { URL.revokeObjectURL(url); } catch { /* ignore */ }
            const current = get().items.find((i) => i.id === item.id);
            if (current?.openUrl === url) patch(item.id, { openUrl: undefined });
          }, OPEN_URL_LIFETIME);
        }
      })
      .catch((error: unknown) => {
        if (!live()) return;
        if ((error as { name?: string } | null)?.name === 'AbortError') {
          requests.delete(item.id);
          set((s) => ({ items: s.items.filter((i) => i.id !== item.id) }));
          return;
        }
        const current = get().items.find((i) => i.id === item.id);
        const failedAt = current ? downloadFraction(current) : 0;
        patch(item.id, { state: 'failed', failedAt, error: error instanceof Error ? error.message : String(error) });
      })
      .finally(() => {
        if (controllers.get(item.id) === controller) controllers.delete(item.id);
        pump();
      });
  };

  const pump = () => {
    const { items } = get();
    let running = items.filter(isRunningDownload).length;
    for (const item of items) {
      if (running >= MAX_RUNNING) break;
      if (item.state !== 'waiting') continue;
      running++;
      start(item);
    }
  };

  const remove = (id: string) => {
    const controller = controllers.get(id);
    controllers.delete(id);
    controller?.abort();
    requests.delete(id);
    revoke(get().items.find((i) => i.id === id));
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
    pump();
  };

  return {
    items: [],
    hidden: false,
    enqueue: (request) => {
      const id = `dl-${Date.now().toString(36)}-${(++sequence).toString(36)}`;
      requests.set(id, request);
      const postId = request.postId != null && String(request.postId) ? String(request.postId) : undefined;
      const item: DownloadItem = {
        id, postId, title: request.title || 'video', thumb: request.thumbnail ?? null,
        state: 'waiting', received: 0, total: 0, startedAt: Date.now(),
      };
      set((s) => ({ items: [...s.items, item], hidden: false }));
      pump();
      return id;
    },
    retry: (id) => {
      const item = get().items.find((i) => i.id === id);
      if (!item || (item.state !== 'failed' && item.state !== 'done') || !requests.has(id)) return;
      revoke(item);
      patch(id, { state: 'waiting', received: 0, total: 0, error: undefined, failedAt: undefined, bytes: undefined, openUrl: undefined, savingStartedAt: undefined });
      set({ hidden: false });
      pump();
    },
    cancel: (id) => {
      const item = get().items.find((i) => i.id === id);
      if (!item || !isActiveDownload(item)) return;
      remove(id);
    },
    dismiss: (id) => remove(id),
    clearFinished: () => {
      const finished = get().items.filter((i) => i.state === 'done' || i.state === 'failed');
      if (!finished.length) return;
      for (const item of finished) { requests.delete(item.id); revoke(item); }
      set((s) => ({ items: s.items.filter((i) => i.state !== 'done' && i.state !== 'failed') }));
    },
    close: () => {
      get().clearFinished();
      set({ hidden: true });
    },
  };
});

/** Queue a video download; the dock shows its progress. */
export function enqueueDownload(request: VideoDownloadRequest): string {
  return useDownloadStore.getState().enqueue(request);
}
