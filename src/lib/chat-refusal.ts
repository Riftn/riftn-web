import { translateCopy } from '@/i18n/copy';
import { spanText } from '@/lib/short-span';

/** What the chat server sends back when it refuses a message. */
export interface ChatRefusalPayload {
  message?: string;
  code?: string;
  rule?: string;
  retryAfterSeconds?: number;
}

/** "3 min" / "40s": the wait in a slow-down message. */
export function formatChatWait(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  return s >= 60 ? spanText({ minute: Math.ceil(s / 60) }, { roomy: true }) : spanText({ second: s });
}

/**
 * The line to show for a refused chat message. The main chat's anti-flood
 * ("slow down") is said in the viewer's own words with the wait; everything
 * else is the server's own reason.
 */
export function chatRefusalText(data: ChatRefusalPayload | null | undefined): string {
  if (data?.code === 'SLOW_DOWN' && typeof data.retryAfterSeconds === 'number') {
    return translateCopy('copy.chatSlowDown', {
      defaultValue: 'Slow down! Too many messages in a row. Try again in {{wait}}, or wait for someone else to reply.',
      wait: formatChatWait(data.retryAfterSeconds),
    });
  }
  if (data?.code === 'COMMUNITY_MUTED' && typeof data.retryAfterSeconds === 'number') {
    return communityMuteText({ until: Date.now() + data.retryAfterSeconds * 1000 });
  }
  // Public Chat: outside links are for moderators (Requests edae9336).
  if (data?.code === 'AUTOMOD' && data.rule === 'links') {
    return translateCopy('publicChat.linksForMods', {
      defaultValue: 'Links in Public Chat are for moderators. Remove the link to send.',
    });
  }
  return data?.message || translateCopy('copy.4e957da5c208', { defaultValue: 'Message was not sent' });
}

/** "7 days" / "5 hours": how long a community mute has left. */
export function formatMuteWait(until: number, now = Date.now()): string {
  const ms = Math.max(0, until - now);
  const hours = Math.ceil(ms / 3_600_000);
  if (hours <= 24) {
    return hours <= 1
      ? translateCopy('publicChat.muteHour', { defaultValue: '1 hour' })
      : translateCopy('publicChat.muteHours', { defaultValue: '{{count}} hours', count: hours });
  }
  const days = Math.ceil(ms / 86_400_000);
  return days === 1
    ? translateCopy('publicChat.muteDay', { defaultValue: '1 day' })
    : translateCopy('publicChat.muteDays', { defaultValue: '{{count}} days', count: days });
}

/**
 * What someone the community voted out of Public Chat is told: muted by
 * decentralized moderation, and how long is left.
 */
export function communityMuteText(mute: { until: number; message?: string }): string {
  return translateCopy('publicChat.communityMuted', {
    defaultValue: "Muted by decentralized moderation. The community didn't like your input! Try again in {{wait}}.",
    wait: formatMuteWait(mute.until),
  });
}

/**
 * The server took the connection as signed out. Not the person's doing: the
 * connection came back with an expired token. Callers sign in again and retry
 * instead of showing it. Older servers send only the message, no code.
 */
export const isAuthRefusal = (data: ChatRefusalPayload | null | undefined): boolean =>
  data?.code === 'AUTH_REQUIRED' || /^authentication required\.?$/i.test(String(data?.message || '').trim());

/** An error the chat already showed the user, so callers should not toast it again. */
export class ShownChatError extends Error {
  readonly shown = true;
}

export const wasShownToUser = (err: unknown): boolean => !!(err as { shown?: boolean } | null)?.shown;

/** Public Chat refused an offer to sell tokens: the message goes away instead of waiting as a draft. */
export const isSaleRefusal = (data: ChatRefusalPayload | null | undefined): boolean =>
  data?.code === 'AUTOMOD' && data.rule === 'selling';

/** A refused sale. The toast said why; nothing is left to retry. */
export class SaleRefusedError extends ShownChatError {}
