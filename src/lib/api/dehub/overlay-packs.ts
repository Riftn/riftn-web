/**
 * Overlay looks creators share, and the typefaces and moving pictures they
 * bring (`/api/live-overlay/packs` and `/api/live-overlay/mine`). Sharing is
 * free: nothing here has a price.
 *
 * What comes back is somebody else's work, so it goes through the same reader
 * as a pack from a file: unknown names are dropped, numbers are clamped, and
 * fonts and pictures only load from the folders uploads go to.
 */
import { apiCall, authedUpload, UploadHttpError } from './core';
import { isOwnFont, isSheet, readCreatorPack, readOwnFont, type CreatorPack, type OwnFont } from '@/lib/live-overlay/fx/config';

const unwrap = <T,>(res: T | { result: T }): T => (res && typeof res === 'object' && 'result' in (res as object) ? (res as { result: T }).result : (res as T));

/** A route this server does not have. The studio leaves that part out until it does. */
export function isMissing(err: unknown): boolean {
  return (err as { httpStatus?: number })?.httpStatus === 404 || (err instanceof UploadHttpError && err.status === 404);
}
export const errorCode = (err: unknown): string => (err as { errorCode?: string })?.errorCode ?? (err as { code?: string })?.code ?? '';

export type PackSort = 'new' | 'top';
export const REPORT_REASONS = ['spam', 'offensive', 'stolen', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const FONT_LICENSES = ['own', 'open', 'commercial'] as const;
export type FontLicense = (typeof FONT_LICENSES)[number];
export type ShareStatus = 'published' | 'unpublished' | 'held' | 'removed';

export interface LicensedFont extends OwnFont {
  license: FontLicense;
}
export interface SharedPack {
  id: string;
  version: number;
  /** The look itself, ready to be worn. Its id is the shared one's. */
  pack: CreatorPack;
  font: OwnFont | null;
  creator: { address: string; username?: string; displayName?: string; avatarImageUrl?: string };
  imports: number;
  mine: boolean;
}
export interface MySharedPack extends SharedPack {
  sourceId: string;
  status: ShareStatus;
}
export interface ReportedPack extends MySharedPack {
  reports: number;
  reasons: Array<{ reason: string; details?: string }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

export function readShared(raw: Raw): SharedPack | null {
  const font = raw?.font ? readOwnFont(raw.font) : null;
  const look = { ...raw?.look, ...(font && { font: `own:${font.id}` }) };
  const pack = readCreatorPack({ id: raw?.id, name: raw?.name, base: raw?.base, look, from: { id: raw?.id, v: raw?.version } });
  if (!pack) return null;
  return {
    id: pack.id,
    version: Math.max(1, Math.floor(Number(raw.version) || 1)),
    pack,
    font,
    creator: { ...raw.creator, address: String(raw.creator?.address ?? '') },
    imports: Math.max(0, Number(raw.imports) || 0),
    mine: raw.mine === true,
  };
}
const readMine = (raw: Raw): MySharedPack | null => {
  const card = readShared(raw);
  return card && { ...card, sourceId: String(raw.sourceId ?? ''), status: raw.status as ShareStatus };
};
const all = <T,>(rows: unknown, read: (raw: Raw) => T | null): T[] => (Array.isArray(rows) ? rows : []).map(read).filter((x): x is T => x !== null);

export async function browsePacks(sort: PackSort, q: string, cursor?: string): Promise<{ items: SharedPack[]; nextCursor: string | null }> {
  const res = unwrap(await apiCall<Raw>('/api/live-overlay/packs', { params: { sort, q: q || undefined, cursor } }));
  return { items: all(res?.items, readShared), nextCursor: typeof res?.nextCursor === 'string' ? res.nextCursor : null };
}

/** The newest version of looks that were added from the gallery. */
export async function packVersions(ids: readonly string[]): Promise<Map<string, number>> {
  const rows = unwrap(await apiCall<Raw[]>('/api/live-overlay/packs/versions', { params: { ids: ids.join(',') } }));
  return new Map((Array.isArray(rows) ? rows : []).filter((r) => r?.available).map((r) => [String(r.id), Number(r.version) || 0]));
}

export const myShared = async () => all(unwrap(await apiCall<Raw[]>('/api/live-overlay/mine/packs', { requiresAuth: true })), readMine);

/** What is sent to share a look. Its own font goes by id, because the server checks whose it is. */
export function shareBody(pack: CreatorPack): Record<string, unknown> {
  const { font, ...look } = pack.look;
  return { sourceId: pack.id, name: pack.name, base: pack.base, look: { ...look, ...(font && !isOwnFont(font) && { font }) }, ...(isOwnFont(font) && { font: font.slice(4) }) };
}

/** Whether what is shared is what the creator has now. Numbers are kept to four places on the way there. */
export function sameLook(a: CreatorPack, b: CreatorPack): boolean {
  const flat = (p: CreatorPack) => JSON.stringify([p.name, p.base, Object.entries(p.look).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10_000) : v])]);
  return flat(a) === flat(b);
}

