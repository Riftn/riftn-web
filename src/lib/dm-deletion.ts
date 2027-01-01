import type { DmMessage } from './api/dehub/dm';
import type { DmDestruct } from './dm-destruct';

// Keep only the fields needed to place the marker in the thread. Spreading the
// old line would keep quotes, translated originals and attachment keys.
export function deletedDmLine(m: DmMessage, opened = m.destruct?.marker ? m.destruct : null): DmMessage {
  return {
    _id: m._id, clientKey: m.clientKey, conversation: m.conversation,
    sender: m.sender, author: m.author, createdAt: m.createdAt, updatedAt: m.updatedAt,
    isRead: m.isRead, isDeleted: true, msgType: 'msg', content: '', mediaUrls: [],
    voiceDuration: null, isEdited: false, editedAt: null, isForwarded: false, replyTo: null,
    paymentStatus: null, paymentTxHash: null, tipAmount: null, tipSymbol: null,
    destruct: opened ? { ...opened, marker: true } : null,
  };
}

export function deleteDmLines(
  items: DmMessage[], ids: ReadonlySet<string>, remove: boolean, opened?: DmDestruct | null,
): DmMessage[] {
  return items.filter(m => !remove || !ids.has(m._id)).map(m => {
    if (ids.has(m._id)) return deletedDmLine(m, opened);
    if (!m.replyTo || !ids.has(m.replyTo._id)) return m;
    const replyTo = opened && !remove ? {
      _id: m.replyTo._id, sender: m.replyTo.sender, msgType: m.replyTo.msgType,
      content: '', mediaUrls: [], voiceDuration: null, destruct: { ...opened, marker: true },
    } : null;
    return { ...m, replyTo };
  });
}

// Share deletion knowledge between the inbox, dock and remounted threads.
// Keep it scoped to this query client and account, never to a message id alone.
type Deletions = { hidden: Set<string>; deleted: Set<string> };
const byClient = new WeakMap<object, Map<string, Deletions>>();

export function dmDeletions(client: object, account: string | undefined, thread: string): Deletions {
  let index = byClient.get(client);
  if (!index) byClient.set(client, index = new Map());
  const key = JSON.stringify([account?.toLowerCase(), thread]);
  let ids = index.get(key);
  if (!ids) {
    ids = { hidden: new Set(), deleted: new Set() };
    index.set(key, ids);
  }
  return ids;
}

export function reconcileDmLines(items: DmMessage[], ids: Deletions): DmMessage[] {
  for (const m of items) {
    if (m.isDeleted && !m.destruct?.marker) ids.deleted.add(m._id);
  }
  const visible = ids.hidden.size ? deleteDmLines(items, ids.hidden, true) : items;
  return ids.deleted.size ? deleteDmLines(visible, ids.deleted, false) : visible;
}
