import { wrapUpInApp } from '@/lib/year-wrap';

/**
 * The wrap up inside the phone app. The app shows this page in a web view that
 * marks itself, and does natively what a web view can't: save a picture, open
 * the phone's share sheet, and start a post or a story with the picture in it.
 */
type ToApp =
  | { do: 'post' | 'story' | 'save' | 'share'; name: string; picture: string }
  | { do: 'open'; path: string }
  | { do: 'copy'; text: string }
  | { do: 'ready' }
  | { do: 'close' };

interface AppWindow { ReactNativeWebView?: { postMessage: (message: string) => void } }
const host = () => window as unknown as AppWindow;

export const yearInApp = () => wrapUpInApp() && !!host().ReactNativeWebView;

export function tellApp(message: ToApp) {
  host().ReactNativeWebView?.postMessage(JSON.stringify({ type: 'riftn-year', ...message }));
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
