/**
 * "Ask where to save" for downloads in the Riftn desktop app.
 *
 * The desktop app is a window around riftn.com, and every download used to
 * land straight in the computer's Downloads folder. Inside the app, a click
 * on any download link now opens the computer's own Save dialog (it starts in
 * the last folder used), unless the person turns it off in Settings.
 *
 * It needs the browser engine's save picker (Windows has it; the Mac engine
 * does not, so Mac keeps the old behaviour), and a fresh tap: a download that
 * starts long after the tap (a video made on the device) can't open a dialog,
 * so it saves to Downloads as before.
 */
import { desktopAppMarker } from '@/lib/device-platform';

const KEY = 'riftn.desktop.askWhereToSave';
const EVENT = 'riftn:desktop-save-as';
const PASS = 'riftnSaveAs';

type SavePicker = (options: {
  suggestedName?: string;
  id?: string;
  startIn?: string;
}) => Promise<{ createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> }>;

function picker(): SavePicker | null {
  if (typeof window === 'undefined') return null;
  const fn = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  return typeof fn === 'function' ? fn.bind(window) : null;
}

/** True when this window can offer the choice at all (desktop app + picker). */
export function canAskWhereToSave(): boolean {
  return desktopAppMarker() !== null && picker() !== null;
}

/** On by default in the desktop app. */
export function askWhereToSave(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setAskWhereToSave(on: boolean): void {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    // Storage off: the choice lasts until the window closes.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeAskWhereToSave(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

function hasFreshTap(): boolean {
  const ua = (navigator as unknown as { userActivation?: { isActive: boolean } }).userActivation;
  // Engines without the flag: try, and fall back if the dialog is refused.
  return ua ? ua.isActive : true;
}

/** The old behaviour: hand the file to the normal download. */
function plainDownload(blob: Blob | null, link: HTMLAnchorElement, name: string): void {
  const a = document.createElement('a');
  a.href = blob ? URL.createObjectURL(blob) : link.href;
  a.download = name;
  a.rel = 'noopener';
  a.dataset[PASS] = 'pass';
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (blob) setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

async function saveWithPicker(link: HTMLAnchorElement, pick: SavePicker): Promise<void> {
  const name = link.download || 'riftn-download';
  // Read the file now: callers often revoke a blob: link a moment after the
  // click, long before someone has picked a folder.
  const file = fetch(link.href).then((r) => {
    if (!r.ok) throw new Error(`Download failed (${r.status})`);
    return r.blob();
  });
  file.catch(() => undefined);

  let handle: Awaited<ReturnType<SavePicker>>;
  try {
    handle = await pick({ suggestedName: name, id: 'riftn-downloads', startIn: 'downloads' });
  } catch (error) {
    // Cancelled: save nothing, as with any Save dialog.
    if ((error as { name?: string })?.name === 'AbortError') return;
    plainDownload(await file.catch(() => null), link, name);
    return;
  }

  let blob: Blob | null = null;
  try {
    blob = await file;
    const out = await handle.createWritable();
    await out.write(blob);
    await out.close();
  } catch {
    plainDownload(blob, link, name);
  }
}

let installed = false;

function shouldAsk(link: HTMLAnchorElement): SavePicker | null {
  if (!link.hasAttribute('download') || link.dataset[PASS] === 'pass' || !link.href) return null;
  const pick = picker();
  if (!pick || !desktopAppMarker() || !askWhereToSave() || !hasFreshTap()) return null;
  return pick;
}

/** Catches clicks on download links anywhere in the app. Safe to call twice. */
export function installDesktopSaveAs(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  // Most saves are a link made in code and clicked with link.click(), often
  // never added to the page, so no click reaches the document: catch those
  // at the source.
  const nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    const pick = shouldAsk(this);
    if (!pick) return nativeClick.call(this);
    void saveWithPicker(this, pick);
  };
  // Real taps on download links in the page.
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as Element | null;
      const link = target?.closest?.('a[download]') as HTMLAnchorElement | null;
      const pick = link ? shouldAsk(link) : null;
      if (!link || !pick || event.defaultPrevented) return;
      event.preventDefault();
      void saveWithPicker(link, pick);
    },
    true,
  );
}
