/**
 * My Files (drive) REST endpoints and the background uploader.
 *
 * Uploads go straight to the bucket in 16 MB signed pieces, three at a time,
 * so a 2 GB file never passes through the API. A stopped upload carries on
 * from the pieces the bucket already has. The upload list lives in this
 * module, not in the page, so leaving My Files does not stop anything while
 * the tab stays open.
 */
import { apiCall } from './core';
import type { FileCheck } from './safety';

export type DriveKind = 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'archive' | 'program' | 'other';

export interface DriveFile {
  id: string;
  name: string;
  folderId: string | null;
  size: number;
  mime: string;
  kind: DriveKind;
  fileId: string | null;
  starred: boolean;
  trashedAt: string | null;
  status: string;
  downloads: number;
  createdAt: string;
  updatedAt: string;
  shared?: boolean;
  /** Only on a share link: what the virus check said. */
  safety?: FileCheck | null;
}

export interface DriveFolder {
  id: string;
  name: string;
  parentId: string | null;
  trashedAt: string | null;
  createdAt: string;
  shared?: boolean;
}

export interface DriveQuota {
  limitBytes: number;
  usedBytes: number;
  freeBytes: number;
  baseBytes: number;
  badgeBytes: number;
  paidBytes: number;
}

export interface DriveSummary {
  quota: DriveQuota;
  files: number;
  trash: { files: number; bytes: number };
  copies: { copies: number; lastChecked: string | null; making: boolean };
  paidTiers: boolean;
  maxFileBytes: number;
}

export interface DriveListing {
  path: { id: string; name: string }[];
  folders: DriveFolder[];
  files: DriveFile[];
  trashDays?: number;
}

export type DriveShareMode = 'link' | 'people' | 'public';
export type DriveShareRole = 'view' | 'download' | 'add';

export interface DriveShare {
  id: string;
  slug: string;
  fileId: string | null;
  folderId: string | null;
  mode: DriveShareMode;
  role: DriveShareRole;
  people: string[];
  expiresAt: string | null;
  hasPassword: boolean;
  paused: boolean;
  pausedReason: string | null;
  views: number;
  createdAt: string;
}

export interface DriveCopy {
  where: 'cloud' | 'node';
  label: string;
  status: 'ok' | 'making';
  lastChecked: string | null;
}

export interface DriveFileInfo {
  file: DriveFile;
  copies: DriveCopy[];
  shares: DriveShare[];
  path: { id: string; name: string }[];
}

export interface SharedWithMe {
  slug: string;
  role: DriveShareRole;
  file: DriveFile | null;
  folder: DriveFolder | null;
  owner: { username: string | null; displayName?: string; avatar?: string };
  sharedAt: string;
}

export interface ResolvedShare {
  share: { slug: string; mode: DriveShareMode; role: DriveShareRole; expiresAt: string | null; isOwner: boolean; indexable: boolean };
  owner: { username: string; displayName?: string; avatar?: string } | null;
  file?: DriveFile;
  preview?: string | null;
  folder?: DriveFolder;
  at?: string;
  folders?: DriveFolder[];
  files?: DriveFile[];
}

const unwrap = <T,>(payload: unknown): T => {
  const env = payload as { result?: T } | null;
  return env && typeof env === 'object' && 'result' in env ? (env.result as T) : (payload as T);
};

const call = async <T,>(endpoint: string, options: Parameters<typeof apiCall>[1] = {}): Promise<T> =>
  unwrap<T>(await apiCall(`/api/drive${endpoint}`, { requiresAuth: true, ...options }));

