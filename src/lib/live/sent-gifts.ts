/**
 * The tips this tab sent, by the key each was paid with.
 *
 * The room hears a tip the moment it is paid, which can be before the sender's
 * own request has answered. The receipt ends with the key (a tip paid on
 * chain is noted by its transaction), so the room's copy is told apart from a tip the same person sent on another device, which has
 * played nothing here yet and must.
 */
const keys: string[] = [];
const MAX_KEYS = 64;

export function noteSentGift(key: string): void {
  const k = key.toLowerCase();
  if (keys.includes(k)) return;
  keys.push(k);
  if (keys.length > MAX_KEYS) keys.shift();
}

export function sentFromHere(receipt: string | undefined): boolean {
  const r = receipt?.toLowerCase();
  return !!r && keys.some((k) => r === k || r.endsWith(`:${k}`));
}

/** A gift this tab paid for. */
export interface SentGift {
  amount: number;
  selectedTier?: string;
  username?: string;
  avatarImageUrl?: string;
  address?: string;
  faceName?: string;
  message?: string;
}

/** A gift still waiting for the stage this long after it was paid is not played: late is worse than never. */
const STALE_MS = 12_000;
const MAX_WAITING = 3;

let stage: ((gift: SentGift) => void) | null = null;
let wanted = false;
const waiting: { gift: SentGift; at: number }[] = [];
const watchers = new Set<() => void>();

/**
 * Gets the whole-window stage ready. Called when the tip sheet of a live
 * opens, so the stage and its drawings are here before the gift is paid.
 */
export function warmSentGiftStage(): void {
  if (wanted) return;
  wanted = true;
  for (const tell of Array.from(watchers)) tell();
}

export const sentGiftStageWanted = (): boolean => wanted;

export function watchSentGiftStage(tell: () => void): () => void {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
}

/** A live's video on screen that plays gifts on its picture: the live's own player, its card in the feed, Stories. */
export interface LiveVideoStage {
  play: (gift: SentGift) => void;
  /** How much of the picture is in view, 0 to 1. 0 when it cannot play now. */
  shown: () => number;
}

const videos = new Map<string, LiveVideoStage[]>();
/** Less of the picture than this in view and the gift would play mostly off screen. */
const MIN_SHOWN = 0.3;

/** How much of `el` is inside the window, 0 to 1. */
export function shownShare(el: HTMLElement | null | undefined): number {
  if (!el || typeof window === 'undefined' || document.visibilityState === 'hidden') return 0;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return 0;
  const w = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
  const h = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
  return w > 0 && h > 0 ? (w * h) / (r.width * r.height) : 0;
}

/** A live's video joins as the place gifts paid to its creator play. Returns the leave. */
export function openLiveVideoStage(creator: string | undefined, video: LiveVideoStage): () => void {
  const key = creator?.toLowerCase();
  if (!key) return () => undefined;
  videos.set(key, [...(videos.get(key) ?? []), video]);
  return () => {
    const left = (videos.get(key) ?? []).filter((v) => v !== video);
    if (left.length) videos.set(key, left);
    else videos.delete(key);
  };
}

/** The creator's live video to play on: the one most in view, the newest of equals (the one on top). */
function liveVideoFor(creator: string | undefined): LiveVideoStage | null {
  let best: LiveVideoStage | null = null;
  let most = MIN_SHOWN;
  for (const video of videos.get(creator?.toLowerCase() ?? '') ?? []) {
    const shown = video.shown();
    if (shown >= most) { best = video; most = shown; }
  }
  return best;
}

/**
 * Plays a gift its sender just paid for. On the creator's live video when one
 * is on screen (the card in the feed the tip was sent from, Stories), so the
 * sender sees it where everyone else does. Over the whole window only when no
 * video of that live is in view (a menu, a profile). That stage belongs to the
 * app, not to the sheet that sent the tip, so the gift plays to its end
 * whatever closes behind it.
 */
export function playSentGift(gift: SentGift, creator?: string, now = Date.now()): void {
  const video = liveVideoFor(creator);
  if (video) return video.play(gift);
  warmSentGiftStage();
  if (stage) return stage(gift);
  waiting.push({ gift, at: now });
  if (waiting.length > MAX_WAITING) waiting.shift();
}

/** The stage is up: it plays what was paid while it loaded, then every gift after. */
export function openSentGiftStage(play: (gift: SentGift) => void, now = Date.now()): () => void {
  stage = play;
  for (const held of waiting.splice(0)) if (now - held.at <= STALE_MS) play(held.gift);
  return () => { if (stage === play) stage = null; };
}
