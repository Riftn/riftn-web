import { apiCall } from './core';

export type DesoPreviewPost = {
  hash: string;
  digest: string;
  caption: string;
  originalDate: string;
  sourceUrl: string;
  kind: 'text' | 'images' | 'video';
  images: string[];
  video?: string;
  videoKind?: 'direct' | 'stream';
  sourceLinkOnly: boolean;
  reason?: string;
  alreadyImported: boolean;
};
export type DesoBatch = {
  batchId: string;
  state: 'queued' | 'running' | 'complete';
  username: string;
  cancelRequested: boolean;
  items: Array<{ hash: string; mature: boolean; status: 'pending' | 'imported' | 'skipped' | 'failed'; reason?: string; tokenId?: number }>;
};
export const connectDeso = (publicKey: string, jwt: string) =>
  apiCall<{ sessionId: string; username: string }>('/api/deso_migration/connect', {
    method: 'POST', requiresAuth: true, body: { publicKey, jwt },
  });
export const previewDeso = (sessionId: string, cursor?: string) =>
  apiCall<{ username: string; posts: DesoPreviewPost[]; nextCursor: string | null }>('/api/deso_migration/preview', {
    method: 'POST', requiresAuth: true, body: { sessionId, cursor },
  });
export const startDesoMigration = (
  sessionId: string, items: Array<{ hash: string; digest: string; mature: boolean }>,
) => apiCall<DesoBatch>('/api/deso_migration/start', {
  method: 'POST', requiresAuth: true, body: { sessionId, items, confirmed: true },
});
export const activeDesoMigration = () =>
  apiCall<DesoBatch | null>('/api/deso_migration/active', { requiresAuth: true });
export const cancelDesoMigration = () =>
  apiCall<DesoBatch | null>('/api/deso_migration/cancel', { method: 'POST', requiresAuth: true, body: {} });
export const resumeDesoMigration = () =>
  apiCall<DesoBatch | null>('/api/deso_migration/resume', { method: 'POST', requiresAuth: true, body: {} });
