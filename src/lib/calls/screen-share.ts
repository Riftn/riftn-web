/**
 * Screen share in a call (1:1 or group)
 * =====================================
 * A browser can send one camera per Agora client, so a shared screen goes out
 * from a second client in the same room (`dm-call-<id>` or `group-call-<id>`). Its uid comes from the
 * sharer's wallet with the top bit set, so the other side knows a screen from
 * a person without any extra signalling, and it never collides with a group
 * call uid (those stay below 2^31).
 *
 * In a 1:1 call the screen client joins on the first share and stays in the
 * room until the call ends. Leaving early would look like the other person
 * hanging up to an older client, which ends the call on "user-left". A group
 * room has no such rule, so there the screen client leaves when sharing stops.
 */
export function callScreenUid(wallet: string): number {
  const base = (parseInt(wallet.toLowerCase().slice(2, 10), 16) >>> 1) || 1;
  return (base | 0x80000000) >>> 0;
}

/** Is this Agora uid the screen of the given wallet? */
export function isCallScreenUid(uid: unknown, wallet: string | null | undefined): boolean {
  if (!wallet) return false;
  return (Number(uid) >>> 0) === callScreenUid(wallet);
}

/** Can this browser pick a screen to share? Phones have no screen picker. */
export function canShareScreen(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') return false;
  return !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/** Is this Agora uid somebody's shared screen (top bit set), whoever's it is? */
export function isScreenUid(uid: unknown): boolean {
  return ((Number(uid) >>> 0) & 0x80000000) !== 0;
}

/** The person uid (group rooms) under a screen uid: the same wallet without the top bit. */
export function screenOwnerUid(uid: unknown): number {
  return (Number(uid) >>> 0) & 0x7fffffff;
}
