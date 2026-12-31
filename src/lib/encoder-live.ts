/**
 * The live being sent from OBS or another encoder. It runs on without this
 * page, so closing its window used to leave no way back to the chat, the
 * settings or End. Kept for every tab; the stream key is never saved.
 */
const KEY = 'riftn.encoder-live';
const CHANGED = 'riftn:encoder-live';
const KEEP_MS = 24 * 60 * 60_000;

export interface EncoderLive {
  tokenId: string;
  streamId: string;
  hlsUrl?: string;
  playbackId?: string;
  provider?: string;
  isPrivate?: boolean;
  /** A minted live: its replay is kept whole. */
  whole?: boolean;
  address: string;
  at: number;
}

export function readEncoderLive(now = Date.now()): EncoderLive | null {
  try {
    const live = JSON.parse(localStorage.getItem(KEY) || 'null') as EncoderLive | null;
    return live?.streamId && live.tokenId && now - live.at < KEEP_MS ? live : null;
  } catch {
    return null;
  }
}

export const hasEncoderLive = () => readEncoderLive() !== null;

export function saveEncoderLive(live: Omit<EncoderLive, 'at'>): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...live, at: Date.now() })); } catch { /* storage off */ }
  window.dispatchEvent(new Event(CHANGED));
}

/** Only this live: a newer one started in another tab stays. */
export function clearEncoderLive(streamId: string): void {
  try {
    if (readEncoderLive()?.streamId === streamId) localStorage.removeItem(KEY);
  } catch { /* storage off */ }
  window.dispatchEvent(new Event(CHANGED));
}

export function watchEncoderLive(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** The one window showing the encoder's live hides the way back to itself. */
let shown = 0;
export function encoderWindowOpen(): () => void {
  shown += 1;
  window.dispatchEvent(new Event(CHANGED));
  return () => {
    shown -= 1;
    window.dispatchEvent(new Event(CHANGED));
  };
}
export const isEncoderWindowOpen = () => shown > 0;
