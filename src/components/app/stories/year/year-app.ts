import { wrapUpInApp } from '@/lib/year-wrap';

/**
 * The wrap up inside the phone app. The app shows this page in a web view that
 * marks itself, and does natively what a web view can't: save a picture, open
 * the phone's share sheet, and start a post or a story with the picture in it.
 */
type ToApp =
  | { do: 'post' | 'story' | 'save' | 'share'; name: string; picture: string }
  /** A video goes over in parts, in order: one message can't carry it. */
  | { do: 'video'; what: 'post' | 'story' | 'save'; id: string; part: number; parts: number; seconds: number; data: string }
  | { do: 'open'; path: string }
  | { do: 'copy'; text: string }
  | { do: 'ready' }
  | { do: 'close' };

interface AppWindow { __riftnYearVideo?: boolean; ReactNativeWebView?: { postMessage: (message: string) => void } }
const host = () => window as unknown as AppWindow;

export const yearInApp = () => wrapUpInApp() && !!host().ReactNativeWebView;

export function tellApp(message: ToApp) {
  host().ReactNativeWebView?.postMessage(JSON.stringify({ type: 'riftn-year', ...message }));
}

/** Older apps only know what to do with a picture. */
export const appTakesFilms = () => host().__riftnYearVideo === true;

const base64 = (part: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(part);
});

/** A multiple of three bytes, so every part is whole base64 on its own. */
const PART = 3 * 256 * 1024;
export async function filmToApp(what: 'post' | 'story' | 'save', file: File, seconds = 0): Promise<void> {
  const id = `${Date.now()}`;
  const parts = Math.ceil(file.size / PART);
  for (let part = 0; part < parts; part++) {
    tellApp({ do: 'video', what, id, part, parts, seconds, data: await base64(file.slice(part * PART, (part + 1) * PART)) });
  }
}

/** Hands a page's picture over as plain base64. */
export function pictureToApp(what: 'post' | 'story' | 'save' | 'share', file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      tellApp({ do: what, name: file.name, picture: String(reader.result).split(',')[1] ?? '' });
      resolve();
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
