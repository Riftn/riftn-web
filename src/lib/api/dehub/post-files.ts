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
