/**
 * The tips this tab sent, by the key each was paid with.
 *
 * The room hears a tip the moment it is paid, which can be before the sender's
 * own request has answered. The receipt ends with the key, so the room's copy
 * is told apart from a tip the same person sent on another device, which has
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
  return !!r && keys.some((k) => r.endsWith(`:${k}`));
}
