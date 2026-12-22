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

/** A gift this tab paid for, to play over the whole window. */
export interface SentGift {
  amount: number;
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

/**
 * Plays a paid gift over the whole window, for a tip sent from somewhere the
 * live's own player is not: a card in the feed, a menu, Stories. The stage
 * belongs to the app, not to the sheet that sent the tip, so the gift plays to
 * its end whatever closes behind it.
 */
export function playSentGift(gift: SentGift, now = Date.now()): void {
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
