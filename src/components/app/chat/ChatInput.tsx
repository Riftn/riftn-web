import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { DM_PHOTO_BATCH_LIMIT } from '@/lib/dm-e2ee/media';
import { useTranslation as _useCopy } from 'react-i18next';
import BarChart3 from "@/components/ui/cut-icons/stats";
import Quote from "@/components/ui/cut-icons/quote";
import { Suspense, useEffect, useState, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '@/hooks/use-mobile';
import '@/styles/chat-hold.css';
import { Button } from '@/components/ui/button';
import { ChatLinkTextarea } from '@/components/app/chat/ChatLinkTextarea';
import { PastedGif } from '@/components/app/chat/PastedGif';
import { pastedGif } from '@/lib/pasted-gif';
import { Loader2, Wand2, MessageCircleQuestion, FileText, Play, Lock, EyeOff, Timer, Plus, Languages } from "lucide-react";
import Sparkles from "@/components/ui/cut-icons/assistant";
import Reply from "@/components/ui/cut-icons/reply";
import Camera from "@/components/ui/cut-icons/camera";
import Paperclip from "@/components/ui/cut-icons/attach";
import Images from "@/components/ui/cut-icons/images";

import Send from "@/components/ui/cut-icons/send";
import X from "@/components/ui/cut-icons/close";
import Pencil from "@/components/ui/cut-icons/edit";
import Gem from "@/components/ui/cut-icons/diamond";
import Clock from "@/components/ui/cut-icons/clock";

import { EmojiGifPicker } from './EmojiGifPicker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SUPPORTED_LANGUAGES } from '@/i18n';

const TRANSLATE_TO_KEY = 'riftn.chat.translateTo';

import { useSharedIn } from '@/hooks/use-shared-in';
import { UserMentionDropdown } from '@/components/app/mentions';
import { useMention } from '@/hooks/use-mention';
import { useDraft } from '@/hooks/use-draft';
import { supabase } from '@/integrations/supabase/client';
import { ownKeyHeaders } from '@/lib/api/dehub/own-key-headers';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Message } from './ChatMessage';
import { VoiceRecorder } from './VoiceRecorder';
import { NoteRecordButton } from './NoteRecordButton';
import GiftIcon from '@/components/ui/cut-icons/gifts';
import { SoundBar } from '@/components/ui/sound-bar';
import { voiceRecordingFile } from '@/lib/voice-recording';
import { SmartReplyRail } from './SmartReplyRail';
import { useSmartReplies, type SmartReplyTurn } from '@/hooks/use-smart-replies';
import { setSmartRepliesEnabled, useSmartRepliesEnabled } from '@/hooks/use-smart-replies-enabled';
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENT_SIZE,
  formatAttachmentSize,
  getAttachmentLabel,
  validateAttachment,
} from '@/lib/attachments';
import { dragHasFiles } from '@/lib/comment-attachments';
import { DM_MEDIA_LIMITS, fileTooBigMessage } from '@/lib/chat-file-limits';
import { PHOTO_SHRINK_OVER, shrinkPhotoForUpload } from '@/lib/photo-upload-prep';
import { cleanVideoOptions, type DmVideoOptions } from '@/lib/dm-video-options';
import { withReplay, type DmDestructChoice } from '@/lib/dm-destruct';
import type { DmStudioItem } from './DmVideoStudio';
import type { StudioResult } from '@/features/post/components/PhotoStudio';
import { LockPriceControl } from './LockPriceControl';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

const PhotoStudio = lazyWithRetry(() =>
  import('@/features/post/components/PhotoStudio').then(({ PhotoStudio }) => ({ default: PhotoStudio })),
);
const DmMediaStudio = lazyWithRetry(() =>
  import('./DmVideoStudio').then(({ DmMediaStudio }) => ({ default: DmMediaStudio })),
);

const ImageMarkupDialog = lazyWithRetry(() =>
  import('@/components/app/features/ImageMarkupDialog').then(({ ImageMarkupDialog }) => ({ default: ImageMarkupDialog })),
);

export interface ChatInputSendArgs {
  content: string;
  type: 'msg' | 'media' | 'gif' | 'voice';
  mediaFile?: File;
  photoBatch?: { files: File[]; id: string };
  gifUrl?: string;
  duration?: number;
  /** Trim, cover, mirror, rotation and hide choices for a video. */
  mediaOptions?: DmVideoOptions;
  /** Self-destruct: gone after one view or a set time. */
  destruct?: DmDestructChoice;
  /** Pay-to-unlock price for a photo or video (DHB). */
  lockPrice?: number;
}

interface ChatInputProps {
  /** Phones on /app/messages: the + bar, with every other button in the drawer + opens. */
  phoneB?: boolean;
  voiceAsPrimaryAction?: boolean;
  /** Put the caret in the box on mount (a chat just opened from New message, keyboard already up). */
  autoFocus?: boolean;
  groupPhotos?: boolean;
  onSendMessage: (args: ChatInputSendArgs) => Promise<boolean>;
  onTypingActivity?: (hasText: boolean) => void;
  /** A voice note started or ended, so the chat can tell the other person. */
  onRecordingActivity?: (recording: boolean) => void;
  onTipClick?: () => void;
  /** A gift for everyone in the room to share. */
  onGiftClick?: () => void;
  /**
   * The clock beside the tip gem: send this message later. Handed what is
   * typed and a way to empty the box once it has been scheduled. Left out,
   * there is no clock (Public Chat, groups, paid chats).
   */
  onScheduleClick?: (draft: { text: string; hasAttachment: boolean; clear: () => void }) => void;
  /** Messages already waiting in this chat; puts a dot on the clock. */
  scheduledCount?: number;
  /** Opens the create-poll drawer. */
  onPollClick?: () => void;
  /** Opens the Notes sheet (your 24-hour note). */
  onNoteClick?: () => void;
  /** Externally disable the send button (e.g. insufficient fee balance) */
  sendDisabled?: boolean;
  /** Label shown on disabled send tooltip */
  sendDisabledReason?: string;
  /** If true, shows a processing spinner on the send button */
  isSendingFee?: boolean;
  /**
   * Per-message DHB cost, when the recipient gates messaging behind a tip.
   * Shown directly on the send button so the cost stays visible while
   * composing, instead of only in a banner that scrolls out of view.
   */
  feeAmount?: number;
  /**
   * Awaited before a paid send proceeds — lets the parent show a one-time
   * "this costs DHB" confirmation. Resolving false leaves the composer
   * untouched (message, attachments) so a cancelled send loses nothing.
   */
  confirmBeforeSend?: () => Promise<boolean> | boolean;
  /**
   * Checked before anything leaves the composer. Returning false (after the
   * parent has said why) keeps the message and attachments in place.
   */
  canSend?: (pending: Pick<ChatInputSendArgs, 'type' | 'mediaFile'>) => boolean;
  /** Message being replied to */
  replyTo?: Message | null;
  /** Cancel the current reply */
  onCancelReply?: () => void;
  /**
   * A photo or video taken from outside the composer (the camera on an
   * "Opened" photo). Each new `n` adds the file to the edit screen once.
   */
  incomingFile?: { file: File; n: number } | null;
  /**
   * Pre-fill the composer (e.g. a shared post routed into a fee-gated chat —
   * the user reviews the fee and sends with one tap instead of retyping).
   */
  initialText?: string;
  /** This chat's key in lib/shared-in: what another app shared to it lands in the box, not sent. */
  sharedInKey?: string | null;
  /** A link the user explicitly shared to this composer. */
  incomingLink?: string;
  onIncomingLinkApplied?: () => void;
  /**
   * Recent turns, oldest first. Supplying this turns on the reply orb; leave it
   * off and the composer is exactly what it was (Public Chat passes nothing).
   */
  thread?: SmartReplyTurn[];
  /** Who the user is talking to — labels the other side for the drafter. */
  peerName?: string;
  /**
   * Scope this composer's text is saved under, so a half-typed message survives
   * closing the thread, a reload, or the tab being shut. MUST be stable for the
   * life of the conversation — pass the peer, never the conversation id, which
   * changes under you the first time you message someone (see
   * lib/conversation-identity). Omit it and the composer behaves as before.
   */
  draftKey?: string | null;
  allowTimer?: boolean;
  allowDocuments?: boolean;
  voiceMaxDuration?: number;
  /** Offer "Lock photo" (pay to unlock) on a picked photo or video. 1:1 DMs only. */
  allowLock?: boolean;
  /** The mic also records round video notes: tap to switch, hold to record, slide up to lock. */
  videoNotes?: boolean;
  /** Notes can be sent to play one time (one-to-one chats). */
  allowCamera?: boolean;
  playOnceNotes?: boolean;
  confirmVoice?: boolean;
  /**
   * Photos work like "Attach images" on Build: a pick lands as a thumbnail
   * with remove and crop & draw instead of opening the edit screen, big
   * photos are shrunk first, and the thumbnails stay with a spinner until
   * the upload is done.
   */
  quickPhotos?: boolean;
}