export const driveApi = {
  summary: () => call<DriveSummary>('/me'),
  list: (params: { folderId?: string | null; filter?: string; q?: string; sort?: string }) =>
    call<DriveListing>('/list', { params: { folderId: params.folderId || undefined, filter: params.filter, q: params.q || undefined, sort: params.sort } }),
  biggest: () => call<DriveFile[]>('/biggest'),
  sharedWithMe: () => call<SharedWithMe[]>('/shared-with-me'),
  createFolder: (name: string, parentId?: string | null) => call<DriveFolder>('/folders', { method: 'POST', body: { name, parentId: parentId || undefined } }),
  renameFolder: (id: string, name: string) => call<DriveFolder>(`/folders/${id}`, { method: 'PATCH', body: { name } }),
  trashFolder: (id: string) => call<{ ok: boolean }>(`/folders/${id}`, { method: 'DELETE' }),
  restoreFolder: (id: string) => call<DriveFolder>(`/folders/${id}/restore`, { method: 'POST' }),
  info: (id: string) => call<DriveFileInfo>(`/files/${id}`),
  updateFile: (id: string, body: { name?: string; folderId?: string | null; starred?: boolean }) => call<DriveFile>(`/files/${id}`, { method: 'PATCH', body }),
  download: (id: string, inline = false) => call<{ url: string; name: string; size: number; mime: string }>(`/files/${id}/download`, { params: { inline: inline ? '1' : undefined } }),
  bulk: (body: { ids?: string[]; folderIds?: string[]; action: 'trash' | 'restore' | 'star' | 'unstar' | 'move' | 'erase'; folderId?: string | null }) =>
    call<{ ok: boolean }>('/bulk', { method: 'POST', body }),
  emptyTrash: () => call<{ erased: number }>('/trash/empty', { method: 'POST' }),
  createShare: (body: { fileId?: string; folderId?: string; mode: DriveShareMode; role: DriveShareRole; people?: string[]; expires?: string; password?: string }) =>
    call<DriveShare>('/shares', { method: 'POST', body }),
  updateShare: (id: string, body: { role?: DriveShareRole; expires?: string; paused?: boolean; people?: string[] }) =>
    call<DriveShare>(`/shares/${id}`, { method: 'PATCH', body }),
  deleteShare: (id: string) => call<{ ok: boolean }>(`/shares/${id}`, { method: 'DELETE' }),
  shareDownload: async (slug: string, fileId?: string, password?: string) =>
    unwrap<{ url: string; name: string; size: number }>(await apiCall(`/api/drive/s/${encodeURIComponent(slug)}/download`, { method: 'POST', body: { fileId, password } })),
  report: async (slug: string, reason: string, info?: string) =>
    unwrap<{ ok: boolean; hidden?: boolean }>(await apiCall(`/api/drive/s/${encodeURIComponent(slug)}/report`, { method: 'POST', body: { reason, info } })),
};

/** Opens a share link, signed in or not. */
export async function resolveShare(slug: string, password?: string, folderId?: string): Promise<ResolvedShare> {
  return unwrap<ResolvedShare>(await apiCall(`/api/drive/s/${encodeURIComponent(slug)}`, { params: { password: password || undefined, folderId } }));
}

export const shareUrl = (slug: string) => `https://riftn.com/f/${slug}`;

/** A stable error code from a failed call ('storage_full', 'program_file_no_link', ...). */
export function driveErrorCode(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '');
  return /^[a-z_]+$/.test(message) ? message : 'drive_failed';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const v = bytes / 1024 ** i;
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')} ${units[i]}`;
}

/** Short badge for a file row: PDF, ZIP, WAV, ... */
export function fileBadge(name: string): string {
  const ext = name.includes('.') ? name.split('.').pop()!.toUpperCase() : '';
  return ext && ext.length <= 4 ? ext : 'FILE';
}

const PROGRAM_EXTENSIONS = ['exe', 'apk', 'msi', 'dmg', 'bat', 'sh', 'scr', 'cmd', 'com', 'jar', 'ps1', 'vbs', 'appimage', 'deb', 'rpm', 'pkg', 'ipa'];
export const isProgramFile = (name: string) => PROGRAM_EXTENSIONS.includes((name.split('.').pop() || '').toLowerCase());

// ── Uploader ────────────────────────────────────────────────────────────

export type UploadState = 'waiting' | 'uploading' | 'saved' | 'failed' | 'full' | 'offline' | 'too_big';

export interface UploadJob {
  key: string;
  name: string;
  size: number;
  folderId: string | null;
  state: UploadState;
  /** 0..1 */
  progress: number;
  startedAt: number;
  uploadId?: string;
  file?: DriveFile;
  error?: string;
}

const MAX_PARALLEL_PIECES = 3;
const MAX_FILES_AT_ONCE = 2;
const HASH_LIMIT = 96 * 1024 * 1024;

