/**
 * Sample drive used by /app/files?preview=empty|home|share|full, so the page's
 * states can be checked in every theme without an account or a live backend.
 * Nothing here is sent anywhere.
 */
import type { DriveListing, DriveSummary } from '@/lib/api/dehub/drive';

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

export type FilesPreview = 'empty' | 'home' | 'share' | 'full';

export function isFilesPreview(v: string | null): v is FilesPreview {
  return v === 'empty' || v === 'home' || v === 'share' || v === 'full';
}

export function previewSummary(kind: FilesPreview): DriveSummary {
  const limit = 5 * GB;
  const used = kind === 'empty' ? 0 : kind === 'full' ? limit : 1.8 * GB;
  return {
    quota: { limitBytes: limit, usedBytes: used, freeBytes: limit - used, baseBytes: limit, badgeBytes: 0, paidBytes: 0 },
    files: kind === 'empty' ? 0 : 6,
    trash: { files: 0, bytes: 0 },
    copies: { copies: 2, lastChecked: ago(2), making: false },
    paidTiers: false,
    maxFileBytes: 2 * GB,
  };
}

export function previewListing(kind: FilesPreview): DriveListing {
  if (kind === 'empty') return { path: [], folders: [], files: [] };
  const file = (id: string, name: string, size: number, mime: string, kind: DriveListing['files'][number]['kind'], h: number, extra = {}) => ({
    id, name, folderId: null, size, mime, kind, fileId: null, starred: false, trashedAt: null, status: 'ready', downloads: 0,
    createdAt: ago(h), updatedAt: ago(h), ...extra,
  });
  return {
    path: [],
    folders: [
      { id: 'f1', name: 'Demo tracks', parentId: null, trashedAt: null, createdAt: ago(30) },
      { id: 'f2', name: 'Contracts', parentId: null, trashedAt: null, createdAt: ago(60), shared: true },
      { id: 'f3', name: 'Photos 2026', parentId: null, trashedAt: null, createdAt: ago(90) },
    ],
    files: [
      file('a1', 'Album master v3.wav', 412 * MB, 'audio/wav', 'audio', 1, { shared: true, downloads: 14 }),
      file('a2', 'Pitch deck.pdf', 8.4 * MB, 'application/pdf', 'pdf', 5, { starred: true }),
      file('a3', 'Studio session.mp4', 1.1 * GB, 'video/mp4', 'video', 26),
      file('a4', 'Cover art.png', 3.2 * MB, 'image/png', 'image', 50),
      file('a5', 'Lyrics.txt', 12 * 1024, 'text/plain', 'text', 80),
      file('a6', 'Stems.zip', 240 * MB, 'application/zip', 'archive', 120),
    ],
  };
}
