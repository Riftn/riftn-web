import type { TFunction } from 'i18next';

const CALL_NOTICE = /^(?:[📞📹]\uFE0F?\s*(?:Voice|Video) call|📵\uFE0F?\s*(?:Missed (?:voice|video) call|(?:Voice|Video) call declined))$/iu;

/** Only messages emitted by the call flow should use the call card. */
export function isDmCallNotice(content: string | null | undefined): boolean {
  return !!content && (CALL_NOTICE.test(content.trim()) || !!parseEndedCallNote(content));
}

export interface CallNote {
  kind: 'started' | 'ended' | 'missed' | 'declined';
  video: boolean;
  /** Length of a call that connected, as it was written into the note. */
  duration: string | null;
}

// Call notices are stored as a shared English string, including in older chats.
function parseEndedCallNote(content: string): CallNote | null {
  const match = /^(?:[📞📹]\uFE0F?\s*)?(Voice|Video) call ended(?:\s*·\s*(\d+(?::\d{2}){1,2}))?$/iu.exec(content.trim());
  if (!match) return null;
  return { kind: 'ended', video: match[1].toLowerCase() === 'video', duration: match[2] ?? null };
}

// Written when a call is placed, before anyone has answered.
function parseStartedCallNote(content: string): CallNote | null {
  const match = /^[📞📹]\uFE0F?\s*(Voice|Video) call$/iu.exec(content.trim());
  return match ? { kind: 'started', video: match[1].toLowerCase() === 'video', duration: null } : null;
}

export function callTypeLabel(note: CallNote, t: TFunction): string {
  return note.video ? t('copy.7b79b4f67293', { defaultValue: 'Video call' }) : t('copy.8b968cce31a0', { defaultValue: 'Voice call' });
}

export function localizeDmCallPreview(
  message: { content?: string | null; msgType?: string; type?: string; undecryptable?: boolean; isDeleted?: boolean; lock?: unknown; destruct?: unknown } | null | undefined,
  t: TFunction,
): string | undefined {
  if (!message?.content || message.undecryptable || message.isDeleted || message.lock || message.destruct) return undefined;
  const type = message.msgType ?? message.type;
  if (type && type !== 'msg' && type !== 'text') return undefined;

  // Only the exact unanswered notices written by the call flow have preview labels.
  switch (message.content) {
    case '📵 Missed voice call':
    case '📵 Missed video call':
    case '📵 Voice call declined':
    case '📵 Video call declined': {
      const call = describeCallNote(message.content);
      const outcome = call.kind === 'declined' ? t('calls.declined') : t('calls.missed');
      return `📵 ${callTypeLabel(call, t)} · ${outcome}`;
    }
  }

  const note = parseEndedCallNote(message.content) ?? parseStartedCallNote(message.content);
  if (!note) return undefined;
  const icon = note.video ? '📹' : '📞';
  if (note.kind === 'started') return icon + ' ' + callTypeLabel(note, t);
  const label = t('calls.ended', 'Call ended');
  const preview = icon + ' ' + callTypeLabel(note, t) + ' · ' + label;
  return note.duration ? preview + ' · ' + note.duration : preview;
}

/** Reads a call note back into what happened. The notes are written in English by the call flow. */
export function describeCallNote(content: string): CallNote {
  const ended = parseEndedCallNote(content);
  if (ended) return ended;
  const video = /^📹/u.test(content) || /video/i.test(content);
  if (/declined/i.test(content)) return { kind: 'declined', video, duration: null };
  if (/^📵/u.test(content) || /missed/i.test(content)) return { kind: 'missed', video, duration: null };
  return { kind: 'started', video, duration: null };
}

// Classify only the already opened body. Never recover a call from another
// row, an inbox preview, an attachment caption or a hidden message.
export function shouldShowCallCard(message: {
  content?: string | null;
  msgType?: string;
  isDeleted?: boolean;
  undecryptable?: boolean;
  lock?: unknown;
  destruct?: unknown;
  encMedia?: unknown;
  mediaUrls?: readonly unknown[];
  tipAmount?: number | null;
  tipTxHash?: string | null;
  tipSymbol?: string | null;
  paymentStatus?: string | null;
  paymentTxHash?: string | null;
}): boolean {
  const { content, msgType } = message;
  if (typeof content !== 'string' || !content || message.isDeleted || message.undecryptable ||
      message.lock || message.destruct || message.encMedia || message.mediaUrls?.length) return false;

  if (message.tipAmount != null || message.tipTxHash) return false;

  // A standalone tip normally has an empty body and payment metadata.
  // Only an exact completed call can override a stray tip tag.
  if (msgType === 'tip') {
    return !message.tipSymbol && !message.paymentStatus &&
      !message.paymentTxHash && !!parseEndedCallNote(content);
  }
  if (msgType && msgType !== 'msg' && msgType !== 'text') return false;
  return isDmCallNotice(content);
}