type Listener = (jobs: UploadJob[]) => void;
const listeners = new Set<Listener>();
const sources = new Map<string, File>();
const active = new Map<string, AbortController>();
let watching = false;
let jobs: UploadJob[] = [];
let onSaved: ((job: UploadJob) => void) | null = null;

function emit() {
  const snapshot = jobs.map((j) => ({ ...j }));
  listeners.forEach((l) => l(snapshot));
}

function patch(key: string, changes: Partial<UploadJob>) {
  jobs = jobs.map((j) => (j.key === key ? { ...j, ...changes } : j));
  emit();
}

export function subscribeUploads(listener: Listener): () => void {
  listeners.add(listener);
  listener(jobs.map((j) => ({ ...j })));
  return () => listeners.delete(listener);
}

/** Called once per saved file, so the page can refresh its list. */
export function onUploadSaved(cb: ((job: UploadJob) => void) | null) {
  onSaved = cb;
}

export function clearFinishedUploads() {
  jobs = jobs.filter((j) => j.state !== 'saved');
  emit();
}

export function dismissUpload(key: string) {
  const job = jobs.find((j) => j.key === key);
  if (job?.uploadId && job.state !== 'saved') {
    void apiCall(`/api/drive/uploads/${job.uploadId}`, { method: 'DELETE', requiresAuth: true }).catch(() => undefined);
  }
  sources.delete(key);
  active.get(key)?.abort();
  jobs = jobs.filter((j) => j.key !== key);
  emit();
}

/** Hands back each file's key, so a caller can follow just its own. */
export function queueUploads(files: File[], folderId: string | null, maxBytes = 2 * 1024 ** 3): string[] {
  const keys: string[] = [];
  for (const file of files) {
    const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    keys.push(key);
    sources.set(key, file);
    jobs = [...jobs, {
      key,
      name: file.name,
      size: file.size,
      folderId,
      state: file.size > maxBytes ? 'too_big' : 'waiting',
      progress: 0,
      startedAt: Date.now(),
    }];
  }
  emit();
  pump();
  return keys;
}

export function retryUpload(key: string) {
  const job = jobs.find((j) => j.key === key);
  if (!job || !sources.has(key) || active.has(key)) return;
  patch(key, { state: 'waiting', error: undefined });
  pump();
}

function pump() {
  if (!watching && typeof window !== 'undefined') {
    watching = true;
    window.addEventListener('online', () => {
      for (const job of jobs) if (job.state === 'offline' && job.uploadId) retryUpload(job.key);
    });
  }
  const running = active.size;
  const next = jobs.filter((j) => j.state === 'waiting').slice(0, Math.max(0, MAX_FILES_AT_ONCE - running));
  for (const job of next) void run(job.key);
}

