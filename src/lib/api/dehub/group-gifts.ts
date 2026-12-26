import { apiCall } from './core';
import { ensureWalletSession } from '@/lib/wallet-session';
import type { AppTokenPerson } from './app-tokens';

/** A gift in a group chat: Tokens split into equal shares for the first people who take one. */
export interface GroupGift {
  id: string;
  communityId: string;
  /** A gift tier's key (lib/live/gift-tiers). */
  tier: string;
  sender: AppTokenPerson;
  amount: string;
  share: string;
  people: number;
  taken: number;
  /** The newest people with a share, newest first. */
  faces: AppTokenPerson[];
  mine: boolean;
  open: boolean;
  endsAt: string;
}

export interface GroupGiftAnswer { gift: GroupGift; balance: string }

const base = '/api/app-tokens/group-gifts';

/** Group membership is read with your own signed wallet session. */
async function session(walletAddress: string): Promise<string> {
  const held = await ensureWalletSession(walletAddress.toLowerCase());
  if (!held) throw new Error('no session');
  return held.token;
}

export async function sendGroupGift(walletAddress: string, input: { communityId: string; tier: string; amount: string; people: number; key: string }): Promise<GroupGiftAnswer> {
  return apiCall(base, { method: 'POST', requiresAuth: true, body: { ...input, walletSession: await session(walletAddress) } });
}

export async function claimGroupGift(walletAddress: string, id: string): Promise<GroupGiftAnswer> {
  return apiCall(`${base}/${encodeURIComponent(id)}/claim`, { method: 'POST', requiresAuth: true, body: { walletSession: await session(walletAddress) } });
}

/** Takes back a gift whose message never made it into the chat. */
export function cancelGroupGift(id: string): Promise<GroupGiftAnswer> {
  return apiCall(`${base}/${encodeURIComponent(id)}/cancel`, { method: 'POST', requiresAuth: true });
}

let waiting: { signedIn: boolean; ids: Set<string>; answer: Promise<Map<string, GroupGift>> } | null = null;

/** Reads one gift. Cards on screen together share a request. */
export async function readGroupGift(id: string, signedIn: boolean): Promise<GroupGift | null> {
  if (!waiting || waiting.signedIn !== signedIn || waiting.ids.size >= 50) {
    const ids = new Set<string>();
    const answer = new Promise(resolve => setTimeout(resolve, 30)).then(async () => {
      if (waiting?.ids === ids) waiting = null;
      const { gifts } = await apiCall<{ gifts: GroupGift[] }>(base, { params: { ids: [...ids].join(',') }, requiresAuth: signedIn });
      return new Map(gifts.map(gift => [gift.id, gift]));
    });
    waiting = { signedIn, ids, answer };
  }
  waiting.ids.add(id);
  return (await waiting.answer).get(id) ?? null;
}