export async function sharePack(pack: CreatorPack): Promise<void> {
  await apiCall('/api/live-overlay/mine/packs', { method: 'POST', body: shareBody(pack), requiresAuth: true });
}
export async function stopSharing(id: string): Promise<void> {
  await apiCall(`/api/live-overlay/mine/packs/${encodeURIComponent(id)}`, { method: 'DELETE', requiresAuth: true });
}
export async function takePack(id: string): Promise<SharedPack> {
  const got = readShared(unwrap(await apiCall<Raw>(`/api/live-overlay/mine/packs/${encodeURIComponent(id)}/import`, { method: 'POST', body: {}, requiresAuth: true })));
  if (!got) throw new Error('unreadable');
  return got;
}
export async function reportPack(id: string, reason: ReportReason): Promise<void> {
  await apiCall(`/api/live-overlay/packs/${encodeURIComponent(id)}/report`, { method: 'POST', body: { reason }, requiresAuth: true });
}

export const reportedPacks = async () =>
  all(unwrap(await apiCall<Raw[]>('/api/live-overlay/packs/review', { requiresAuth: true })), (raw): ReportedPack | null => {
    const card = readMine(raw);
    return card && { ...card, reports: Number(raw.reports) || 0, reasons: Array.isArray(raw.reasons) ? raw.reasons : [] };
  });
export async function moderatePack(id: string, action: 'keep' | 'remove'): Promise<void> {
  await apiCall(`/api/live-overlay/packs/${encodeURIComponent(id)}/moderate`, { method: 'POST', body: { action }, requiresAuth: true });
}

// ─── Typefaces and moving pictures ───────────────────────────────────────────

const readFont = (raw: Raw): LicensedFont | null => {
  const font = readOwnFont(raw);
  return font && { ...font, license: FONT_LICENSES.includes(raw.license) ? raw.license : 'commercial' };
};
export const myFonts = async () => all(unwrap(await apiCall<Raw[]>('/api/live-overlay/mine/fonts', { requiresAuth: true })), readFont);

export const MAX_FONT_BYTES = 2 * 1024 * 1024;
export async function addFont(file: File, license: FontLicense): Promise<LicensedFont> {
  const form = new FormData();
  form.append('license', license);
  form.append('name', Array.from(file.name.replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ')).slice(0, 40).join(''));
  form.append('file', file);
  const font = readFont(unwrap(await authedUpload<Raw>('/api/live-overlay/mine/fonts', form)));
  if (!font) throw new Error('unreadable');
  return font;
}
export async function removeFont(id: string): Promise<void> {
  await apiCall(`/api/live-overlay/mine/fonts/${encodeURIComponent(id)}`, { method: 'DELETE', requiresAuth: true });
}

/** The frames of a moving picture side by side in one still one, which every screen can show. */
export async function makeSheet(file: File): Promise<string | undefined> {
  const form = new FormData();
  form.append('file', file);
  const res = unwrap(await authedUpload<Raw>('/api/live-overlay/mine/sheets', form, { timeoutMs: 90_000 }));
  return typeof res?.url === 'string' && isSheet(res.url) ? res.url : undefined;
}

// ─── Being announced ─────────────────────────────────────────────────────────

/** Whether streams may announce the signed-in viewer when they come in. Off until they say so. */
export const getEntrance = async () => unwrap(await apiCall<Raw>('/api/live-overlay/entrance', { requiresAuth: true }))?.show === true;
export const setEntrance = async (show: boolean) => unwrap(await apiCall<Raw>('/api/live-overlay/entrance', { method: 'PUT', body: { show }, requiresAuth: true }))?.show === true;

