import { useEffect, useState } from 'react';
import { BarChart3, Copy, FileText, FolderInput, Lock, MessageSquare, Mic, MoreHorizontal, Pin, PinOff, Play, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SavedContextMenu, savedDropdownItems, type SavedMenuAction } from '@/components/app/chat/SavedMenu';
import { getMediaUrl } from '@/lib/api/dehub/core';
import type { DmMessage } from '@/lib/api/dehub/dm';
import type { SavedMessage } from '@/lib/api/dehub/saved-messages';
import { isEncryptedContent } from '@/lib/dm-e2ee/crypto';
import { buildAvatarUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { DehubLinkEmbed } from '@/components/app/cards/DehubLinkEmbed';
import { findDehubLinks, stripDehubLinkMatches } from '@/lib/dehub-links';
import { personName, initialOf } from '@/lib/person-name';

const ICON_BTN = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white';

const NOTHING: SavedMessage = { conversationId: '', messageId: '', message: null };

/** Opens an end-to-end encrypted line on this device, the same way the chat does. */
function useOpenedMessage(item: SavedMessage): DmMessage | null | undefined {
  const raw = item.message ?? null;
  const sealed = !item.self && !!raw && (isEncryptedContent(raw.content) || isEncryptedContent(raw.replyTo?.content));
  const [opened, setOpened] = useState<DmMessage | null | undefined>(sealed ? undefined : raw);
  useEffect(() => {
    if (!sealed || !raw) { setOpened(raw); return; }
    let live = true;
    void import('@/lib/dm-e2ee/keys')
      .then(({ decryptMessageInPlace }) => decryptMessageInPlace(raw, item.peer))
      .catch(() => ({ ...raw, content: '', encrypted: true, undecryptable: true }))
      .then((msg) => { if (live) setOpened(msg); });
    return () => { live = false; };
  }, [raw, sealed, item.peer]);
  // Saved text uses the regular message renderer, including post previews.
  return item.self && raw ? { ...raw, msgType: 'msg' } : opened;
}

function duration(seconds: number | null | undefined) {
  const s = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A folder's newest saved message in one glance: its picture (never a locked or sealed one) and a line of words. */
export function useSavedGist(item: SavedMessage | undefined): { image?: string; text: string } {
  const { t } = useTranslation();
  const message = useOpenedMessage(item ?? NOTHING);
  if (!item || !message) return { text: '' };
  if (message.undecryptable) return { text: t('savedFolders.encrypted', { defaultValue: 'Encrypted message. Open the chat to read it' }) };
  if (message.lock && !message.lock.unlocked && !message.lock.mine) return { text: t('savedFolders.locked', { defaultValue: 'Locked. Open the chat to unlock it' }) };
  const words = message.content?.trim().replace(/\s+/g, ' ');
  if (message.msgType === 'voice') return { text: `${t('savedFolders.voice', { defaultValue: 'Voice message' })} · ${duration(message.voiceDuration)}` };
  if (message.msgType === 'poll' && message.poll) return { text: message.poll.question || t('savedFolders.poll', { defaultValue: 'Poll' }) };
  const media = message.encMedia ? undefined : message.lock?.mediaUrl ? { ...message.mediaUrls?.[0], url: message.lock.mediaUrl } : message.mediaUrls?.[0];
  const picture = media && (media.type === 'image' || message.msgType === 'gif');
  const kind = message.encMedia?.kind ?? media?.type;
  return {
    image: picture ? getMediaUrl(media.url) || media.url : undefined,
    text: words || (picture || kind === 'image' ? t('chatSearch.photo', { defaultValue: 'Photo' }) : kind === 'video' ? t('stories.video', { defaultValue: 'Video' })
      : kind === 'audio' ? t('savedFolders.voice', { defaultValue: 'Voice message' }) : kind ? t('savedFolders.file', { defaultValue: 'File' }) : ''),
  };
}

/** What a saved line holds, drawn like its chat bubble (photos, video, voice, file, text). */
function LineBody({ message }: { message: DmMessage }) {
  const { t } = useTranslation();
  const note = (icon: React.ReactNode, text: string) => (
    <span className="flex items-center gap-2 text-[14px] text-zinc-300">{icon}{text}</span>
  );
  const media = message.mediaUrls || [];
  let text = message.content?.trim();
  let body: React.ReactNode = null;
  if (message.undecryptable) {
    body = note(<Lock className="h-4 w-4 shrink-0" />, t('savedFolders.encrypted', { defaultValue: 'Encrypted message. Open the chat to read it' }));
  } else if (message.lock && !message.lock.unlocked && !message.lock.mine) {
    body = note(<Lock className="h-4 w-4 shrink-0" />, t('savedFolders.locked', { defaultValue: 'Locked. Open the chat to unlock it' }));
  } else if (message.encMedia) {
    const kind = message.encMedia.kind;
    body = (
      <span className="relative block h-40 w-40 overflow-hidden rounded-lg bg-white/[0.06]">
        {message.encMedia.thumb && <img src={message.encMedia.thumb} alt="" className="h-full w-full scale-110 object-cover blur-md" />}
        <span className="absolute inset-0 flex items-center justify-center">
          {kind === 'video' ? <Play className="h-7 w-7 text-white" /> : kind === 'audio' ? <Mic className="h-6 w-6 text-white" /> : <Lock className="h-5 w-5 text-white" />}
        </span>
      </span>
    );
  } else if (message.msgType === 'voice') {
    body = note(<Mic className="h-4 w-4 shrink-0" />, `${t('savedFolders.voice', { defaultValue: 'Voice message' })} · ${duration(message.voiceDuration)}`);
  } else if (message.msgType === 'poll' && message.poll) {
    body = note(<BarChart3 className="h-4 w-4 shrink-0" />, message.poll.question || t('savedFolders.poll', { defaultValue: 'Poll' }));
  } else if (media.length && (message.msgType === 'media' || message.msgType === 'gif')) {
    const shown = message.lock?.mediaUrl ? [{ ...media[0], url: message.lock.mediaUrl }] : media;
    body = (
      <span className={cn('grid gap-1', shown.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
        {shown.slice(0, 4).map((m, i) => {
          const url = getMediaUrl(m.url) || m.url;
          if (m.type === 'video') return (
            <span key={i} className="relative block overflow-hidden rounded-lg bg-black">
              <video src={`${url}#t=0.1`} preload="metadata" muted playsInline className="max-h-60 w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center"><Play className="h-8 w-8 text-white drop-shadow" /></span>
            </span>
          );
          if (m.type === 'image' || message.msgType === 'gif') return <img key={i} src={url} alt="" loading="lazy" className="max-h-60 w-full rounded-lg object-cover" />;
          return <span key={i}>{note(<FileText className="h-4 w-4 shrink-0" />, m.name || t('savedFolders.file', { defaultValue: 'File' }))}</span>;
        })}
      </span>
    );
  } else if (text && !media.length && message.msgType === 'msg' && !message.isDeleted) {
    const link = findDehubLinks(text)[0];
    if (link?.kind === 'post') {
      body = <DehubLinkEmbed link={link} compact />;
      text = stripDehubLinkMatches(text, [link]).trim();
    }
  }
  return <>
    {body}
    {text && !message.undecryptable && <p dir="auto" className={cn('whitespace-pre-wrap break-words text-[14px] leading-snug', body && 'mt-1.5')}>{text}</p>}
  </>;
}

/**
 * One saved message, laid out like a line in a chat: avatar, name, time, bubble.
 * The bubble is plain text you can select and copy; opening the chat, copying,
 * pinning, moving and removing live in the ⋯ menu, which a right-click opens too.
 */
export function SavedMessageLine({ item, pinned = false, onOpen, onPin, onMove, onRemove }: {
  item: SavedMessage;
  pinned?: boolean;
  onOpen: () => void;
  onPin: () => void;
  onMove: () => void;
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation();
  const message = useOpenedMessage(item);
  const sentAt = new Date(message?.createdAt || parseInt(item.messageId.slice(0, 8), 16) * 1000)
    .toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  const mine = message?.author === 'me';
  const sender = message?.sender;
  const name = mine ? t('savedFolders.you', { defaultValue: 'You' })
    : personName(sender);
  const text = message && !message.undecryptable ? message.content?.trim() || '' : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success(t('common.copied', { defaultValue: 'Copied' })); }
    catch { /* clipboard refused: the text is still selectable */ }
  };
  const menu: SavedMenuAction[] = [
    ...(!item.self && message !== null ? [{ key: 'open', icon: <MessageSquare className="mr-2 h-4 w-4" />, label: t('savedFolders.openInChat', { defaultValue: 'Open in chat' }), onSelect: onOpen }] : []),
    ...(text ? [{ key: 'copy', icon: <Copy className="mr-2 h-4 w-4" />, label: t('savedFolders.copyText', { defaultValue: 'Copy text' }), onSelect: () => void copy() }] : []),
    { key: 'pin', icon: pinned ? <PinOff className="mr-2 h-4 w-4" /> : <Pin className="mr-2 h-4 w-4" />,
      label: pinned ? t('savedFolders.unpin', { defaultValue: 'Unpin' }) : t('savedFolders.pin', { defaultValue: 'Pin' }), onSelect: onPin },
    { key: 'move', icon: <FolderInput className="mr-2 h-4 w-4" />, label: t('savedFolders.moveTo', { defaultValue: 'Move to folder' }), onSelect: onMove },
    { key: 'remove', icon: <Trash2 className="mr-2 h-4 w-4" />, label: t('common.remove', { defaultValue: 'Remove' }), onSelect: onRemove, danger: true },
  ];
  const actions = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(ICON_BTN, 'self-center')} data-saved-line-menu aria-label={t('savedFolders.messageOptions', { defaultValue: 'Message options' })}>
          <MoreHorizontal className="h-[18px] w-[18px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-glass-menu>{savedDropdownItems(menu)}</DropdownMenuContent>
    </DropdownMenu>
  );
  if (message === null) {
    return (
      <SavedContextMenu actions={menu}>
        <div data-saved-message className="flex items-center gap-2 py-1.5">
          <p className="min-w-0 flex-1 px-1 text-[13px] text-zinc-400">{t('savedFolders.gone', { defaultValue: 'This message is no longer available' })} · {sentAt}</p>
          {actions}
        </div>
      </SavedContextMenu>
    );
  }
  return (
    <SavedContextMenu actions={menu}>
      <div data-saved-message className={cn('flex items-end gap-2 py-1.5', mine && 'flex-row-reverse')}>
        {!mine && (
          <Avatar className="h-8 w-8 shrink-0">
            {sender?.address && <AvatarImage src={buildAvatarUrl(sender.address, sender.avatarImageUrl)} alt="" />}
            <AvatarFallback className="bg-zinc-700 text-[12px] font-medium text-white">{initialOf(name || '?')}</AvatarFallback>
          </Avatar>
        )}
        <div className={cn('flex min-w-0 max-w-[78%] flex-col', mine ? 'items-end' : 'items-start')}>
          <span className="mb-1 flex max-w-full items-center gap-1.5 px-1 text-[12px] text-zinc-400">
            <span className="truncate text-[14px] font-bold text-white">{name}</span>
            <span className="shrink-0">{sentAt}</span>
            {pinned && <Pin data-saved-pinned className="h-3 w-3 shrink-0" aria-label={t('savedFolders.pinned', { defaultValue: 'Pinned' })} />}
          </span>
          <div
            data-saved-bubble={mine ? 'me' : 'them'}
            className={cn(
              'max-w-full select-text rounded-xl px-3 py-2 text-left text-white',
              mine ? 'rounded-br-sm bg-white/[0.11]' : 'rounded-bl-sm border border-white/[0.16]',
            )}
          >
            {message ? <LineBody message={message} /> : <span className="block h-4 w-24 rounded theme-skeleton" />}
          </div>
        </div>
        {actions}
      </div>
    </SavedContextMenu>
  );
}
