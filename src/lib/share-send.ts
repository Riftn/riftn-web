/**
 * Sends what is in the Share sheet to the people and groups picked there: a
 * Riftn link with a note, or photos, files and words from another app.
 */
import { emitCreateAndStart, emitSendMessage, waitForDmSocket } from '@/lib/api/dehub/dm-socket';
import { getAccountInfo, uploadChatImage } from '@/lib/api/dehub';
import { validateAttachment } from '@/lib/attachments';
import { DM_MEDIA_LIMITS, fileTooBigMessage } from '@/lib/chat-file-limits';
import { insertCommunityChatMessage, type CommunityChatSender } from '@/lib/community-chat-send';
import { reportCommunityChatMessage } from '@/lib/community-chat-notify';
import { CHAT_LIMIT } from '@/lib/community-tools';
import { prepareOutgoing } from '@/lib/dm-e2ee/keys';
import { DM_PHOTO_BATCH_LIMIT } from '@/lib/dm-e2ee/media';
import { shrinkPhotoForUpload } from '@/lib/photo-upload-prep';
import { PaidChatError, shareToMany, type ShareOutcome } from '@/lib/share-to-many';

export type ShareTarget =
  | { kind: 'group'; id: string; name: string }
  | { kind: 'person'; address: string; name: string; username?: string; userId?: string; conversationId?: string };

export const shareTargetKey = (to: ShareTarget) => (to.kind === 'group' ? `group:${to.id}` : `person:${to.address.toLowerCase()}`);

export interface ShareSender {
  wallet: string;
  userId: string;
  profile: CommunityChatSender;
}

/** Kept while the sheet is open, so sending again after a failure never repeats what already went. */
export class ShareProgress {
  done = new Map<string, number>();
  private batchIds = new Map<string, string>();
  /** The same id for the same photos to the same person, however often they are sent. */
  batchId(key: string, index: number): string {
    const slot = `${key}#${index}`;
    const id = this.batchIds.get(slot) ?? crypto.randomUUID().replace(/-/g, '');
    this.batchIds.set(slot, id);
    return id;
  }
}

/** A file this chat can't take, in words for the sender. */
export class ShareFileError extends Error {}

const kindOf = (file: File) => (file.type || '').split('/')[0];

/** The files as a chat takes them: big photos made smaller, web pages packed, anything too big refused. */
export async function prepareShareFiles(files: File[]): Promise<File[]> {
  const ready: File[] = [];
  for (const file of files) {
    if (/\.html?$/i.test(file.name)) {
      const { archiveHtml } = await import('@/lib/chat-html-archive');
      ready.push(await archiveHtml(file, new AbortController().signal));
      continue;
    }
    const kind = kindOf(file);
    if (kind === 'image' || kind === 'video' || kind === 'audio') {
      const small = kind === 'image' ? await shrinkPhotoForUpload(file) : file;
      if (small.size > DM_MEDIA_LIMITS[kind]) throw new ShareFileError(fileTooBigMessage(DM_MEDIA_LIMITS[kind]));
      ready.push(small);
      continue;
    }
    const check = validateAttachment(file);
    if (check.ok === false) throw new ShareFileError(check.error);
    ready.push(file);
  }
  return ready;
}

type DmPart = { words: string; files: File[] };

/** Photos go together, everything else one by one, and the words sit on the first. */
export function dmParts(words: string, files: File[]): DmPart[] {
  const parts: DmPart[] = [];
  for (const file of files) {
    const last = parts[parts.length - 1];
    if (kindOf(file) === 'image' && last && kindOf(last.files[0]) === 'image' && last.files.length < DM_PHOTO_BATCH_LIMIT) last.files.push(file);
    else parts.push({ words: parts.length ? '' : words, files: [file] });
  }
  return parts.length ? parts : [{ words, files: [] }];
}

// The socket's answer to "open a chat" doesn't say whose chat it is, so they are opened one at a time.
let opening: Promise<unknown> = Promise.resolve();
function openChat(to: Extract<ShareTarget, { kind: 'person' }>): Promise<string> {
  const run = opening.then(async () => {
    let userId = to.userId;
    if (!userId) userId = await getAccountInfo(to.address).then((info) => info._id || to.address).catch(() => to.address);
    const chat = await emitCreateAndStart(userId!);
    if (!chat?._id) throw new Error('Could not open the chat');
    if (chat.dmFee?.required && !chat.dmFee.hasFreeAccess && chat.dmFee.fee > 0) throw new PaidChatError();
    return chat._id;
  });
  opening = run.catch(() => {});
  return run;
}

export async function sendShare({ words, files, targets, me, progress }: {
  words: string;
  /** Already through `prepareShareFiles`. */
  files: File[];
  targets: ShareTarget[];
  me: ShareSender;
  progress: ShareProgress;
}): Promise<{ outcomes: Map<string, ShareOutcome>; chatIds: string[] }> {
  const people = targets.filter((to) => to.kind === 'person');
  const groups = targets.filter((to) => to.kind === 'group');
  const chatIds = new Map<string, string>();
  const listed = <T extends ShareTarget>(list: T[]) => list.map((to) => ({ key: shareTargetKey(to), to }));

  const toPerson = async (to: Extract<ShareTarget, { kind: 'person' }>, part: DmPart, index: number) => {
    const key = shareTargetKey(to);
    const dmId = chatIds.get(key) ?? to.conversationId ?? await openChat(to);
    chatIds.set(key, dmId);
    if (!part.files.length) {
      const wire = await prepareOutgoing(to.address, part.words);
      await emitSendMessage({ dmId, content: wire.content, type: 'msg' });
      return;
    }
    const { uploadDmMedia, uploadDmPhotos } = await import('@/lib/dm-e2ee/media-send');
    const common = { peerAddress: to.address, caption: part.words };
    if (part.files.length > 1) await uploadDmPhotos(part.files, dmId, me.userId, { ...common, batchId: progress.batchId(key, index) });
    else await uploadDmMedia(part.files[0], dmId, me.userId, { ...common, msgType: 'media' });
  };

  // One upload serves every group.
  const uploads = new Map<File, Promise<string>>();
  const photoUrl = (file: File) => {
    const known = uploads.get(file) ?? uploadChatImage(file).then((up) => up.url);
    uploads.set(file, known);
    return known;
  };
  const groupParts = files.length ? files.map((file, i) => ({ words: i ? '' : words, file })) : [{ words, file: undefined }];
  const toGroup = async (to: Extract<ShareTarget, { kind: 'group' }>, part: { words: string; file?: File }) => {
    const { data, error } = await insertCommunityChatMessage<{ id: string }>({
      communityId: to.id,
      walletAddress: me.wallet,
      content: part.words.slice(0, CHAT_LIMIT),
      sender: me.profile,
      ...(part.file ? { messageType: 'image', imageUrl: await photoUrl(part.file) } : {}),
    });
    if (error) throw error;
    if (data?.id) void reportCommunityChatMessage(to.id, data.id, me.wallet);
  };

  const sendPeople = async () => {
    if (!people.length) return new Map<string, ShareOutcome>();
    try {
      await waitForDmSocket();
    } catch {
      return new Map(people.map((to) => [shareTargetKey(to), 'failed' as const]));
    }
    return shareToMany(listed(people), dmParts(words, files), progress.done, toPerson);
  };
  const [a, b] = await Promise.all([sendPeople(), shareToMany(listed(groups), groupParts, progress.done, toGroup)]);
  return { outcomes: new Map([...a, ...b]), chatIds: [...chatIds.values()] };
}
