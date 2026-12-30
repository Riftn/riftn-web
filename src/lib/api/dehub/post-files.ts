/**
 * The file on a post (/api/post-files). The feed only carries its name, size
 * and price; the server decides who may have the file itself and answers with
 * a link that stops working after 15 minutes.
 */
import { apiCall } from './core';
import type { DriveKind } from './drive';
import type { FileCheck } from './safety';

export interface PostFile {
  name: string;
  size: number;
  mime: string;
  kind: DriveKind;
  /** Whole tokens; 0 is free. */
  price: number;
}

/** What the composer holds until the post goes out. */
export interface PostFileDraft extends Omit<PostFile, 'price'> {
  fileId: string;
  /** As typed: digits only, empty is free. */
  price: string;
}

export interface PostFileState {
  price: number;
  mine: boolean;
  owned: boolean;
  available: boolean;
  /** Only for the creator. */
  sold?: number;
  /** What the virus check said. Missing while the server hasn't looked yet. */
  safety?: FileCheck | null;
}

export const MAX_FILE_PRICE = 1_000_000;

const call = async <T,>(path: string, options: Parameters<typeof apiCall>[1] = {}): Promise<T> => {
  const payload = await apiCall<{ result?: T }>(`/api/post-files/${path}`, options);
  return (payload && 'result' in payload ? payload.result : payload) as T;
};

export const postFilesApi = {
  state: (tokenId: string) => call<PostFileState>(tokenId),
  /** Safe to repeat: the server charges once per person and post. */
  buy: (tokenId: string) => call<{ owned: true; amount?: string; already?: boolean; balance: string }>(`${tokenId}/buy`, { method: 'POST', requiresAuth: true }),
  download: (tokenId: string) => call<{ url: string; name: string; size: number; mime: string }>(`${tokenId}/download`, { method: 'POST', requiresAuth: true }),
};

/**
 * Whether the server can take a file on a post yet. A server without the
 * feature answers "Cannot GET ..."; one with it answers about the post, even
 * if only to say there is none. Any other trouble counts as not yet.
 */
export async function postFilesReady(): Promise<boolean> {
  try {
    await postFilesApi.state('0');
    return true;
  } catch (err) {
    const { httpStatus, message } = err as Error & { httpStatus?: number };
    return !!httpStatus && httpStatus < 500 && httpStatus !== 429 && !/^cannot get\b/i.test(message);
  }
}

export const postFileKey = (tokenId: string, viewer?: string | null) => ['post-file', tokenId, viewer?.toLowerCase() ?? 'guest'] as const;

/** Asks for a fresh link and hands it to the browser, which saves the file. */
export async function savePostFile(tokenId: string): Promise<void> {
  const { url } = await postFilesApi.download(tokenId);
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Digits only, no leading zeros, never over the ceiling. */
export function cleanFilePrice(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '').slice(0, 7);
  return digits && Number(digits) > MAX_FILE_PRICE ? String(MAX_FILE_PRICE) : digits;
}

const SHOWN: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
};

/** The type of a picture or video a post can show by itself, or null when it can only be handed out as a file. */
export function shownAs(name: string, mime?: string): string | null {
  const known = Object.values(SHOWN);
  if (mime && known.includes(mime)) return mime;
  // Some phones and folders hand over a file without saying what it is.
  if (mime && mime !== 'application/octet-stream') return null;
  return SHOWN[name.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}

/** Pictures and videos picked as a file. They go on the post as they are, without the editor opening over them. */
export const addedAsIs = new WeakSet<File>();
