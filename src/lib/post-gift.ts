/**
 * A gift sent to a post. It climbs out of the post's tip button and drops into
 * the diamond's place, where it stays: the count beside it goes up as it lands.
 *
 * Only the sender sees the flight. Which gift each post got is kept on this
 * device, so the button still wears it the next time the post is on screen.
 */
import { useSyncExternalStore } from 'react';
import { loadGiftEngine } from '@/lib/live/gift-engine';
import { GIFT_TIERS, type GiftTierKey } from '@/lib/live/gift-tiers';
import { DHB_PRELISTING_USD } from '@/lib/dm-lock-price';

/** The piece of each big gift's show that stands for it on its own. The small ones have a picture by their own name. */
const PIECE: Partial<Record<GiftTierKey, string>> = {
  heart: 'heart', chocolate: 'box', bouquet: 'bouquet', crown: 'crown', champagne: 'bottle', magicRing: 'ring', spartans: 'helmet',
  supercar: 'car', party: 'popper', smokeOut: 'donut', moon: 'moon', iceOut: 'diamond', nice: 'lips', gold10: 'bars', ultimate: 'trophy',
};

/** A gift on its own, on a clear background. */
export const giftPicture = (key: GiftTierKey): string => key === 'applesauce' ? '/gift-show/clear/applesauce.png?v=2' : (PIECE[key] ? `/gift-show/art/${PIECE[key]}.webp?v=4` : `/gift-show/small/${key}.webp?v=6`);

const STORE = 'riftn.postGifts';
const MOST_KEPT = 300;
let kept: Map<string, GiftTierKey> | null = null;
const listeners = new Set<() => void>();

function gifts(): Map<string, GiftTierKey> {
  if (kept) return kept;
  kept = new Map();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    if (Array.isArray(saved)) {
      for (const [id, key] of saved) if (GIFT_TIERS.some((tier) => tier.key === key)) kept.set(String(id), key);
    }
  } catch { /* nothing kept, or no storage */ }
  return kept;
}

/** The gift now sits where the post's diamond was. */
export function wearPostGift(postId: string, key: GiftTierKey): void {
  const all = gifts();
  all.delete(postId);
  all.set(postId, key);
  while (all.size > MOST_KEPT) all.delete(all.keys().next().value as string);
  try { localStorage.setItem(STORE, JSON.stringify(Array.from(all))); } catch { /* it still shows until the page closes */ }
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/** A Public Chat line has a diamond too. Its place is kept apart from the posts'. */
export const chatLineGem = (messageId: string): string => `chat:${messageId}`;

/** A story's diamond, kept apart from the posts' the same way. */
export const storyGem = (storyId: string): string => `story:${storyId}`;

/** The last gift this person sent to a post from this device. */
export function usePostGift(postId?: string | number | null): GiftTierKey | undefined {
  const id = postId == null ? '' : String(postId);
  return useSyncExternalStore(subscribe, () => gifts().get(id), () => undefined);
}

/** A person's picture on their profile, where a gift sent from the profile lands. */
export const profileGem = (address: string): string => `profile:${address.toLowerCase()}`;

/** A private tip's place, kept apart the same way. */
export const dmTipGem = (messageId: string): string => `dm:${messageId}`;

/** What a private tip weighs in tokens. One paid in dollars is worth what they buy. */
export const dmTipSize = (amount: number, symbol?: string | null): number =>
  symbol === 'USDC' || symbol === 'USDT' ? Math.round(Number(amount) / DHB_PRELISTING_USD) : Number(amount);

/** A tip older than this has been seen: it doesn't fly again. */
const DM_TIP_NEW_MS = 60_000;
const dmFlights = new Map<string, number>();
/** Takes the one flight a private tip gets. The line can be drawn again under a new id as the tip settles. */
export function takeDmTipFlight(conversationId: string, amount: number, createdAt: string): boolean {
  const now = Date.now();
  const sent = new Date(createdAt).getTime();
  if (!(now - sent < DM_TIP_NEW_MS)) return false;
  const key = `${conversationId}:${Number(amount)}`;
  const last = dmFlights.get(key);
  // Our clock and the server's can differ by a few seconds.
  if (last != null && sent <= last + 5_000) return false;
  dmFlights.set(key, Math.max(now, sent));
  return true;
}

let inAir = '';
/** A gift is on its way to this diamond. A story waits for it to land. */
export function useGiftInAir(gemId: string): boolean {
  return useSyncExternalStore(subscribe, () => inAir === gemId, () => false);
}

/** Every place a post's diamond can be: the row under it, and the open post or viewer on top. */
function diamonds(postId: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-tip-post]')).filter((el) => {
    if (el.dataset.tipPost !== postId) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth;
  });
}

/** A diamond of this post is on screen for a gift to land in. */
export const canFlyToPost = (postId: string): boolean => diamonds(postId).length > 0;

/** The tip sheet takes this long to get out of the way. */
const SHEET_GONE_MS = 340;

/**
 * Flies the gift once the tip sheet has closed. `onLand` always runs, once:
 * when it arrives, or straight away when there is nowhere left to fly.
 */
export function flyGiftToPost(postId: string, key: GiftTierKey, onLand: () => void): void {
  let landed = false;
  inAir = postId;
  listeners.forEach((tell) => tell());
  const land = () => {
    if (landed) return;
    landed = true;
    if (inAir === postId) inAir = '';
    // A private tip shows the gift its own amount bought: nothing to remember.
    if (postId.startsWith('dm:')) listeners.forEach((tell) => tell());
    else wearPostGift(postId, key);
    onLand();
  };
  const engine = loadGiftEngine();
  window.setTimeout(() => {
    void engine.then((mod) => {
      const found = diamonds(postId);
      // The one nothing covers: an open post lies over its own card in the feed.
      const button = found.find((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint?.(r.left + r.width / 2, r.top + r.height / 2);
        return !!top && (el.contains(top) || top.contains(el));
      }) ?? found[found.length - 1];
      if (!mod || !button) return land();
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.dataset.postGiftFlight = '';
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000';
      document.body.appendChild(canvas);
      const flight = mod.flyInto(canvas, key, {
        target: () => {
          if (!button.isConnected) return null;
          return (button.querySelector('[data-tip-gem]') ?? button).getBoundingClientRect();
        },
        light: darkInk(button),
        onLand: land,
      });
      void flight.done.then(() => { canvas.remove(); land(); });
    }).catch(land);
  }, SHEET_GONE_MS);
}

/** The button is written in dark ink, so the page behind it is light. */
function darkInk(el: HTMLElement): boolean {
  const [r, g, b] = (getComputedStyle(el).color.match(/[\d.]+/g) ?? []).map(Number);
  return r + g + b < 300;
}
