import { apiCall } from './api/dehub/core';
import { createConversation } from './api/dehub/dm';
import { emitSendMessage } from './api/dehub/dm-socket';
import { prepareOutgoing } from './dm-e2ee/keys';

/**
 * Private broadcasts from a Friends list: one message sent as separate 1:1
 * chats, so nobody sees who else got it and replies stay private. The server
 * holds the limits (50 people a send, 3 sends and 150 people a day, the same
 * message once a day) and skips blocked people, closed DMs, paid DMs and
 * anyone who opted out. This file only asks it, then sends one at a time.
 */
export type BroadcastKind = 'message' | 'share';
export type BroadcastSkip = 'invalid' | 'self' | 'blocked' | 'closed' | 'paid' | 'opted_out';
export const LIST_MESSAGE_MAX = 1000;
export const LIST_PER_SEND = 50;

export interface BroadcastPlan {
  id: string | null;
  allowed: string[];
  skipped: { address: string; reason: BroadcastSkip }[];
  perBroadcast: number;
  perDay: number;
  recipientsPerDay: number;
  broadcastsLeft: number;
  recipientsLeft: number;
}

export class BroadcastRefused extends Error {
  constructor(message: string, readonly code: string) { super(message); }
}

/** One message line: a note above the link, like every other share in chat. */
export function broadcastText(kind: BroadcastKind, text: string, link?: string) {
  const note = text.trim().slice(0, LIST_MESSAGE_MAX);
  if (kind === 'share' && link) return note ? `${note}\n${link}` : link;
  return note;
}

/** The same message to the same lists counts once a day; case and spacing don't make it new. */
export async function broadcastHash(kind: BroadcastKind, message: string) {
  const norm = `${kind}:${message.replace(/\s+/g, ' ').trim().toLowerCase()}`;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(norm));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** People counted once, lower case, the sender left out. */
export function uniqueRecipients(addresses: string[], me?: string | null) {
  const self = (me || '').toLowerCase();
  return [...new Set(addresses.map((a) => a.toLowerCase()))].filter((a) => /^0x[0-9a-f]{40}$/.test(a) && a !== self);
}

async function reserve(kind: BroadcastKind, message: string, recipients: string[], dryRun: boolean): Promise<BroadcastPlan> {
  try {
    const res = await apiCall<{ result: BroadcastPlan }>('/api/dm/broadcast/reserve', {
      method: 'POST',
      body: { kind, contentHash: await broadcastHash(kind, message), recipients, dryRun },
      requiresAuth: true,
    });
    return res.result;
  } catch (error) {
    const e = error as Error & { httpStatus?: number; errorCode?: string };
    if (e.httpStatus === 429 || e.httpStatus === 400) throw new BroadcastRefused(e.message, e.errorCode || 'refused');
    throw error;
  }
}

/** Who would get it and what is left today. Records nothing. */
export const previewBroadcast = (kind: BroadcastKind, message: string, recipients: string[]) => reserve(kind, message, recipients, true);

export type SendOutcome = 'sent' | 'failed';

/** Reserve, then send each private message in turn. Stops when `shouldContinue` says so. */
export async function sendBroadcast(
  kind: BroadcastKind,
  message: string,
  recipients: string[],
  shouldContinue: () => boolean,
  onProgress?: (address: string, outcome: SendOutcome) => void,
) {
  const plan = await reserve(kind, message, recipients, false);
  const results: Record<string, SendOutcome> = {};
  for (const address of plan.allowed) {
    if (!shouldContinue()) break;
    try {
      const conversation = await createConversation(address);
      if (!/^[a-f0-9]{24}$/i.test(conversation.id)) throw new Error('Conversation unavailable');
      const wire = await prepareOutgoing(address, message);
      await emitSendMessage({ dmId: conversation.id, content: wire.content, type: 'msg' });
      results[address] = 'sent';
    } catch {
      results[address] = 'failed';
    }
    onProgress?.(address, results[address]);
  }
  return { plan, results };
}