async function sha256Hint(file: File): Promise<string | undefined> {
  if (file.size > HASH_LIMIT || !globalThis.crypto?.subtle) return undefined;
  try {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}

function putPiece(signal: AbortSignal, url: string, body: Blob, onProgress: (loaded: number) => void): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.getResponseHeader('ETag'));
      else reject(new Error(`piece_${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error('network'));
    xhr.ontimeout = () => reject(new Error('network'));
    xhr.timeout = 10 * 60 * 1000;
    const abort = () => xhr.abort();
    xhr.onabort = () => reject(new Error('cancelled'));
    xhr.onloadend = () => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, { once: true });
    xhr.send(body);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function run(key: string) {
  const file = sources.get(key);
  const job = jobs.find((j) => j.key === key);
  if (!file || !job || active.has(key)) return;
  const controller = new AbortController();
  const { signal } = controller;
  active.set(key, controller);
  patch(key, { state: 'uploading', progress: Math.max(job.progress, 0.001) });
  try {
    let uploadId = job.uploadId;
    let partSize = 16 * 1024 * 1024;
    let partCount = Math.max(1, Math.ceil(file.size / partSize));
    const done = new Map<number, string | null>();

    if (uploadId) {
      const state = unwrap<{ partSize: number; partCount: number; parts: { partNumber: number; etag: string }[] }>(
        await apiCall(`/api/drive/uploads/${uploadId}`, { requiresAuth: true }),
      );
      partSize = state.partSize;
      partCount = state.partCount;
      for (const p of state.parts) done.set(p.partNumber, p.etag);
    } else {
      const sha256 = await sha256Hint(file);
      if (signal.aborted) return;
      const started = unwrap<{ deduped: boolean; uploadId?: string; partSize?: number; partCount?: number; file: DriveFile }>(
        await apiCall('/api/drive/uploads', {
          method: 'POST',
          requiresAuth: true,
          body: { name: file.name, size: file.size, mime: file.type || 'application/octet-stream', folderId: job.folderId || undefined, sha256 },
        }),
      );
      if (signal.aborted) {
        if (started.uploadId && !started.deduped) {
          void apiCall(`/api/drive/uploads/${started.uploadId}`, { method: 'DELETE', requiresAuth: true }).catch(() => undefined);
        }
        return;
      }
      if (started.deduped) {
        patch(key, { state: 'saved', progress: 1, file: started.file });
        sources.delete(key);
        const saved = jobs.find((j) => j.key === key);
        if (saved) onSaved?.(saved);
        return;
      }
      uploadId = started.uploadId!;
      partSize = started.partSize!;
      partCount = started.partCount!;
      patch(key, { uploadId });
    }

    const loaded = new Map<number, number>();
    for (const n of done.keys()) loaded.set(n, Math.min(partSize, file.size - (n - 1) * partSize));
    const report = () => {
      let sum = 0;
      loaded.forEach((v) => (sum += v));
      patch(key, { progress: Math.min(0.99, file.size ? sum / file.size : 0.99) });
    };
    report();

    const queue = Array.from({ length: partCount }, (_, i) => i + 1).filter((n) => !done.has(n));
    let urls: Record<number, string> = {};
    const urlFor = async (n: number) => {
      if (!urls[n]) {
        const wanted = [n, ...queue.filter((p) => p !== n && !urls[p])].slice(0, 32);
        const res = unwrap<{ urls: Record<number, string> }>(
          await apiCall(`/api/drive/uploads/${uploadId}/parts`, { method: 'POST', requiresAuth: true, body: { parts: wanted } }),
        );
        urls = { ...urls, ...res.urls };
      }
      return urls[n];
    };

    const worker = async () => {
      while (queue.length) {
        const n = queue.shift()!;
        const blob = file.slice((n - 1) * partSize, Math.min(file.size, n * partSize));
        for (let attempt = 0; ; attempt++) {
          if (signal.aborted) return;
          // Release the slot while offline. Resume from confirmed parts on reconnect.
          if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
          try {
            const url = await urlFor(n);
            if (signal.aborted) return;
            const etag = await putPiece(signal, url, blob, (l) => {
              loaded.set(n, l);
              report();
            });
            done.set(n, etag);
            loaded.set(n, blob.size);
            report();
            break;
          } catch (err) {
            if (signal.aborted || attempt >= 4) throw err;
            // An expired signature: ask for a fresh one.
            delete urls[n];
            await sleep(1000 * 2 ** attempt);
          }
        }
      }
    };
    const results = await Promise.allSettled(Array.from({ length: Math.min(MAX_PARALLEL_PIECES, Math.max(1, queue.length)) }, worker));

    if (signal.aborted) return;
    const failure = results.find(result => result.status === 'rejected');
    if (failure?.status === 'rejected') throw failure.reason;
    const parts = [...done.entries()].filter(([, etag]) => !!etag).map(([partNumber, etag]) => ({ partNumber, etag }));
    const completed = unwrap<{ file: DriveFile }>(
      await apiCall(`/api/drive/uploads/${uploadId}/complete`, { method: 'POST', requiresAuth: true, body: { parts } }),
    );
    if (signal.aborted) return;
    patch(key, { state: 'saved', progress: 1, file: completed.file });
    sources.delete(key);
    const saved = jobs.find((j) => j.key === key);
    if (saved) onSaved?.(saved);
  } catch (err) {
    if (signal.aborted) return;
    const code = driveErrorCode(err);
    patch(key, {
      state: code === 'storage_full' ? 'full' : code === 'file_too_big' ? 'too_big' : typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'failed',
      error: code,
    });
  } finally {
    active.delete(key);
    pump();
  }
}