export function ChatInput({ onSendMessage, onTypingActivity, onRecordingActivity, groupPhotos = false, onTipClick, onGiftClick, onScheduleClick, scheduledCount = 0, onPollClick, onNoteClick, sendDisabled, sendDisabledReason, isSendingFee, feeAmount, confirmBeforeSend, canSend, replyTo, onCancelReply, incomingFile, initialText, sharedInKey, incomingLink, onIncomingLinkApplied, thread, peerName, draftKey, allowDocuments = true, allowTimer = allowDocuments, voiceMaxDuration = 59, allowLock = false, videoNotes = false, allowCamera = false, playOnceNotes = false, confirmVoice = false, quickPhotos = false, autoFocus = false, phoneB = false, voiceAsPrimaryAction = phoneB }: ChatInputProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const [message, setMessage] = useDraft(draftKey, initialText ?? '');
  // initialText can arrive a tick after mount (MessagesPage sets the prefill
  // in an effect once the conversation resolves) — adopt it only while the
  // composer is still empty so we never clobber text the user typed, or a
  // draft they left here days ago.
  useEffect(() => {
    if (initialText) setMessage(prev => (prev ? prev : initialText));
  }, [initialText, setMessage]);
  useEffect(() => {
    if (!incomingLink) return;
    setMessage(previous => previous.split(/\s+/).includes(incomingLink)
      ? previous
      : previous.trim() ? `${previous.trimEnd()}\n${incomingLink}` : incomingLink);
    onIncomingLinkApplied?.();
  }, [incomingLink, onIncomingLinkApplied, setMessage]);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [translateTo, setTranslateTo] = useState<string>(() => {
    try { return localStorage.getItem(TRANSLATE_TO_KEY) || 'en'; } catch { return 'en'; }
  });
  const [isTranslating, setIsTranslating] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  // imageFile holds a picked audio file; photos and videos go to the edit screen.
  // Photos and videos picked for the edit screen; it is open while any are here.
  const [studioItems, setStudioItems] = useState<DmStudioItem[]>([]);
  // Index of the photo open in the full photo editor, or null.
  const [photoEditAt, setPhotoEditAt] = useState<number | null>(null);
  // quickPhotos: the photo open in crop & draw, and whether the row is uploading.
  const [markupAt, setMarkupAt] = useState<number | null>(null);
  const [mediaSending, setMediaSending] = useState(false);
  const [studioActive, setStudioActive] = useState(0);
  const studioUrls = useRef<string[]>([]);
  // The edit screen opens on a pick; Confirm brings the picks back here as a
  // row above the box. X drops only what was picked since it opened.
  const [studioOpen, setStudioOpen] = useState(false);
  const studioOpenRef = useRef(false);
  studioOpenRef.current = studioOpen;
  const studioBase = useRef(0);
  const [dropHover, setDropHover] = useState(false);
  const packing = useRef<AbortController | null>(null);
  const [packingName, setPackingName] = useState('');
  useEffect(() => {
    setPackingName('');
    return () => {
      packing.current?.abort();
      packing.current = null;
    };
  }, [draftKey, allowDocuments]);
  // A GIF pasted from "Copy media", shown above the box until it is sent.
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  useEffect(() => setGifUrl(null), [draftKey]);
  const [docFile, setDocFile] = useState<File | null>(null);
  // A document can go out locked too: they pay to download it.
  const [docLockPrice, setDocLockPrice] = useState<number | null>(null);
  const [audioPreview, setAudioPreview] = useState<{ file: File; blob: Blob; duration: number } | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Choosing Reply means about to type — put the caret there.
  useEffect(() => {
    if (replyTo) textareaRef.current?.focus();
  }, [replyTo?.id]);

  const mention = useMention({
    inputRef: textareaRef,
    onMentionInsert: (_user, newText) => setMessage(newText),
  });

  // Down for THIS message only — the send handler drops the rail whose drafts
  // the send just invalidated. Switching the feature off is a separate thing
  // and lives in `smartRepliesEnabled`.
  const [railDismissed, setRailDismissed] = useState(false);
  const smartRepliesEnabled = useSmartRepliesEnabled();
  const smartReplies = useSmartReplies(thread ?? [], peerName);

  const hasThread = !!thread && thread.length > 0;

  // A suggested reply answers an INCOMING message. When the user holds the last
  // word there is nothing to reply to, so the rail stands down rather than
  // drafting follow-ups to oneself — and no model call is spent on it either.
  const awaitingReply = hasThread && thread![thread!.length - 1]?.from === 'them';

  const [composerFocused, setComposerFocused] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  // The phone row's translate: tap translates, hold picks the language.
  const [translatePickOpen, setTranslatePickOpen] = useState(false);
  const translateHeld = useRef(false);
  const translateHoldTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (translateHoldTimer.current) clearTimeout(translateHoldTimer.current); }, []);

  // Where the rail hangs is the ONLY thing the viewport decides now: below the
  // composer on phones, where it fills the band the bottom nav vacates, and as
  // its own band above the composer on wide screens, where nothing else wants
  // the space. Same rail, same drafting, both sides of the breakpoint.
  // Gated on VIEWPORT, not pointer type — a desktop window narrowed to phone
  // width has the same layout and the same dead band, so it gets the strip.
  // Phones get the slim "Replying to" bar; desktop keeps its old preview.
  const phone = useIsMobile();
  const narrowViewport = useIsTabletOrMobile();

  // Thread tail a draft has already been spent on. One model call per message,
  // whichever side sent it: re-rendering, re-focusing and re-showing the rail
  // must never re-spend it. A new message changes the key, which re-arms it.
  const draftedFor = useRef<string | null>(null);

  // Read through refs so the effect below can depend on the one thing that
  // should actually retrigger it — the newest message — instead of re-running
  // on every keystroke and every render of the hook.
  const latest = useRef({ smartReplies, message, hasThread });
  latest.current = { smartReplies, message, hasThread };

  /**
   * The rail is on screen with a socket and two empty slots, so waiting for a
   * focus pass before drafting would leave it showing nothing in the one
   * moment it is being looked at. Spend the call when the thread tail changes
   * instead — held back only when the user has already started typing, because
   * then they know what to say.
   *
   * Only an incoming tail is drafted against: once the user has replied, the
   * rail is gone until the other side speaks again.
   */
  // The composer being empty is a dependency, not just a condition.
  //
  // Held back while there is text, then run when it clears. Reading it out of
  // the ref alone meant the effect returned early and never came back: neither
  // hasThread nor tailKey changes when someone deletes what they typed, so the
  // draft for that tail was skipped for good. The rail then sat on 'idle',
  // which it renders as busy with the orb disabled — a pulsing skeleton over a
  // call that was never made, until the next message arrived.
  const composerEmpty = !message.trim();

  useEffect(() => {
    // Switched off is switched off: no rail, and no model call behind it.
    if (!hasThread || !awaitingReply || !composerEmpty || !smartRepliesEnabled) return;
    const { smartReplies: sr } = latest.current;
    if (draftedFor.current === sr.tailKey) return;
    draftedFor.current = sr.tailKey;
    // 'error' as well as 'idle': the hook only rewinds itself to idle when a
    // SUCCESSFUL draft goes stale, so a single failure would otherwise leave
    // the rail showing that failure for every message after it.
    if (sr.status === 'idle' || sr.status === 'error') sr.generate();
  }, [hasThread, awaitingReply, composerEmpty, smartRepliesEnabled, smartReplies.tailKey]);

  // A new message re-arms the per-message stand-down. It does NOT reopen a
  // rail the user switched off — that is what `smartRepliesEnabled` is for.
  useEffect(() => {
    setRailDismissed(false);
  }, [smartReplies.tailKey]);

  // The × switches the feature off, for every thread, until it is switched
  // back on. There is no orb anywhere else to press once it is down, so the
  // toast has to say where the switch lives — otherwise this is a control that
  // makes a feature disappear with no way back.
  const handleDismissRail = () => {
    setSmartRepliesEnabled(false);
    toast(t('messages.smartRepliesOff', 'Suggested replies turned off'), {
      description: t('messages.smartRepliesOffWhere', 'Turn them back on in Settings → Messages.'),
      action: {
        label: t('messages.smartRepliesUndo', 'Undo'),
        onClick: () => setSmartRepliesEnabled(true),
      },
    });
  };

  /**
   * Drop a suggestion into the composer rather than sending it. The user still
   * owns the send — a drafted line that fires on one tap is how the wrong
   * thing gets sent to the wrong person.
   */
  const handlePickSuggestion = (text: string) => {
    setMessage(prev => (prev.trim() ? `${prev.trimEnd()} ${text}` : text));
    requestAnimationFrame(() => {
      const t = textareaRef.current;
      if (!t) return;
      t.focus();
      const end = t.value.length;
      t.setSelectionRange(end, end);
      t.style.height = 'auto';
      t.style.height = `${Math.min(t.scrollHeight, 128)}px`;
    });
  };

  // The auto-grown textarea height is set imperatively on input, so clearing
  // the value alone leaves a tall empty composer covering the last messages.
  const resetComposerHeight = () => {
    const ta = textareaRef.current;
    if (ta) ta.style.height = 'auto';
  };

  const sendInFlight = useRef(false);
  const handleSend = async () => {
    if (packing.current || sendDisabled || isSendingFee || sendInFlight.current) return;
    const pendingFile = studioItems[0]?.file || imageFile || docFile || undefined;
    const pendingType: ChatInputSendArgs['type'] = audioPreview ? 'voice' : pendingFile ? 'media' : gifUrl ? 'gif' : 'msg';
    if (pendingType === 'msg' && !message.trim()) return;
    if (canSend && !canSend({ type: pendingType, mediaFile: audioPreview ? audioPreview.file : pendingFile })) return;
    if (confirmBeforeSend && !(await confirmBeforeSend())) return;
    onTypingActivity?.(false);
    // Whatever is on the rail was drafted against a thread that no longer ends
    // where it did, so it goes down with the send and comes back up on the
    // next tail — as follow-ups, since the user now holds the last word.
    setRailDismissed(true);
    sendInFlight.current = true;
    try {
    if (audioPreview) {
      const sent = await onSendMessage({
        content: '',
        type: 'voice',
        mediaFile: audioPreview.file,
        duration: audioPreview.duration,
      });
      if (!sent) return;
      setAudioPreview(null);
      setMessage.complete(message, '');
      resetComposerHeight();
      return;
    }

    if (studioItems.length) {
      // Preserve order and put the caption on the first message.
      const queue = [...studioItems];
      const caption = message;
      if (quickPhotos) {
        // The thumbnails stay, under a spinner, until each one is up.
        setMediaSending(true);
      } else {
        // Back to the chat at once; the uploads show there as they go.
        setStudioOpen(false);
        setStudioItems([]);
        setStudioActive(0);
      }
      setMessage.complete(caption, '');
      resetComposerHeight();
      try {
      const ordinaryPhoto = (item: DmStudioItem) => item.kind === 'image' && !item.destruct && !item.lockPrice;
      for (let i = 0; i < queue.length;) {
        const it = queue[i];
        let end = i + 1;
        if (groupPhotos && ordinaryPhoto(it)) {
          while (end < queue.length && end - i < DM_PHOTO_BATCH_LIMIT && ordinaryPhoto(queue[end])) end++;
        }
        const batch = queue.slice(i, end);
        const photoBatch = batch.length > 1
          ? { files: batch.map(item => item.file), id: crypto.randomUUID().replace(/-/g, '') }
          : undefined;
        const sent = await onSendMessage({
          content: i === 0 ? caption.trim() : '',
          type: 'media',
          ...(photoBatch ? { photoBatch } : { mediaFile: it.file }),
          ...(it.kind === 'video' ? { mediaOptions: cleanVideoOptions(it.options, it.duration) } : {}),
          ...(it.destruct && allowTimer ? { destruct: withReplay(it.destruct, it.destructReplay) } : {}),
          ...(allowLock && it.lockPrice ? { lockPrice: it.lockPrice } : {}),
        });
        if (!sent) {
          // Bring back what did not go out, and the caption if it never left.
          setStudioItems(queue.slice(i));
          setStudioActive(0);
          if (i === 0 && caption.trim()) setMessage(caption);
          return;
        }
        for (const item of batch) {
          URL.revokeObjectURL(item.url);
          studioUrls.current = studioUrls.current.filter((u) => u !== item.url);
        }
        if (quickPhotos) setStudioItems((prev) => prev.filter((x) => !batch.includes(x)));
        i = end;
      }
      } finally {
        if (quickPhotos) setMediaSending(false);
      }
      return;
    }

    if (imageFile) {
      const sent = await onSendMessage({
        content: message.trim(),
        type: 'media',
        mediaFile: imageFile,
      });
      if (!sent) return;
      clearImage();
      setMessage.complete(message, '');
      resetComposerHeight();
      return;
    }

    if (docFile) {
      const sent = await onSendMessage({
        content: message.trim(),
        type: 'media',
        mediaFile: docFile,
        ...(allowLock && docLockPrice ? { lockPrice: docLockPrice } : {}),
      });
      if (!sent) return;
      clearDoc();
      setMessage.complete(message, '');
      resetComposerHeight();
      return;
    }

    if (gifUrl) {
      // A GIF has no caption: whatever is typed stays in the box.
      if (await onSendMessage({ content: '', type: 'gif', gifUrl })) setGifUrl(null);
      return;
    }

    if (!message.trim()) return;
    // Clear at once, like every chat app; a failed send puts the words back
    // unless something new has been typed since.
    const sent = message;
    setMessage('');
    resetComposerHeight();
    let delivered = false;
    try { delivered = await onSendMessage({ content: sent.trim(), type: 'msg' }); } catch { delivered = false; }
    if (!delivered) {
      setMessage(current => (current.trim() ? current : sent));
    }
    } finally { sendInFlight.current = false; }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mention.isOpen) {
      const handled = mention.handleKeyDown(e);
      if (handled) {
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const liveResults = (window as any).__mentionResults || [];
          if (liveResults[mention.selectedIndex]) {
            mention.handleSelect(liveResults[mention.selectedIndex]);
          }
        }
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleEmojiSelect = (emoji: string) => {
    const newVal = message + emoji;
    setMessage(newVal);
    mention.handleInput(newVal, newVal.length);
    textareaRef.current?.focus();
  };

  const handleGifSelect = (gifUrl: string) => {
    if (canSend && !canSend({ type: 'gif' })) return;
    onTypingActivity?.(false);
    onSendMessage({ content: '', type: 'gif', gifUrl });
  };

  /**
   * One paperclip for everything: a photo, a video, an audio file or (in a
   * DM) a document. Each goes to the slot it is sent from.
   */
  const attachFile = (file: File) => {
    packing.current?.abort();
    packing.current = null;
    setPackingName('');
    if (allowDocuments && /\.html?$/i.test(file.name)) {
      if (!file.size || file.size > MAX_ATTACHMENT_SIZE) {
        toast.error(t('dm.htmlSize', 'Choose a non-empty HTML file under 200 MB.'));
        return;
      }
      const controller = new AbortController();
      packing.current = controller;
      setPackingName(file.name);
      void import('@/lib/chat-html-archive')
        .then(({ archiveHtml }) => archiveHtml(file, controller.signal))
        .then(archive => {
          if (!controller.signal.aborted) attachFile(archive);
        })
        .catch(() => {
          if (!controller.signal.aborted) toast.error(t('common.tryAgain'));
        })
        .finally(() => {
          if (packing.current === controller) {
            packing.current = null;
            setPackingName('');
          }
        });
      return;
    }
    const top = (file.type || '').split('/')[0];
    const kind = top === 'image' || top === 'video' || top === 'audio' ? top : null;
    if (kind && (kind === 'image' || allowDocuments)) {
      const limit = DM_MEDIA_LIMITS[kind];
      // A big still is redrawn at 2048px rather than refused; only one that
      // is still over the cap after that gets the "too big" message.
      if (kind === 'image' && file.type !== 'image/gif' && (file.size > limit || (quickPhotos && file.size > PHOTO_SHRINK_OVER))) {
        void shrinkPhotoForUpload(file).then((small) => {
          if (small.size > limit) toast.error(fileTooBigMessage(limit));
          else addToStudio(small, 'image');
        });
        return;
      }
      if (file.size > limit) {
        toast.error(fileTooBigMessage(limit));
        return;
      }
      if (kind === 'image' || kind === 'video') {
        addToStudio(file, kind);
        setAudioPreview(null);
        clearImage();
        clearDoc();
        return;
      }
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      setImageFile(file);
      setImagePreviewUrl(URL.createObjectURL(file));
      setAudioPreview(null);
      clearDoc();
      return;
    }
    if (!allowDocuments) {
      toast.error(_copy("toasts.please_select_an_image_file", { defaultValue: "Select an image file" }));
      return;
    }
    const check = validateAttachment(file);
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    // One attachment per message — the upload route takes a single file.
    setDocFile(file);
    setAudioPreview(null);
    clearImage();
    clearStudio();
  };

  const lastIncoming = useRef<number | null>(null);
  useEffect(() => {
    if (!incomingFile || incomingFile.n === lastIncoming.current) return;
    lastIncoming.current = incomingFile.n;
    attachFile(incomingFile.file);
    // attachFile reads the latest state through refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingFile]);

  const addToStudio = (file: File, kind: 'image' | 'video') => {
    const url = URL.createObjectURL(file);
    studioUrls.current.push(url);
    const item: DmStudioItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file, url, kind, options: {}, destruct: null, lockPrice: null,
    };
    if (quickPhotos && kind === 'image') {
      setStudioItems((prev) => [...prev, item]);
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    setStudioItems((prev) => {
      if (!studioOpenRef.current) { studioBase.current = prev.length; studioOpenRef.current = true; }
      setStudioActive(prev.length);
      return [...prev, item];
    });
    setStudioOpen(true);
  };

  const openStudioAt = (i: number) => {
    if (mediaSending) return;
    if (quickPhotos && studioItems[i]?.kind === 'image') {
      setMarkupAt(i);
      return;
    }
    studioBase.current = studioItems.length;
    setStudioActive(i);
    setStudioOpen(true);
  };

  // X in the edit screen: forget what this visit added, keep what was confirmed.
  const cancelStudio = () => {
    setStudioOpen(false);
    setStudioItems((prev) => {
      prev.slice(studioBase.current).forEach((it) => {
        URL.revokeObjectURL(it.url);
        studioUrls.current = studioUrls.current.filter((u) => u !== it.url);
      });
      return prev.slice(0, studioBase.current);
    });
    setStudioActive(0);
  };

  const saveMarkup = (i: number, edited: File) => {
    setMarkupAt(null);
    void shrinkPhotoForUpload(edited).then((file) => {
      const url = URL.createObjectURL(file);
      studioUrls.current.push(url);
      setStudioItems((prev) => prev.map((it, j) => {
        if (j !== i) return it;
        URL.revokeObjectURL(it.url);
        studioUrls.current = studioUrls.current.filter((u) => u !== it.url);
        return { ...it, file, url };
      }));
    });
  };

  const clearStudio = () => {
    studioUrls.current.forEach((u) => URL.revokeObjectURL(u));
    studioUrls.current = [];
    setStudioItems([]);
    setStudioActive(0);
    setStudioOpen(false);
  };

  const removeStudioItem = (i: number) => {
    setStudioItems((prev) => {
      const gone = prev[i];
      if (gone) {
        URL.revokeObjectURL(gone.url);
        studioUrls.current = studioUrls.current.filter((u) => u !== gone.url);
      }
      const next = prev.filter((_, j) => j !== i);
      if (i < studioBase.current) studioBase.current -= 1;
      if (!next.length) setStudioOpen(false);
      setStudioActive((a) => Math.max(0, Math.min(a >= i ? a - 1 : a, next.length - 1)));
      return next;
    });
  };

  const attachFiles = (files: FileList | File[] | null | undefined) => {
    const list = Array.from(files ?? []);
    const media = list.filter((f) => /^(image|video)\//.test(f.type || ''));
    // Several photos/videos at once all join the edit screen; anything else
    // goes one at a time as before.
    if (media.length > 1 || (media.length === 1 && list.length > 1)) {
      media.forEach((f) => attachFile(f));
      return;
    }
    if (list[0]) attachFile(list[0]);
  };

  useSharedIn(sharedInKey, ({ text, files }) => {
    if (text) setMessage((prev) => (prev.trim() ? `${prev.trimEnd()}\n${text}` : text));
    attachFiles(files);
    const media = files.filter((f) => /^(image|video)\//.test(f.type)).length;
    if (files.length > Math.max(1, media)) toast.info(t('shareIn.onlyFirst', { defaultValue: 'Only the first file was added. Send the others one at a time.' }));
  });

  const handleAttachPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    // Reset immediately so picking the same file twice in a row still fires.
    e.target.value = '';
    attachFiles(files);
  };

  // Pasting a screenshot (or a copied file) into the composer attaches it, the
  // way dropping or picking one does. Text wins when the clipboard carries
  // both — a rich copy brings its inline images along and the words are what
  // was meant.
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const gif = pastedGif(e.clipboardData);
    if (gif) {
      e.preventDefault();
      setGifUrl(gif);
      return;
    }
    if (e.clipboardData.getData('text/plain')) return;
    const file = e.clipboardData.files[0];
    if (!file) return;
    e.preventDefault();
    attachFile(file);
  };

  // Dropping a file on the composer attaches it here rather than opening a
  // new post (the page-wide drop skips [data-drop-attach]).
  const dropProps = {
    'data-drop-attach': true,
    onDragOver: (e: React.DragEvent) => {
      if (!dragHasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!dropHover) setDropHover(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setDropHover(false);
    },
    onDrop: (e: React.DragEvent) => {
      if (!dragHasFiles(e)) return;
      e.preventDefault();
      setDropHover(false);
      attachFiles(e.dataTransfer.files);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
  } as const;

  // Hold-to-record notes send straight away, through the same checks as Send.
  const sendNote = async (args: ChatInputSendArgs) => {
    if (packing.current || sendDisabled || isSendingFee || sendInFlight.current) return;
    if (canSend && !canSend({ type: args.type, mediaFile: args.mediaFile })) return;
    if (confirmBeforeSend && !(await confirmBeforeSend())) return;
    sendInFlight.current = true;
    try { await onSendMessage(args); } finally { sendInFlight.current = false; }
  };
  const handleVoiceNote = (blob: Blob, duration: number, playOnce: boolean) => {
    void sendNote({ content: '', type: 'voice', mediaFile: voiceRecordingFile(blob), duration, ...(playOnce ? { destruct: 'view' as const } : {}) });
  };
  const handleVideoNote = (file: File, _duration: number, playOnce: boolean) => {
    void sendNote({ content: '', type: 'media', mediaFile: file, mediaOptions: { round: true }, ...(playOnce ? { destruct: 'view' as const } : {}) });
  };

  const handleVoiceRecordingComplete = (blob: Blob, duration: number) => {
    const file = voiceRecordingFile(blob);
    setAudioPreview({ file, blob, duration });
    clearImage();
    clearStudio();
    toast.success(_copy("copy.4951131f6346", { defaultValue: "Recording saved ({{value1}}s)", value1: duration }));
  };

  // Rewrite what is typed in the chosen language before it is sent. The
  // pick is remembered (same key as the app).
  const handleTranslate = async (code: string = translateTo) => {
    const draft = message.trim();
    if (!draft || isTranslating) return;
    setIsTranslating(true);
    try {
      const { data, error } = await supabase.functions.invoke('translate-text', {
        body: { text: draft, targetLang: code, purpose: 'chat' },
      });
      const out: string | undefined = data?.translatedText;
      if (error || !out) {
        toast.error(_copy('copy.037091068590', { defaultValue: 'Translation failed' }));
        return;
      }
      if (data?.sameLanguage || out.trim() === draft) {
        const name = SUPPORTED_LANGUAGES.find(l => l.code === code)?.nativeName ?? code;
        toast(_copy('copy.d80d30a1c7fd', { defaultValue: 'Already in {{language}}', language: name }));
        return;
      }
      setMessage(out);
    } catch {
      toast.error(_copy('copy.037091068590', { defaultValue: 'Translation failed' }));
    } finally {
      setIsTranslating(false);
      textareaRef.current?.focus();
    }
  };

  const chooseTranslateTo = (code: string) => {
    setTranslateTo(code);
    try { localStorage.setItem(TRANSLATE_TO_KEY, code); } catch { /* private mode */ }
  };

  const handleEnhanceText = async () => {
    if (!message.trim()) {
      toast.error(_copy("copy.7530edd4f509", { defaultValue: "Enter some text to enhance" }));
      return;
    }

    setIsEnhancing(true);
    try {
      const { data, error } = await supabase.functions.invoke('enhance-text', {
        body: { text: message.trim() },
        headers: ownKeyHeaders(),
      });

      if (error) {
        toast.error(error.message || _copy("copy.95724793b6b1", { defaultValue: "Couldn't enhance text" }));
        return;
      }

      if (data?.enhancedText) {
        setMessage(data.enhancedText);
        toast.success(_copy("copy.361c5b420ff8", { defaultValue: "Text enhanced" }));
      } else if (data?.error) {
        toast.error(data.error);
      }
    } catch (err) {
      toast.error(_copy("copy.95724793b6b1", { defaultValue: "Couldn't enhance text" }));
    } finally {
      setIsEnhancing(false);
      textareaRef.current?.focus();
    }
  };

  const handleAskAssistant = () => {
    const ta = textareaRef.current;
    const tag = '@assistant ';
    let newVal: string;
    let newCursor: number;
    if (ta) {
      const start = ta.selectionStart ?? message.length;
      const end = ta.selectionEnd ?? message.length;
      const before = message.slice(0, start);
      const after = message.slice(end);
      // Avoid duplicate tag if already present at start
      if (message.toLowerCase().includes('@assistant')) {
        newVal = message;
        newCursor = end;
      } else {
        const needsSpaceBefore = before.length > 0 && !/\s$/.test(before);
        const insertion = (needsSpaceBefore ? ' ' : '') + tag;
        newVal = before + insertion + after;
        newCursor = before.length + insertion.length;
      }
    } else {
      newVal = message ? `${message} ${tag}` : tag;
      newCursor = newVal.length;
    }
    setMessage(newVal);
    requestAnimationFrame(() => {
      const t = textareaRef.current;
      if (t) {
        t.focus();
        t.setSelectionRange(newCursor, newCursor);
        t.style.height = 'auto';
        t.style.height = `${Math.min(t.scrollHeight, 128)}px`;
      }
    });
  };
  const clearImage = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // No object URL to revoke — a document has no preview to render.
  const clearDoc = () => {
    packing.current?.abort();
    packing.current = null;
    setPackingName('');
    setDocFile(null);
    setDocLockPrice(null);
  };

  const removeAudioPreview = () => setAudioPreview(null);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // The rail is up in every thread whose last word belongs to the other side —
  // the only moment a suggested reply means anything. Whether the drafter found
  // something to say is still a question the rail ANSWERS, with the orb there to
  // press; that check must never gate the mount. It stands down while there is
  // typed text, and on phones while the composer holds focus: the keyboard
  // claims exactly the band it sits in.
  const showRail =
    hasThread && awaitingReply && smartRepliesEnabled && !railDismissed && !message.trim() && (!narrowViewport || !composerFocused);

  const railProps = {
    status: smartReplies.status,
    suggestions: smartReplies.suggestions,
    error: smartReplies.error,
    onGenerate: () => smartReplies.generate(),
    onPick: handlePickSuggestion,
    onDismiss: handleDismissRail,
    dismissLabel: t('messages.turnOffSmartReplies', 'Turn off suggested replies'),
  };


  const scheduleDraft = () => onScheduleClick?.({
    text: message.trim(),
    hasAttachment: !!(studioItems.length || imageFile || docFile || audioPreview || gifUrl),
    clear: () => { setMessage.complete(message, ''); resetComposerHeight(); },
  });
  const hasSomethingToSend = !!(message.trim() || imageFile || docFile || audioPreview || gifUrl || studioItems.length);
  const showVoiceAction = voiceAsPrimaryAction && !hasSomethingToSend && !isSendingFee;
  return (
    <>
    {/* Wide layouts: the rail is a band of its own above the composer, where
        nothing is competing for the space. Phones get the same rail under the
        composer instead — see the strip at the foot of this file. */}
    {showRail && !narrowViewport && (
      <SmartReplyRail
        {...railProps}
        className="hidden lg:block pl-4 pr-3 pt-2.5 pb-3"
      />
    )}
    {/* No fill: both consumers (DM + Public Chat) are surface-less now, so a
       zinc-900 bar would be the only slab left on the page. Carrying no colour
       utility also puts it permanently out of reach of the Osaka/Jungle
       `#app-root` class nets, which outrank any re-declaration here. */}
    <div {...dropProps} data-drop-hover={dropHover || undefined} className={cn("shrink-0 p-3 lg:pl-4 border-t border-white/25 transition-shadow", dropHover && "ring-2 ring-inset ring-white/40 rounded-xl")}>
      {/* Reply preview */}
      {replyTo && phone && (
        <div data-reply-bar className="mb-2 flex items-center gap-2.5 rounded-2xl border py-2 pl-2 pr-1.5">
          <span aria-hidden data-reply-bar-accent className="h-8 w-[3px] shrink-0 rounded-full" />
          <Reply data-reply-bar-icon className="h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p data-reply-bar-name className="truncate text-[13px] font-semibold leading-tight">
              {_copy('features.replyingTo', { defaultValue: 'Replying to {{name}}', name: replyTo.userName })}
            </p>
            <p data-reply-bar-text className="truncate text-xs leading-tight">{replyTo.content || (replyTo.type === 'gif' ? 'GIF' : _copy("copy.1aa4cb0bcca7", { defaultValue: "Image" }))}</p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label={_copy('common.close', { defaultValue: 'Close' })}
            data-reply-bar-icon
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full active:scale-90"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {replyTo && !phone && (
        <div className="flex items-center gap-2 mb-2 px-2 py-1.5 bg-zinc-800/70 rounded-lg">
          <Reply className="w-3.5 h-3.5 text-white flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="text-xs font-medium text-white">{replyTo.userName}</span>
            <p className="text-xs text-zinc-400 truncate">{replyTo.content || (replyTo.type === 'gif' ? 'GIF' : _copy("copy.1aa4cb0bcca7", { defaultValue: "Image" }))}</p>
          </div>
          <button aria-label={t('common.cancel')}
            onClick={onCancelReply}
            className="flex-shrink-0 p-0.5 text-zinc-500 hover:text-white transition-colors rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Photo / video / audio preview */}
      {/* Photos and videos open straight into the edit screen. */}
      {studioItems.length > 0 && (
        <Suspense fallback={null}>
          <DmMediaStudio
            items={studioItems}
            active={studioActive}
            onActiveChange={setStudioActive}
            onItemChange={(i, patch) => setStudioItems((prev) => prev.map((it, j) => (j === i ? { ...it, ...patch } : it)))}
            onRemoveItem={removeStudioItem}
            onAddMore={() => fileInputRef.current?.click()}
            onClose={cancelStudio}
            open={studioOpen}
            onConfirm={() => { setStudioOpen(false); requestAnimationFrame(() => textareaRef.current?.focus()); }}
            allowLock={allowLock}
            allowTimer={allowTimer}
            onDropFiles={attachFiles}
            onEditPhoto={(i) => { setStudioOpen(false); setPhotoEditAt(i); }}
          />
        </Suspense>
      )}
      {photoEditAt != null && studioItems[photoEditAt] && (() => {
        const it = studioItems[photoEditAt];
        const back = () => { setPhotoEditAt(null); setStudioOpen(true); };
        return (
          <Suspense fallback={null}><PhotoStudio
            photos={[{ original: it.studioOriginal ?? it.file, edits: it.studioEdits }]}
            startIndex={0}
            startTab="crop"
            onClose={back}
            onDone={(results: StudioResult[]) => {
              const r = results[0];
              if (r) {
                const url = URL.createObjectURL(r.file);
                studioUrls.current.push(url);
                URL.revokeObjectURL(it.url);
                studioUrls.current = studioUrls.current.filter((u) => u !== it.url);
                setStudioItems((prev) => prev.map((x, j) => (j === photoEditAt ? { ...x, file: r.file, url, studioOriginal: r.original, studioEdits: r.edits } : x)));
              }
              back();
            }}
          /></Suspense>
        );
      })()}
      {studioItems.length > 0 && (
        <div data-attach-preview="media" className="mb-2 flex items-center gap-2 overflow-x-auto pt-1.5 [scrollbar-width:none]">
          {studioItems.map((it, i) => (
            <div key={it.id} className="relative shrink-0">
              <button
                type="button"
                onClick={() => openStudioAt(i)}
                aria-label={_copy('dmVideo.editItem', { defaultValue: 'Edit item {{value1}}', value1: i + 1 })}
                className="relative block h-16 w-16 overflow-hidden rounded-lg bg-zinc-900"
              >
                {it.kind === 'video'
                  ? <video src={it.url} muted playsInline preload="metadata" className={cn('h-full w-full object-cover', (it.lockPrice != null || it.options.hidden === 'reveal') && 'blur-sm')} />
                  : <img src={it.url} alt="" className={cn('h-full w-full object-cover', it.lockPrice != null && 'blur-sm')} />}
                <span className="absolute bottom-1 left-1 flex items-center gap-0.5">
                  {it.kind === 'video' && <Play className="h-3 w-3 fill-white text-white drop-shadow" />}
                  {it.lockPrice != null && <Lock className="h-3 w-3 text-white drop-shadow" />}
                  {it.options.hidden === 'reveal' && <EyeOff className="h-3 w-3 text-white drop-shadow" />}
                  {it.destruct && <Timer className="h-3 w-3 text-white drop-shadow" />}
                </span>
                {mediaSending && (
                  <span data-keep-dark role="status" aria-label={t('chat.photoUploading')} className="absolute inset-0 flex items-center justify-center bg-black/55">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </span>
                )}
              </button>
              {quickPhotos && it.kind === 'image' && it.file.type !== 'image/gif' && !mediaSending && (
                <button
                  type="button"
                  onClick={() => setMarkupAt(i)}
                  aria-label={t('features.cropDraw')}
                  title={t('features.cropDraw')}
                  data-keep-dark
                  className="absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white ring-1 ring-white/50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              {!mediaSending && (
              <button
                type="button"
                onClick={() => removeStudioItem(i)}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-md border border-white/20 bg-zinc-800 hover:bg-zinc-700"
                aria-label={_copy('copy.595b066a8838', { defaultValue: 'Remove attachment' })}
              >
                <X className="h-3 w-3 text-white" />
              </button>
              )}
            </div>
          ))}
          {quickPhotos && markupAt != null && studioItems[markupAt] && (
            <Suspense fallback={null}>
              <ImageMarkupDialog
                file={studioItems[markupAt].file}
                onClose={() => setMarkupAt(null)}
                onSave={(edited) => saveMarkup(markupAt, edited)}
              />
            </Suspense>
          )}
          {!mediaSending && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label={_copy('dmVideo.addMore', { defaultValue: 'Add photos or videos' })}
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/25 text-zinc-300 hover:bg-white/5"
          >
            <Plus className="h-5 w-5" />
          </button>
          )}
        </div>
      )}
      {imagePreviewUrl && (
        <div data-attach-preview="audio" className="mb-2 relative flex items-center gap-2 px-3 py-2 bg-zinc-800 rounded-lg max-w-[320px]">
          <SoundBar src={imagePreviewUrl} preload="metadata" className="w-[200px] shrink-0" />
          <span className="min-w-0 text-xs text-zinc-400 truncate" title={imageFile?.name}>{imageFile?.name}</span>
          <button aria-label={t('common.remove')}
            onClick={clearImage}
            className="absolute -top-2 -right-2 w-5 h-5 bg-zinc-800 border border-white/20 rounded-md flex items-center justify-center hover:bg-zinc-700 transition-colors"
          >
            <X className="w-3 h-3 text-white" />
          </button>
        </div>
      )}
      {packingName && (
        <button type="button" onClick={() => { packing.current?.abort(); packing.current = null; setPackingName(''); }}
          className="flex max-w-full items-center gap-2 py-2 text-sm text-foreground">
          <span className="truncate">{packingName} → ZIP…</span>
          <span>{t('common.cancel')}</span>
        </button>
      )}
      {gifUrl && <PastedGif url={gifUrl} onRemove={() => setGifUrl(null)} />}
      {/* Document Preview */}
      {docFile && (
        <div className="mb-2 relative inline-flex items-center gap-2 px-3 py-2 bg-zinc-800 rounded-lg max-w-[260px]">
          <FileText className="w-4 h-4 text-zinc-400 flex-shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm text-white truncate" title={docFile.name}>
              {docFile.name}
            </span>
            <span className="block text-xs text-zinc-400">
              {getAttachmentLabel(docFile.name)} · {formatAttachmentSize(docFile.size)}
            </span>
          </span>
          <button
            onClick={clearDoc}
            className="absolute -top-2 -right-2 w-5 h-5 bg-zinc-800 border border-white/20 rounded-md flex items-center justify-center hover:bg-zinc-700 transition-colors"
            aria-label={_copy("copy.595b066a8838", { defaultValue: "Remove attachment" })}
          >
            <X className="w-3 h-3 text-white" />
          </button>
        </div>
      )}
      {docFile && allowLock && (
        <div className="mb-2">
          <LockPriceControl value={docLockPrice} onChange={setDocLockPrice} kind="file" />
        </div>
      )}

      {/* Audio Preview */}
      {audioPreview && (
        <div className="mb-2 relative inline-flex items-center gap-2 px-3 py-2 bg-zinc-800 rounded-lg">
          <div className="w-2 h-2 rounded-full bg-white" />
          <span className="text-sm text-white">{_copy("copy.f5763184d69c", { defaultValue: "Voice message ({{value1}})", value1: formatDuration(audioPreview.duration) })}
          </span>
          <button aria-label={t('common.remove')}
            onClick={removeAudioPreview}
            className="ml-2 w-5 h-5 bg-zinc-800 border border-white/20 rounded-md flex items-center justify-center hover:bg-zinc-700 transition-colors"
          >
            <X className="w-3 h-3 text-white" />
          </button>
        </div>
      )}

      {allowDocuments && allowCamera && (
        <input key={draftKey} ref={cameraRef} type="file" accept="image/*,video/*" capture="environment" onChange={handleAttachPick} hidden />
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept={allowDocuments ? `image/*,video/*,audio/*,.html,.htm,${ATTACHMENT_ACCEPT}` : 'image/*'}
        onChange={handleAttachPick}
        multiple
        className="hidden"
      />
      {phoneB ? (
        <>
          {/* Phones: the Public Chat composer, line for line (same as the
              app's). The words on top, one row of tools under them: +, emoji,
              photo, mic, translate, AI, send. What a DM has on top of that
              (tip, poll, schedule, note, ask) lives in the drawer the + opens. */}
          <div
            data-chat-bar-a
            onPointerDown={(event) => {
              if (event.target !== event.currentTarget) return;
              event.preventDefault();
              textareaRef.current?.focus({ preventScroll: true });
            }}
          >
            <ChatLinkTextarea
              ref={textareaRef}
              data-chat-composer-input
              placeholder={replyTo ? _copy("governance.discussion.writeReply", { defaultValue: "Write a reply" }) : _copy("copy.69518e684f06", { defaultValue: "Type a message" })}
              value={message}
              onChange={(e) => {
                const val = e.target.value;
                setMessage(val);
                onTypingActivity?.(!sendDisabled && !!val.trim());
                mention.handleInput(val, e.target.selectionStart);
                const ta = e.target;
                requestAnimationFrame(() => {
                  ta.style.height = 'auto';
                  ta.style.height = `${Math.min(ta.scrollHeight, 128)}px`;
                });
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onFocus={() => { setComposerFocused(true); setTrayOpen(false); }}
              onBlur={() => {
                setComposerFocused(false);
                onTypingActivity?.(false);
              }}
              className="chat-text-input min-h-[52px] max-h-32 resize-none border-none bg-transparent p-0 pt-1 pr-1 text-base text-white placeholder:text-zinc-500 focus-visible:ring-0 focus-visible:ring-offset-0"
              rows={1}
            />
            <UserMentionDropdown
              query={mention.query}
              isOpen={mention.isOpen}
              position={mention.position}
              armed={mention.armed}
              selectedIndex={mention.selectedIndex}
              onSelectedIndexChange={mention.setSelectedIndex}
              onSelect={mention.handleSelect}
              onClose={mention.handleClose}
            />
            <div data-chat-row-a className="-mx-1.5 flex items-center justify-between pt-1">
              <button
                type="button"
                data-chat-plus
                aria-label={_copy('liveChat.attachTitle', { defaultValue: 'Add to message' })}
                aria-expanded={trayOpen}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { if (!trayOpen) textareaRef.current?.blur(); setTrayOpen((v) => !v); }}
                className={cn(ROW_A_BUTTON, trayOpen ? 'text-white' : 'text-zinc-400', '[&>svg]:h-[22px] [&>svg]:w-[22px]')}
              >
                {trayOpen ? <X /> : <Plus strokeWidth={2} />}
              </button>
              <EmojiGifPicker
                onEmojiSelect={handleEmojiSelect}
                onGifSelect={handleGifSelect}
                triggerLabel={_copy('dm.trayGif', { defaultValue: 'GIF & emoji' })}
                triggerClassName={cn(ROW_A_BUTTON, 'text-zinc-400 hover:bg-transparent hover:text-zinc-400')}
              />
              <button
                type="button"
                data-chat-tool="attach"
                aria-label={allowDocuments ? _copy('dm.attachPhotoOrVideoOrFile', { defaultValue: 'Photo, video or file' }) : _copy("copy.1aa4cb0bcca7", { defaultValue: "Image" })}
                onClick={() => fileInputRef.current?.click()}
                className={cn(ROW_A_BUTTON, 'text-zinc-400')}
              >
                <Images />
              </button>
              {videoNotes ? (
                <NoteRecordButton
                  key={draftKey}
                  voiceMaxSeconds={voiceMaxDuration}
                  onVoice={handleVoiceNote}
                  onRecordingChange={onRecordingActivity}
                  onVideo={handleVideoNote}
                  allowPlayOnce={playOnceNotes}
                  confirmVoice={confirmVoice}
                  disabled={sendDisabled || isSendingFee}
                  className={cn(ROW_A_BUTTON, 'text-zinc-400')}
                />
              ) : (
                <VoiceRecorder
                  maxDuration={voiceMaxDuration}
                  onRecordingComplete={handleVoiceRecordingComplete}
                  onRecordingChange={onRecordingActivity}
                  disabled={sendDisabled || isSendingFee}
                  triggerLabel={_copy('dm.trayVoice', { defaultValue: 'Voice note' })}
                  triggerClassName={cn(ROW_A_BUTTON, 'text-zinc-400')}
                />
              )}
              <Popover open={translatePickOpen} onOpenChange={setTranslatePickOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="chat-translate-tile"
                    aria-label={_copy('copy.8fe147696fbf', { defaultValue: 'Translate' })}
                    title={SUPPORTED_LANGUAGES.find(l => l.code === translateTo)?.nativeName ?? translateTo}
                    disabled={!message.trim() || isTranslating}
                    onMouseDown={(e) => e.preventDefault()}
                    // Tap translates; hold (or right-click) picks the language, as in the app.
                    onPointerDown={() => {
                      translateHeld.current = false;
                      if (translateHoldTimer.current) clearTimeout(translateHoldTimer.current);
                      translateHoldTimer.current = setTimeout(() => { translateHeld.current = true; setTranslatePickOpen(true); }, 450);
                    }}
                    onPointerUp={() => { if (translateHoldTimer.current) clearTimeout(translateHoldTimer.current); }}
                    onPointerLeave={() => { if (translateHoldTimer.current) clearTimeout(translateHoldTimer.current); }}
                    onContextMenu={(e) => { e.preventDefault(); translateHeld.current = true; setTranslatePickOpen(true); }}
                    onClick={(e) => {
                      e.preventDefault();
                      if (translateHeld.current) { translateHeld.current = false; return; }
                      void handleTranslate();
                    }}
                    className={cn(ROW_A_BUTTON, message.trim() ? 'text-zinc-400' : 'text-zinc-600')}
                  >
                    {isTranslating ? <Loader2 className="animate-spin" /> : <Languages />}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="center" side="top" sideOffset={6} className="w-56 p-1 bg-black/80 backdrop-blur-[24px] border border-white/10 text-white">
                  <select
                    aria-label={_copy('copy.a4fe65264ef7', { defaultValue: 'Language' })}
                    value={translateTo}
                    onChange={(e) => { chooseTranslateTo(e.target.value); setTranslatePickOpen(false); void handleTranslate(e.target.value); }}
                    className="w-full text-[13px]"
                  >
                    {SUPPORTED_LANGUAGES.map(l => (
                      <option key={l.code} value={l.code} className="bg-zinc-900 text-white">{l.nativeName}</option>
                    ))}
                  </select>
                </PopoverContent>
              </Popover>
              <button
                type="button"
                aria-label={_copy("copy.a91c19f54936", { defaultValue: "Enhance" })}
                disabled={!message.trim() || isEnhancing}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleEnhanceText()}
                className={cn(ROW_A_BUTTON, message.trim() ? 'text-white' : 'text-zinc-600', '[&>svg]:h-[22px] [&>svg]:w-[22px]')}
              >
                {isEnhancing ? <Loader2 className="animate-spin" /> : <Sparkles />}
              </button>
              <button
                type="button"
                data-chat-send-a
                aria-label={_copy('dm.sendMessage', { defaultValue: 'Send message' })}
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleSend}
                disabled={sendDisabled || isSendingFee || mediaSending || !hasSomethingToSend}
                title={sendDisabled ? sendDisabledReason : feeAmount ? t('messages.feePerMessage', { amount: feeAmount.toLocaleString() }) : undefined}
                className={cn(ROW_A_BUTTON, 'gap-1 [&>svg]:h-[22px] [&>svg]:w-[22px]', feeAmount ? 'flex w-auto px-2' : '', hasSomethingToSend && !sendDisabled ? 'text-white' : 'text-zinc-600')}
              >
                {isSendingFee || mediaSending ? <Loader2 className="animate-spin" /> : (
                  <>
                    {!!feeAmount && <span className="text-[11px] font-semibold leading-none">{feeAmount.toLocaleString()}</span>}
                    <Send />
                  </>
                )}
              </button>
            </div>
          </div>
          {trayOpen && (
            <div data-chat-tray className="grid grid-cols-4 gap-x-1 gap-y-3 px-0.5 pb-1 pt-3">
              {allowDocuments && allowCamera && (
                <TrayCell label={t('dm.opened.camera', 'Camera')} onClick={() => { setTrayOpen(false); cameraRef.current?.click(); }}>
                  <Camera />
                </TrayCell>
              )}
              {allowDocuments && (
                <TrayCell label={_copy('dm.attachFileOrAudio')} onClick={() => { setTrayOpen(false); fileInputRef.current?.click(); }}>
                  <Paperclip />
                </TrayCell>
              )}
              {onTipClick && (
                <TrayCell label={_copy('dm.trayTip', { defaultValue: 'Tip' })} onClick={() => { setTrayOpen(false); onTipClick(); }}><Gem /></TrayCell>
              )}
              {onGiftClick && (
                <TrayCell label={t('groupGift.short', { defaultValue: 'Gift' })} onClick={() => { setTrayOpen(false); onGiftClick(); }}><GiftIcon /></TrayCell>
              )}
              {onPollClick && (
                <TrayCell label={_copy('dm.trayPoll', { defaultValue: 'Poll' })} onClick={() => { setTrayOpen(false); onPollClick(); }}><BarChart3 /></TrayCell>
              )}
              {onScheduleClick && (
                <TrayCell label={_copy('dm.traySchedule', { defaultValue: 'Schedule' })} data-chat-tool="schedule" onClick={() => { setTrayOpen(false); scheduleDraft(); }}>
                    <Clock />
                    {scheduledCount > 0 && <span aria-hidden className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-current" />}
                  </TrayCell>
              )}
              {onNoteClick && (
                <TrayCell label={_copy('notes.yourNote', { defaultValue: 'Your note' })} data-chat-tool="note" onClick={() => { setTrayOpen(false); onNoteClick(); }}><Quote /></TrayCell>
              )}
              <TrayCell label={_copy('dm.trayAsk', { defaultValue: 'Ask @assistant' })} onClick={() => { setTrayOpen(false); handleAskAssistant(); }}><MessageCircleQuestion /></TrayCell>
            </div>
          )}
        </>
      ) : (
      // Input Area
      <div>
        <ChatLinkTextarea
          ref={textareaRef}
          data-chat-composer-input
          placeholder={replyTo && phone ? _copy("governance.discussion.writeReply", { defaultValue: "Write a reply" }) : _copy("copy.69518e684f06", { defaultValue: "Type a message" })}
          value={message}
          onChange={(e) => {
            const val = e.target.value;
            setMessage(val);
            onTypingActivity?.(!sendDisabled && !!val.trim());
            mention.handleInput(val, e.target.selectionStart);
            // Auto-resize — deferred to avoid forced synchronous reflow
            const ta = e.target;
            requestAnimationFrame(() => {
              ta.style.height = 'auto';
              ta.style.height = `${Math.min(ta.scrollHeight, 128)}px`;
            });
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onFocus={() => setComposerFocused(true)}
          onBlur={() => {
            setComposerFocused(false);
            onTypingActivity?.(false);
          }}
          className="chat-text-input min-h-[52px] max-h-32 resize-none bg-transparent border-none text-base md:text-sm text-white placeholder:text-zinc-500 p-0 pt-1 pr-1 focus-visible:ring-0 focus-visible:ring-offset-0"
          rows={1}
        />

        <UserMentionDropdown
          query={mention.query}
          isOpen={mention.isOpen}
          position={mention.position}
          armed={mention.armed}
          selectedIndex={mention.selectedIndex}
          onSelectedIndexChange={mention.setSelectedIndex}
          onSelect={mention.handleSelect}
          onClose={mention.handleClose}
        />

        {/* Action buttons. Spread across the full width on touch layouts —
            bunched into the right corner they were a cramped huddle of 32px
            targets directly over the reply rail, and the thumb that reaches
            the send button cannot reach the first of them. Wide layouts keep
            the conventional right-hand cluster, where a row of icons stretched
            across 700px would read as unrelated controls. */}
        <div className="flex items-center justify-between gap-0.5 pt-1 lg:justify-end">
          {/* No orb here. The rail carries the only orb: one control, in one
              place, on every surface. */}
          {onTipClick && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button aria-label={t('comments.tip')}
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-white/70 hover:text-white hover:bg-zinc-700"
                  onClick={onTipClick}
                >
                  <Gem className="w-5 h-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{_copy("copy.3dd188029374", { defaultValue: "Send a tip" })}</TooltipContent>
            </Tooltip>
          )}

          {onGiftClick && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              data-group-gift-open
              className="h-8 w-8 text-white/70 hover:text-white hover:bg-zinc-700"
              title={t('groupGift.titleChat', { defaultValue: 'Gift for the chat' })}
              aria-label={t('groupGift.titleChat', { defaultValue: 'Gift for the chat' })}
              onClick={onGiftClick}
            >
              <GiftIcon className="w-5 h-5" />
            </Button>
          )}

          {onScheduleClick && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  data-chat-tool="schedule"
                  aria-label={_copy("dmSchedule.button", { defaultValue: "Schedule message" })}
                  className="relative h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  // Keeps the caret (and the phone keyboard) where it is.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={scheduleDraft}
                >
                  <Clock className="w-5 h-5" />
                  {scheduledCount > 0 && (
                    <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{_copy("dmSchedule.button", { defaultValue: "Schedule message" })}</TooltipContent>
            </Tooltip>
          )}

          {onNoteClick && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  data-chat-tool="note"
                  aria-label={_copy("notes.yourNote", { defaultValue: "Your note" })}
                  className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  onClick={onNoteClick}
                >
                  <Quote className="w-5 h-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{_copy("notes.yourNote", { defaultValue: "Your note" })}</TooltipContent>
            </Tooltip>
          )}

          {onPollClick && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={_copy("copy.b2b9c2e81c4c", { defaultValue: "Create poll" })}
                  className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  onClick={onPollClick}
                >
                  <BarChart3 className="w-5 h-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{_copy("copy.b2b9c2e81c4c", { defaultValue: "Create poll" })}</TooltipContent>
            </Tooltip>
          )}

          <EmojiGifPicker
            onEmojiSelect={handleEmojiSelect}
            onGifSelect={handleGifSelect}
          />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                data-chat-tool="attach"
                className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                onClick={() => fileInputRef.current?.click()}
                aria-label={allowDocuments
                  ? _copy("dm.attachAnything", { defaultValue: "Attach a photo, video, audio or file" })
                  : _copy("copy.1aa4cb0bcca7", { defaultValue: "Image" })}
              >
                <Paperclip className="w-5 h-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{allowDocuments
              ? _copy("dm.attachAnything", { defaultValue: "Attach a photo, video, audio or file" })
              : _copy("copy.21298c62c8e5", { defaultValue: "Attach a file" })}</TooltipContent>
          </Tooltip>

          {!voiceAsPrimaryAction && (videoNotes ? (
            <NoteRecordButton
              key={draftKey}
              voiceMaxSeconds={voiceMaxDuration}
              onVoice={handleVoiceNote}
              onRecordingChange={onRecordingActivity}
              onVideo={handleVideoNote}
              allowPlayOnce={playOnceNotes}
              confirmVoice={confirmVoice}
              disabled={sendDisabled}
            />
          ) : (
            <VoiceRecorder
              maxDuration={voiceMaxDuration}
              onRecordingComplete={handleVoiceRecordingComplete}
              onRecordingChange={onRecordingActivity}
              disabled={sendDisabled}
            />
          ))}


          <Popover>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                    disabled={isEnhancing || isTranslating}
                  >
                    {isEnhancing || isTranslating ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>{_copy("copy.11fb682be0a0", { defaultValue: "AI" })}</TooltipContent>
            </Tooltip>
            <PopoverContent
              align="end"
              sideOffset={6}
              className="w-60 p-1 bg-black/80 backdrop-blur-[24px] border border-white/10 text-white"
            >
              <button
                type="button"
                onClick={(e) => {
                  handleEnhanceText();
                  // Close popover by blurring
                  (e.currentTarget.closest('[data-radix-popper-content-wrapper]') as HTMLElement | null)?.blur();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-sm hover:bg-white/10 transition-colors text-left"
              >
                <Wand2 className="w-4 h-4 text-zinc-300" />
                <span>{_copy("copy.0563e717bbdb", { defaultValue: "Fix spelling & grammar" })}</span>
              </button>
              <div className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-sm hover:bg-white/10 transition-colors">
                <button
                  type="button"
                  data-testid="chat-translate"
                  onClick={(e) => {
                    void handleTranslate();
                    (e.currentTarget.closest('[data-radix-popper-content-wrapper]') as HTMLElement | null)?.blur();
                  }}
                  disabled={!message.trim()}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left disabled:opacity-50"
                >
                  <Languages className="w-4 h-4 text-zinc-300 flex-shrink-0" />
                  <span className="min-w-0 truncate">{_copy('copy.8fe147696fbf', { defaultValue: 'Translate' })}</span>
                </button>
                <select
                  aria-label={_copy('copy.a4fe65264ef7', { defaultValue: 'Language' })}
                  value={translateTo}
                  onChange={(e) => chooseTranslateTo(e.target.value)}
                  className="w-28 shrink-0 text-[11px]"
                >
                  {SUPPORTED_LANGUAGES.map(l => (
                    <option key={l.code} value={l.code} className="bg-zinc-900 text-white">{l.nativeName}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => handleAskAssistant()}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-sm hover:bg-white/10 transition-colors text-left"
              >
                <MessageCircleQuestion className="w-4 h-4 text-zinc-300" />
                <span>{_copy("dm.trayAsk", { defaultValue: "Ask @assistant" })}</span>
              </button>
            </PopoverContent>
          </Popover>

          {voiceAsPrimaryAction && (videoNotes ? (showVoiceAction ? (
            <NoteRecordButton
              key={draftKey}
              voiceMaxSeconds={voiceMaxDuration}
              onVoice={handleVoiceNote}
              onRecordingChange={onRecordingActivity}
              onVideo={handleVideoNote}
              allowPlayOnce={playOnceNotes}
              confirmVoice={confirmVoice}
              disabled={sendDisabled || isSendingFee}
            />
          ) : null) : (
            <VoiceRecorder
              maxDuration={voiceMaxDuration}
              onRecordingComplete={handleVoiceRecordingComplete}
              onRecordingChange={onRecordingActivity}
              disabled={sendDisabled || isSendingFee}
              hideTrigger={!showVoiceAction}
              triggerLabel={_copy('dm.trayVoice', { defaultValue: 'Voice note' })}
            />
          ))}
          {!showVoiceAction && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={`h-8 ${feeAmount ? 'w-auto px-2 gap-1' : 'w-8'} ${sendDisabled ? 'text-zinc-600 cursor-not-allowed' : 'text-zinc-400 hover:text-white hover:bg-zinc-700'}`}
              // Don't steal focus from the textarea — keeps the on-screen
              // keyboard open across sends instead of collapsing every tap.
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleSend}
              disabled={sendDisabled || isSendingFee || mediaSending || !hasSomethingToSend}
              aria-label={_copy('dm.sendMessage', { defaultValue: 'Send message' })}
              title={sendDisabled ? sendDisabledReason : feeAmount ? t('messages.feePerMessage', { amount: feeAmount.toLocaleString() }) : undefined}
            >
              {isSendingFee || mediaSending ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  {!!feeAmount && (
                    <span className={`text-[11px] font-semibold leading-none ${sendDisabled ? 'text-zinc-600' : 'text-white'}`}>
                      {feeAmount.toLocaleString()}
                    </span>
                  )}
                  <Send className="w-5 h-5" />
                </>
              )}
            </Button>
          )}
        </div>
      </div>
      )}

      {/* Phones and tablets: the same rail, under the composer, filling the
          band the bottom nav vacates while a conversation is open. It exists
          to be dismissed by use — focusing the composer raises the keyboard,
          the keyboard claims this exact space, so the rail stands down on
          focus and stays down once there is typed text. */}
      {showRail && narrowViewport && (
        <SmartReplyRail
          {...railProps}
          className="lg:hidden pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        />
      )}
    </div>
    </>
  );
}

/** One tool in the phone row under the field: 38px square, icon 20px, like the app. */
const ROW_A_BUTTON = 'grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[10px] bg-transparent p-0 transition-opacity disabled:cursor-default disabled:opacity-45 active:opacity-60 [&>svg]:h-5 [&>svg]:w-5';

/** One tile in the phone composer's + drawer: the icon with its name under it. */
function TrayCell({ label, children, onClick, ...props }: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  'data-chat-tool'?: string;
}) {
  return (
    <button type="button" data-tray-cell aria-label={label} onClick={onClick} {...props}
      className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl text-center text-white active:opacity-70">
      <span data-tray-face className="relative grid size-[54px] place-items-center rounded-[13px] bg-white/[0.08] [&>svg]:size-[23px]">
        {children}
      </span>
      <span className="line-clamp-2 text-[11.5px] font-semibold leading-[14px]">{label}</span>
    </button>
  );
}
