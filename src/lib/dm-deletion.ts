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

// Ordinary deletes leave no row. Only an opened private attachment has a receipt.
export function deleteDmLines(
  items: DmMessage[], ids: ReadonlySet<string>, opened?: DmDestruct,
): DmMessage[] {
  return items.filter(m => opened || !ids.has(m._id)).map(m => {
    if (opened && ids.has(m._id)) return deletedDmLine(m, opened);
    if (!m.replyTo || !ids.has(m.replyTo._id)) return m;
    const replyTo = opened ? {
      _id: m.replyTo._id, sender: m.replyTo.sender, msgType: m.replyTo.msgType,
      content: '', mediaUrls: [], voiceDuration: null, destruct: { ...opened, marker: true },
    } : null;
    return { ...m, replyTo };
  });
}
