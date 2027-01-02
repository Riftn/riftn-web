import { deleteDmLines, reconcileDmLines } from './dm-deletion';
import type { DmMessage } from '@/lib/api/dehub/dm';

export interface MessagePage {
  items: DmMessage[];
  totalCount: number;
  hasMore: boolean;
}

export interface MessageHistory {
  pages: MessagePage[];
  pageParams: number[];
}

export function messageHistoryItems(pages: MessagePage[]): DmMessage[] {
  const seen = new Set<string>();
  return pages.flatMap(page => page.items).filter(message => {
    if (seen.has(message._id)) return false;
    seen.add(message._id);
    return true;
  });
}

/** Redact stale copies and quotes before display, keeping server pagination intact. */
export function visibleDmLines(pages: MessagePage[], removedIds: ReadonlySet<string>, deletedIds?: ReadonlySet<string>): DmMessage[] {
  const deleted = new Set(deletedIds);
  for (const page of pages) {
    for (const m of page.items) {
      if (m.isDeleted && !m.destruct?.marker) deleted.add(m._id);
    }
  }
  const items = messageHistoryItems(pages);
  const visible = removedIds.size ? deleteDmLines(items, removedIds, true) : items;
  return deleted.size ? deleteDmLines(visible, deleted, false) : visible;
}

/** A full head with no overlap needs ordinary pagination to recover a burst. */
export function needsMessageHistoryRecovery(old: MessageHistory, head: MessagePage): boolean {
  const stored = new Set(messageHistoryItems(old.pages)
    .filter(message => !message._id.startsWith('temp-')).map(message => message._id));
  return head.hasMore && stored.size > 0 && head.items.length > 0
    && !head.items.some(message => stored.has(message._id));
}

/*
 * Lines this device just sent, by server id. A refresh can be answered from
 * before the line was saved (the send itself often reconnects the socket,
 * which reloads the thread), and by then the line already carries its server
 * id, so "keep anything still temp-" no longer covers it: the reply vanished
 * until a manual refresh. Kept for two minutes, long past any such race.
 */
const recentlySent = new Map<string, number>();
const RECENT_SEND_MS = 120_000;

export function markRecentlySent(id: string): void {
  if (!id || id.startsWith('temp-')) return;
  const now = Date.now();
  recentlySent.set(id, now);
  for (const [key, at] of recentlySent) if (now - at > RECENT_SEND_MS) recentlySent.delete(key);
}

export function isRecentlySent(id: string): boolean {
  const at = recentlySent.get(id);
  if (at === undefined) return false;
  if (Date.now() - at > RECENT_SEND_MS) { recentlySent.delete(id); return false; }
  return true;
}

// The upload-complete event can beat the original HTTP response or a page fetch.
export function keepCompletedVoice(previous: DmMessage | undefined, incoming: DmMessage): DmMessage {
  if (!previous || previous._id !== incoming._id || previous.msgType !== 'voice' ||
      previous.uploadStatus !== 'success' || incoming.uploadStatus !== 'pending' ||
      incoming.isDeleted || incoming.destruct?.marker || !previous.mediaUrls?.length) return incoming;
  return {
    ...incoming, uploadStatus: previous.uploadStatus, mediaUrls: previous.mediaUrls,
    encMedia: previous.encMedia ?? incoming.encMedia,
    voiceDuration: previous.voiceDuration ?? incoming.voiceDuration,
  };
}

/** Merge a newest-page refresh without replacing loaded history or pending sends. */
export function mergeMessageHead(old: MessageHistory, head: MessagePage, startedAt: number): MessageHistory {
  if (!old.pages.length) return { pages: [head], pageParams: [0] };
  const stored = new Map(messageHistoryItems(old.pages).map(message => [message._id, message]));
  const deleted = new Set<string>();
  for (const m of [...stored.values(), ...head.items]) {
    if (m.isDeleted && !m.destruct?.marker) deleted.add(m._id);
  }
  const freshIds = new Set(head.items.map(message => message._id));
  const times = head.items.map(message => Date.parse(message.createdAt)).filter(Number.isFinite);
  const oldest = head.hasMore ? (times.length ? Math.min(...times) : Infinity) : -Infinity;
  const keepMissing = (message: DmMessage) => {
    const time = Date.parse(message.createdAt);
    return message._id.startsWith('temp-') || isRecentlySent(message._id) || !Number.isFinite(time) || time < oldest || time > startedAt;
  };
  const fresh = head.items.map(message => {
    const previous = stored.get(message._id);
    const line = keepCompletedVoice(previous, message);
    return previous?.isRead && !line.isRead ? { ...line, isRead: true } : line;
  });
  const first = [...fresh, ...old.pages[0].items.filter(message => !freshIds.has(message._id) && keepMissing(message))]
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  const seen = new Set<string>();
  const pages = old.pages.map((page, index) => ({
    ...page,
    ...(index === 0 ? { totalCount: head.totalCount, hasMore: head.hasMore } : {}),
    items: (index === 0 ? first : page.items.filter(message => !freshIds.has(message._id) && keepMissing(message)))
      .filter(message => {
        if (seen.has(message._id)) return false;
        seen.add(message._id);
        return true;
      }),
  }));
  if (deleted.size) {
    const ids = { hidden: new Set<string>(), deleted };
    for (const page of pages) page.items = reconcileDmLines(page.items, ids);
  }
  return { ...old, pages };
}

/** New messages shift offset pagination; count unique persisted rows, not pages. */
export function nextMessagePage(pages: MessagePage[]): number | undefined {
  if (!pages[pages.length - 1]?.hasMore) return undefined;
  return messageHistoryItems(pages).filter(message => !message._id.startsWith('temp-')).length / 30;
}
