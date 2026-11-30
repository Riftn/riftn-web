/**
 * Screen share in a 1:1 call
 * ==========================
 * A browser can send one camera per Agora client, so a shared screen goes out
 * from a second client in the same `dm-call-<id>` room. Its uid comes from the
 * sharer's wallet with the top bit set, so the other side knows a screen from
 * a person without any extra signalling, and it never collides with a group
 * call uid (those stay below 2^31).
 *
 * The screen client joins on the first share and stays in the room until the
 * call ends. Leaving early would look like the other person hanging up to an
 * older client, which ends the call on "user-left".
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
