import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useDraftState } from '@/hooks/use-draft-state';
/**
 * Threaded Comments
 * =================
 * The comment thread under a Supabase-backed thing — a feature request, a
 * governance proposal. One UI for every table that follows the
 * `lib/comment-threads` shape: same row treatment, same thread line through
 * the avatars, same reaction ladder, same "reply to a row by tapping it" as
 * the post comment section (`components/app/cards/CommentsSection.tsx`).
 *
 * It owns no data. Each surface brings its own hook (the table, the reactions
 * table, the cache keys) and its own words, so the two boards can never drift
 * apart on behaviour while still reading in their own voice.
 *
 * @module components/app/comments/ThreadedComments
 */

import SendIcon from "@/components/ui/cut-icons/send";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation as useI18n } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { Languages, Loader2, Square, Undo2 } from "lucide-react";
import X from "@/components/ui/cut-icons/close";
import Paperclip from '@/components/ui/cut-icons/attach';
import Plus from '@/components/ui/cut-icons/add';
import Mic from "@/components/ui/cut-icons/mic";

import { useComposeTranslate } from '@/hooks/use-compose-translate';

import { SUPPORTED_LANGUAGES } from '@/i18n';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { UserMentionDropdown } from '@/components/app/mentions';
import { bringIntoView, revealInList } from '@/lib/focus-scroll';
import { pastedGif } from '@/lib/pasted-gif';
import { gifAsFile, isGiphyGif } from '@/lib/gif-file';
import { EmojiGifPicker } from '@/components/app/chat/EmojiGifPicker';
import { PostCommentRow, CommentCreatorContext } from '@/components/app/cards/CommentsSection';
import { CommentLikersDrawer } from '@/components/app/cards/CommentLikersDrawer';
import { VoiceStripPlayer } from '@/components/app/audio/VoiceStripPlayer';
import { useMention } from '@/hooks/use-mention';
import { isPositiveReaction, reactionForThumbTap, type PostReaction } from '@/lib/reactions';
import { buildAvatarUrl } from '@/lib/media-url';
import { formatTimeAgo } from '@/lib/feed-utils';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { Comment } from '@/lib/comment-mapper';
import type { CommentLikersResponse } from '@/lib/api/dehub';
import { CommentPhotoEditor, EditPhotoBadge, useEditPhotoLabel, type CommentPhotoEdit, type CommentPhotoSource } from './CommentPhotoEditor';
import { COMMENT_ATTACH_ACCEPT, COMMENT_ATTACH_LIMITS, commentAttachmentKind, dragHasFiles, firstAttachableFile } from '@/lib/comment-attachments';
import { createVoiceRecorder, voiceRecordingBlob, voiceRecordingFile } from '@/lib/voice-recording';
import { useVoiceReplyLimit } from '@/hooks/use-voice-reply-limit';
import { useScreenAwake } from '@/hooks/use-screen-awake';
import { writeUpTake } from '@/lib/dictation-take';
import {
  countThreadComments,
  type CommentMediaInput,
  type CommentThread,
  type ThreadedComment,
} from '@/lib/comment-threads';
import { profilePath } from '@/lib/profile-path';
import { isAssistantAddress } from '@/lib/assistant';
import { personName, personHandle } from '@/lib/person-name';
import { dropReplyMention } from '@/lib/reply-mention';
import { foldPhotoFollowUps } from '@/lib/comment-photo-groups';

/** The Requests reply box's own Translate language (English unless changed). */
const REQUESTS_TRANSLATE_TO_KEY = 'riftn.requests.translateTo';

/** Replies shown before the thread collapses behind "Show N more". */
const VISIBLE_REPLIES = 1;

/** Every string the thread renders, already translated by the surface. */
export interface ThreadedCommentsLabels {
  /** Composer placeholder for a new top-level comment. */
  addComment: string;
  /** Composer placeholder while replying. */
  writeReply: string;
  /** Aria label on the reply icon. */
  reply: string;
  replyingTo: (name: string) => string;
  /** Shown beside the time on a row its author edited. */
  edited: string;
  /** The thread has no comments. */
  empty: string;
  showMoreReplies: (count: number) => string;
  /** When set, a signed-out viewer sees this instead of the composer. */
  signInToComment?: string;
  /** When both are set, deleting asks first. */
  deleteTitle?: string;
  deleteDescription?: string;
}

/**
 * A Supabase row in the post thread's `Comment` shape, so the post section's
 * own row draws it — same avatar, badge, menu, link cards, media and tray.
 */
function toPostComment(comment: ThreadedComment): Comment {
  const address = comment.wallet_address.toLowerCase();
  const handle = comment.username || address;
  const mediaUrl = comment.media_url || undefined;
  const type = comment.media_type;
  return {
    id: comment.id,
    username: handle,
    avatar: comment.avatar ? buildAvatarUrl(address, comment.avatar) || undefined : undefined,
    text: comment.content,
    imageUrl: mediaUrl && (type === 'image' || type === 'gif') ? mediaUrl : undefined,
    videoUrl: mediaUrl && type === 'video' ? mediaUrl : undefined,
    voiceNote: mediaUrl && (type === 'audio' || type === 'voice')
      ? { url: mediaUrl, duration: comment.media_duration ?? 0 }
      : undefined,
    likes: comment.likes,
    dislikes: comment.dislikes,
    views: 0,
    timeAgo: formatTimeAgo(comment.created_at),
    createdAt: new Date(comment.created_at),
    isLiked: !!comment.myReaction && isPositiveReaction(comment.myReaction),
    isDisliked: comment.myReaction === 'dislike',
    myReaction: comment.myReaction,
    reactionCounts: comment.reactionCounts,
    replyToId: comment.parent_id ?? undefined,
    address,
    badgeLookupId: handle,
  };
}

/** How long a picked audio file plays, for the strip player's label. */
function audioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (seconds: number) => { URL.revokeObjectURL(url); resolve(Math.round(seconds) || 0); };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

interface PendingMedia extends CommentMediaInput {
  /** Local preview while it is attached. */
  preview: string;
  /** A photo keeps its untouched original so the editor can reopen it as left. */
  photo?: CommentPhotoSource;
}

/** The attachment side of a surface: where files go, and who liked what. */
export interface ThreadedCommentsMedia {
  /** Store one picked or recorded file and hand back its public URL. */
  upload: (file: File) => Promise<string>;
}
export interface ThreadedCommentsProps<C extends ThreadedComment> {
  draftScope: string;
  translateDraft?: boolean;
  /** The mic writes what was said into the box instead of attaching a voice note. */
  dictate?: boolean;
  threads: CommentThread<C>[] | undefined;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  /** Whose thing this thread hangs off — their rows are marked Creator. */
  entityAuthorAddress: string;
  /** A comment a notification pointed at — ringed and forced into view. */
  focusCommentId?: string | null;
  scrollToComment?: (row: Element) => void;
  labels: ThreadedCommentsLabels;
  /** A reaction is in flight; the thumbs wait for it. */
  busy: boolean;
  submitting: boolean;
  /**
   * Save a comment. Resolves once it is written; the composer clears itself
   * and opens the thread the reply landed in. A rejection leaves the draft
   * in place — the hook has already said why.
   */
  onSubmit: (input: { content: string; parent: C | null; media?: CommentMediaInput | null }) => Promise<unknown>;
  onEdit: (comment: C, content: string) => Promise<unknown>;
  onDelete: (comment: C) => void;
  onReact: (comment: C, reaction: PostReaction) => void;
  /** What each comment has been tipped, by id. Left out, the rows carry no tip button. */
  tips?: Record<string, { total: number; mine: boolean }> | null;
  /** Tip whoever wrote it. */
  onTip?: (comment: C) => void;
  /** Turns on the paperclip, GIFs and voice notes — tables with media columns only. */
  media?: ThreadedCommentsMedia;
  /** "Copy link" on a row. */
  permalink?: (commentId: string) => string;
  /** Who liked your own comment, for the likers sheet its thumb opens. */
  loadLikers?: (commentId: string | number, page?: number, limit?: number) => Promise<CommentLikersResponse>;
  /** Tailwind cap on the list before it scrolls; the card variant is shorter. */
  listMaxHeightClass?: string;
  /** Longest comment in characters. */
  maxLength?: number;
  /**
   * Photos one send can carry. Past the first, each extra photo goes out as
   * its own reply under the comment, so pasting several screenshots keeps
   * them together in one thread.
   */
  maxImages?: number;
}

const NOOP = () => {};
/** Dictation is typed text, so a take may run longer than a voice note. */
const DICTATION_SECONDS = 120;
const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function ThreadedComments<C extends ThreadedComment>({
  draftScope,
  translateDraft = false,
  dictate = false,
  threads,
  isLoading,
  isError,
  isFetching,
  onRetry,
  entityAuthorAddress,
  focusCommentId,
  scrollToComment = bringIntoView,
  labels,
  busy,
  submitting,
  onSubmit,
  onEdit,
  onDelete,
  onReact,
  tips,
  onTip,
  media,
  permalink,
  loadLikers,
  listMaxHeightClass = 'max-h-96',
  maxLength = 500,
  maxImages = 1,
}: ThreadedCommentsProps<C>) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const viewer = walletAddress?.toLowerCase() ?? null;
  const entityAuthor = entityAuthorAddress.toLowerCase();

  const [text, setText] = useDraftState(`${draftScope}:text`, '');
  // The Requests board is read in English: the reply box translates to English
  // unless the person picked another language for it.
  const [chosenTarget, setChosenTarget] = useState<string | null>(() => {
    try { return localStorage.getItem(REQUESTS_TRANSLATE_TO_KEY); } catch { return null; }
  });
  const targetLang = chosenTarget ?? 'en';
  /** What was typed before Translate, so Undo can put it back. */
  const [beforeTranslate, setBeforeTranslate] = useState<{ original: string; translated: string } | null>(null);
  const translator = useComposeTranslate(text, translated => {
    if (translated.length > maxLength) {
      toast.error(t('articles.bodyTooLong', { count: translated.length - maxLength }));
      return;
    }
    const original = text;
    setText(current => current === original ? translated : current);
    setBeforeTranslate({ original, translated });
  });
  const undoTranslate = beforeTranslate && text === beforeTranslate.translated ? beforeTranslate : null;
  const [replyTo, setReplyTo] = useDraftState<C | null>(`${draftScope}:reply`, null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<C | null>(null);
  const [likersFor, setLikersFor] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<PendingMedia | null>(null);
  /** Photos after the first, when this surface takes several. */
  const [extraImages, setExtraImages] = useState<PendingMedia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const voiceLimit = useVoiceReplyLimit(isAuthenticated && recording && !dictate, walletAddress);
  const recordLimit = dictate ? DICTATION_SECONDS : voiceLimit;
  useScreenAwake(recording);
  const [dragOver, setDragOver] = useState(false);
  const recordSecondsRef = useRef(0);
  recordSecondsRef.current = recordSeconds;
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // One line sits beside the buttons. Once the text needs a second line it
  // takes the whole width and the buttons drop to their own row underneath,
  // so no line is cut short by the button column. Back to one bar when cleared.
  const [stacked, setStacked] = useState(false);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = '0px';
    const needed = input.scrollHeight;
    input.style.height = `${Math.min(140, Math.max(32, needed))}px`;
    if (!text) { if (stacked) setStacked(false); }
    else if (!stacked && (text.includes('\n') || needed > 36)) setStacked(true);
  }, [text, stacked]);

  const mention = useMention({
    inputRef,
    onMentionInsert: (_user, newText) => setText(newText.slice(0, maxLength)),
  });

  // Every row id to its own comment, so the post row's id-based callbacks
  // find the record they were tapped on.
  const byId = useMemo(() => {
    const map = new Map<string, C>();
    for (const thread of threads ?? []) {
      map.set(thread.comment.id, thread.comment);
      for (const reply of thread.replies) map.set(reply.id, reply);
    }
    return map;
  }, [threads]);
  const byIdRef = useRef(byId);
  byIdRef.current = byId;

  // Photos sent together were saved one row each; they show as one comment
  // with one grid (lib/comment-photo-groups).
  const folded = useMemo(() => foldPhotoFollowUps(threads ?? []), [threads]);
  const foldedPhotos = folded.photos;
  const foldedPhotosRef = useRef(foldedPhotos);
  foldedPhotosRef.current = foldedPhotos;

  const shaped = useMemo(() => {
    const map = new Map<string, Comment>();
    for (const [id, comment] of byId) {
      const row = toPostComment(comment);
      const extras = foldedPhotos.get(id);
      if (extras && row.imageUrl) row.photoUrls = [row.imageUrl, ...extras.map((extra) => extra.media_url as string)];
      map.set(id, row);
    }
    return map;
  }, [byId, foldedPhotos]);
  /** Deleting a comment takes the photos that were sent with it too. */
  const deleteWithPhotos = useCallback((comment: C) => {
    onDelete(comment);
    for (const extra of foldedPhotosRef.current.get(comment.id) ?? []) onDelete(extra);
  }, [onDelete]);

  // A thread holding the linked comment opens itself, or the row the
  // notification was about would sit behind "Show N more replies".
  useEffect(() => {
    if (!focusCommentId || !threads) return;
    const owner = threads.find(
      (thread) => thread.comment.id === focusCommentId || thread.replies.some((reply) => reply.id === focusCommentId),
    );
    if (owner) setExpanded((prev) => new Set(prev).add(owner.comment.id));
  }, [focusCommentId, threads]);

  // Then bring that row on screen and light it, once, as soon as it exists.
  // The list scrolls inside itself, so the glow alone left a reply that sat
  // below the fold of the box unseen.
  const listRef = useRef<HTMLDivElement>(null);
  const scrolledToRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusCommentId || scrolledToRef.current === focusCommentId) return;
    const row = listRef.current?.querySelector(`[data-comment-id="${CSS.escape(focusCommentId)}"]`);
    if (!row) return;
    scrolledToRef.current = focusCommentId;
    scrollToComment(row);
  }, [focusCommentId, threads, expanded, scrollToComment]);

  // The comment just sent, brought into view once it is drawn. Only the
  // list's own box moves; the page stays where the reader left it.
  const [justSent, setJustSent] = useState<string | null>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!justSent || !list) return;
    const row = list.querySelector(`[data-comment-id="${CSS.escape(justSent)}"]`);
    if (!row) return;
    setJustSent(null);
    revealInList(list, row);
  }, [justSent, threads, expanded]);

  useEffect(() => () => {
    recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
  }, []);
  useEffect(() => () => {
    if (attachment?.preview.startsWith('blob:')) URL.revokeObjectURL(attachment.preview);
  }, [attachment]);

  const handleReply = useCallback((id: string) => {
    const comment = byIdRef.current.get(id);
    if (!comment) return;
    if (!isAuthenticated) { openLoginModal(); return; }
    setReplyTo(comment);
    // Every reply that threads on this platform carries the "@name " prefix,
    // so the ones that read like replies and the ones that are replies match.
    const prefix = comment.username ? `@${comment.username} ` : '';
    setText((current) => (current.startsWith(prefix) ? current : prefix + current));
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [isAuthenticated, openLoginModal, setReplyTo, setText]);

  const onTipRef = useRef(onTip);
  onTipRef.current = onTip;
  const handleTip = useCallback((id: string) => {
    const comment = byIdRef.current.get(id);
    if (comment) onTipRef.current?.(comment);
  }, []);
  const handleReact = useCallback((id: string, reaction: PostReaction) => {
    const comment = byIdRef.current.get(id);
    if (!comment) return;
    if (!isAuthenticated) { openLoginModal(); return; }
    onReact(comment, reaction);
  }, [isAuthenticated, openLoginModal, onReact]);

  const handleLike = useCallback((id: string) => {
    const comment = byIdRef.current.get(id);
    if (!comment) return;
    handleReact(id, reactionForThumbTap(comment.myReaction, comment.reactionCounts));
  }, [handleReact]);

  const handleEdit = useCallback(async (id: string, content: string) => {
    const comment = byIdRef.current.get(id);
    if (!comment || !content.trim()) return false;
    try { await onEdit(comment, content); return true; } catch { return false; }
  }, [onEdit]);

  const askDelete = labels.deleteTitle && labels.deleteDescription;
  const handleDelete = useCallback((id: string) => {
    const comment = byIdRef.current.get(id);
    if (!comment) return;
    if (askDelete) setPendingDelete(comment);
    else deleteWithPhotos(comment);
  }, [askDelete, deleteWithPhotos]);

  const handleUserPress = useCallback((username: string) => {
    navigate(profilePath(username.replace(/^@/, '')));
  }, [navigate]);

  const handleShowLikers = useCallback((id: string) => {
    if (loadLikers) setLikersFor(id);
  }, [loadLikers]);

  // ── Attachments ───────────────────────────────────────────────────────────

  const attachFile = useCallback(async (file: File, voice = false) => {
    if (!media) return;
    if (!isAuthenticated) { openLoginModal(); return; }
    const kind = commentAttachmentKind(file);
    if (!kind) { toast.error(t('comments.attachUnsupported')); return; }
    if (file.size > COMMENT_ATTACH_LIMITS[kind]) {
      toast.error(t('comments.attachTooLarge', { size: Math.round(COMMENT_ATTACH_LIMITS[kind] / (1024 * 1024)) }));
      return;
    }
    setUploading(true);
    try {
      const [url, duration] = await Promise.all([
        media.upload(file),
        kind === 'audio' ? audioDuration(file) : Promise.resolve(null),
      ]);
      setAttachment({
        url,
        type: voice ? 'voice' : kind,
        duration,
        preview: URL.createObjectURL(file),
        ...(kind === 'image' && !voice && file.type !== 'image/gif' ? { photo: { original: file } } : {}),
      });
    } catch {
      toast.error(t('comments.attachUploadFailed'));
    } finally {
      setUploading(false);
    }
  }, [media, isAuthenticated, openLoginModal, t]);

  const attachGif = (url: string) => {
    if (isGiphyGif(url)) { setAttachment({ url, type: 'gif', preview: url }); return; }
    void gifAsFile(url).then(attachFile, () => toast.error(t('comments.attachUploadFailed')));
  };

  /**
   * Several photos at once (paste, drop or the picker). The first fills the
   * empty attachment slot, the rest queue as extra photos. Anything that isn't
   * a still photo, or a surface that takes one file, goes the one-file way.
   */
  const imageRoom = maxImages - (attachment ? 1 : 0) - extraImages.length;
  const canAddImages = maxImages > 1 && imageRoom > 0 && (!attachment || attachment.type === 'image');
  const photoCount = (attachment ? 1 : 0) + extraImages.length;
  /** Photos (or a first photo on its way up) show as the tile row, not the single-file box. */
  const photoStrip = maxImages > 1 && !recording && !transcribing
    && (attachment ? attachment.type === 'image' : uploading);
  const attachFiles = useCallback(async (list: FileList | File[] | null | undefined) => {
    const files = Array.from(list ?? []);
    const photos = files.filter((file) => commentAttachmentKind(file) === 'image' && file.type !== 'image/gif');
    if (!media || !canAddImages || photos.length === 0 || photos.length !== files.length) {
      const file = firstAttachableFile(list);
      if (file && !attachment) await attachFile(file);
      return;
    }
    if (!isAuthenticated) { openLoginModal(); return; }
    const take = photos.slice(0, imageRoom);
    if (photos.length > take.length) toast.error(t('features.promptMediaLimit', 'Up to {{max}} attachments.', { max: maxImages }));
    const ok = take.filter((file) => file.size <= COMMENT_ATTACH_LIMITS.image);
    if (ok.length < take.length) toast.error(t('comments.attachTooLarge', { size: Math.round(COMMENT_ATTACH_LIMITS.image / (1024 * 1024)) }));
    if (!ok.length) return;
    setUploading(true);
    try {
      const uploaded = await Promise.all(ok.map(async (file): Promise<PendingMedia> => ({
        url: await media.upload(file),
        type: 'image',
        duration: null,
        preview: URL.createObjectURL(file),
        photo: { original: file },
      })));
      const [first, ...rest] = attachment ? [null, ...uploaded] : uploaded;
      if (first) setAttachment(first);
      if (rest.length) setExtraImages((current) => [...current, ...rest as PendingMedia[]].slice(0, maxImages - 1));
    } catch {
      toast.error(t('comments.attachUploadFailed'));
    } finally {
      setUploading(false);
    }
  }, [media, canAddImages, imageRoom, maxImages, attachment, attachFile, isAuthenticated, openLoginModal, t]);

  // Tapping an attached photo opens the message photo editor; the edited copy
  // replaces the upload, and the original is kept for the next edit.
  const [editingPhoto, setEditingPhoto] = useState(false);
  const editPhotoLabel = useEditPhotoLabel();
  const applyPhotoEdit = useCallback(async (edit: CommentPhotoEdit) => {
    setEditingPhoto(false);
    setUploading(true);
    try {
      const url = await media.upload(edit.file);
      // The old preview is let go by the cleanup effect above.
      setAttachment({ url, type: 'image', preview: URL.createObjectURL(edit.file), photo: { original: edit.original, edits: edit.edits } });
    } catch {
      toast.error(t('comments.attachUploadFailed'));
    } finally {
      setUploading(false);
    }
  }, [media, t]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }, []);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setRecordSeconds(elapsed);
      if (elapsed >= recordLimit) stopRecording();
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording, stopRecording, recordLimit]);

  const startRecording = useCallback(async () => {
    if (!media) return;
    if (!isAuthenticated) { openLoginModal(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = createVoiceRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        const blob = voiceRecordingBlob(chunksRef.current, recorder.mimeType);
        if (blob.size === 0) return;
        if (dictate) {
          setTranscribing(true);
          void writeUpTake(voiceRecordingFile(blob), t('editor.captions.noSpeech'))
            .then((spoken) => setText((current) => {
              const joined = current.trim() ? `${current.replace(/\s+$/, '')} ${spoken}` : spoken;
              return joined.slice(0, maxLength);
            }))
            .catch((error) => toast.error(error instanceof Error && error.message ? error.message : t('copy.ccb684944295')))
            .finally(() => setTranscribing(false));
          return;
        }
        const seconds = Math.max(1, recordSecondsRef.current);
        void attachFile(voiceRecordingFile(blob), true).then(() => {
          setAttachment((current) => (current && current.type === 'voice' ? { ...current, duration: seconds } : current));
        });
      };
      recorderRef.current = recorder;
      setRecordSeconds(0);
      recorder.start();
      setRecording(true);
    } catch {
      toast.error(t('stages.micUnreachable'));
    }
  }, [media, isAuthenticated, openLoginModal, attachFile, t, dictate, setText, maxLength]);
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) { openLoginModal(); return; }
    if (translator.busy || (!text.trim() && !attachment)) return;
    const parent = replyTo;
    const sent = attachment;
    const extras = extraImages;
    onSubmit({
      content: text,
      parent,
      media: sent ? { url: sent.url, type: sent.type, duration: sent.duration ?? null } : null,
    })
      .then(async (saved) => {
        // Extra photos follow as replies under the comment just sent (or in
        // the same thread when it was itself a reply), in the order picked.
        const savedRow = saved && typeof saved === 'object' && 'id' in saved ? (saved as C) : null;
        const extraParent = parent ?? savedRow;
        const root = extraParent ? extraParent.parent_id ?? extraParent.id : null;
        if (root) setExpanded((prev) => new Set(prev).add(root));
        if (savedRow) setJustSent(savedRow.id);
        if (setText.complete(text, '')) setReplyTo.complete(parent, null);
        setAttachment(null);
        setExtraImages([]);
        for (const extra of extras) {
          await onSubmit({ content: '', parent: extraParent, media: { url: extra.url, type: extra.type, duration: null } }).catch(() => {});
        }
      })
      .catch(() => {
        // The hook toasts; the draft stays so nothing typed is lost.
      });
  };

  const totalComments = countThreadComments(folded.threads);
  const canSend = (!!text.trim() || !!attachment) && !submitting && !uploading && !recording && !transcribing && !translator.busy;

  const rowFor = (comment: C, extra: { isReply?: boolean; threadLineAbove?: boolean; threadLineBelow?: boolean }) => {
    const row = shaped.get(comment.id);
    if (!row) return null;
    return (
      <PostCommentRow
        key={comment.id}
        comment={row}
        tokenId={draftScope}
        isOwnComment={comment.wallet_address.toLowerCase() === viewer}
        highlighted={comment.id === focusCommentId}
        onLike={busy ? NOOP : handleLike}
        onShowLikers={handleShowLikers}
        onReact={busy ? NOOP : handleReact}
        onReply={handleReply}
        onShare={NOOP}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onUserPress={handleUserPress}
        onTip={tips && onTip && !isAssistantAddress(comment.wallet_address) ? handleTip : undefined}
        tipTotal={tips?.[comment.id]?.total}
        viewerTipped={tips?.[comment.id]?.mine}
        permalink={permalink}
        {...extra}
      />
    );
  };

  return (
    <CommentCreatorContext.Provider value={creatorValue(entityAuthor)}>
    <div
      className={cn('border-t border-white/5 pt-2 mt-1', dragOver && 'ring-1 ring-white/30 rounded-xl')}
      data-drop-attach={media ? '' : undefined}
      onDragOver={media ? (e) => { if (dragHasFiles(e)) { e.preventDefault(); setDragOver(true); } } : undefined}
      onDragLeave={media ? () => setDragOver(false) : undefined}
      onDrop={media ? (e) => {
        if (!dragHasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setDragOver(false);
        if (firstAttachableFile(e.dataTransfer.files)) void attachFiles(e.dataTransfer.files);
      } : undefined}
    >
      {isError && !threads ? (
        <LoadFailed onRetry={onRetry} busy={isFetching} />
      ) : isLoading ? (
        <PageRowsLoading rows={2} round noTail picture="h-7 w-7" className="py-2" />
      ) : totalComments > 0 ? (
        <div ref={listRef} className={cn('mb-2 overflow-y-auto scrollbar-invisible', listMaxHeightClass)}>
          {folded.threads.map((thread) => {
            const isExpanded = expanded.has(thread.comment.id);
            const shown = isExpanded ? thread.replies : thread.replies.slice(0, VISIBLE_REPLIES);
            const hidden = thread.replies.length - shown.length;
            return (
              <div key={thread.comment.id}>
                {rowFor(thread.comment, { threadLineBelow: shown.length > 0 })}
                {shown.map((reply, i) =>
                  rowFor(reply, {
                    isReply: true,
                    threadLineAbove: true,
                    // The line has to reach the "show more" row too, or it stops
                    // dead above a control that belongs to the thread.
                    threadLineBelow: i < shown.length - 1 || hidden > 0,
                  }),
                )}
                {hidden > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => new Set(prev).add(thread.comment.id))}
                    // Hangs off the end of the thread line on an elbow, its
                    // label starting on the same text column as every body.
                    className="relative flex h-8 items-center pl-11 mb-1 text-xs text-zinc-400 hover:text-white transition-colors"
                  >
                    <span aria-hidden className="absolute left-4 -ml-px top-0 bottom-1/2 w-px bg-white/20" />
                    <span aria-hidden className="absolute left-4 top-1/2 -mt-px w-5 h-px bg-white/20" />
                    {labels.showMoreReplies(hidden)}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-zinc-500 text-xs text-center py-2 mb-2">{labels.empty}</p>
      )}

      <AnimatePresence>
        {replyTo && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center justify-between text-xs text-zinc-400 pb-1.5 overflow-hidden"
          >
            <span className="truncate">
              {labels.replyingTo(personHandle(replyTo, personName(replyTo)))}
            </span>
            <button
              type="button"
              onClick={() => {
                // The "@name " the reply put in goes too, while it is still untouched.
                if (replyTo.username) setText((current) => dropReplyMention(current, replyTo.username));
                setReplyTo.complete(replyTo, null);
              }}
              className="text-zinc-500 hover:text-white transition-colors"
              aria-label={t('common.cancel')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {editingPhoto && attachment?.photo && (
        <CommentPhotoEditor source={attachment.photo} onClose={() => setEditingPhoto(false)} onDone={(edit) => { void applyPhotoEdit(edit); }} />
      )}
      {photoStrip ? (
        // Several photos: one row of even square tiles, each with the same
        // corner X, then a + tile with the count while there is room.
        <div
          data-comment-attachment
          data-comment-photo-strip
          className="mb-2 flex max-w-full items-center gap-2 overflow-x-auto scrollbar-invisible"
        >
          {attachment && (
            <span className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16" data-comment-photo-tile>
              {attachment.photo ? (
                <button
                  type="button"
                  onClick={() => setEditingPhoto(true)}
                  aria-label={editPhotoLabel}
                  title={editPhotoLabel}
                  data-comment-photo-edit
                  className="relative block h-full w-full overflow-hidden rounded-lg"
                >
                  <img src={attachment.preview} alt="" className="h-full w-full object-cover" />
                  <EditPhotoBadge />
                </button>
              ) : (
                <img src={attachment.preview} alt="" className="h-full w-full rounded-lg object-cover" />
              )}
              <button
                type="button"
                onClick={() => {
                  // The next queued photo moves up into the main slot.
                  setAttachment(extraImages[0] ?? null);
                  setExtraImages((current) => current.slice(1));
                }}
                disabled={uploading}
                data-keep-dark
                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white disabled:opacity-45"
                aria-label={t('common.remove')}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {extraImages.map((extra) => (
            <span key={extra.url} className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16" data-comment-photo-tile data-comment-extra-photo>
              <img src={extra.preview} alt="" className="h-full w-full rounded-lg object-cover" />
              <button
                type="button"
                onClick={() => setExtraImages((current) => current.filter((item) => item.url !== extra.url))}
                disabled={uploading}
                data-keep-dark
                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white disabled:opacity-45"
                aria-label={t('common.remove')}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {uploading ? (
            <span
              role="status"
              aria-label={t('toasts.uploading')}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] sm:h-16 sm:w-16 bg-white/[0.05] text-zinc-400"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
            </span>
          ) : canAddImages && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-comment-photo-add
              className="flex h-14 w-14 shrink-0 flex-col items-center sm:h-16 sm:w-16 justify-center gap-0.5 rounded-lg border border-dashed border-white/20 text-zinc-400 [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:border-white/40 transition-colors"
              aria-label={t('comments.attachMedia')}
            >
              <Plus className="w-4 h-4" />
              {/* exact-number: "3/6" photos picked of the cap */}
              <span className="text-[11px] font-semibold tabular-nums leading-none">{`${photoCount}/${maxImages}`}</span>
            </button>
          )}
        </div>
      ) : (attachment || uploading || recording || transcribing) && (
        <div className="relative mb-2 inline-flex max-w-full items-center gap-2 overflow-x-auto rounded-xl border border-white/10 bg-white/5 p-1.5" data-comment-attachment>
          {uploading ? (
            <span className="flex items-center gap-2 px-2 py-1 text-xs text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />{t('toasts.uploading')}
            </span>
          ) : transcribing ? (
            <span className="flex items-center gap-2 px-2 py-1 text-xs text-zinc-400" role="status">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />{t('features.voiceWorking')}
            </span>
          ) : recording ? (
            <span className="flex items-center gap-2 px-2 py-1 text-xs text-white" role="status">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" aria-hidden />
              {`${formatClock(recordSeconds)} / ${formatClock(recordLimit)}`}
            </span>
          ) : attachment?.photo ? (
            <button
              type="button"
              onClick={() => setEditingPhoto(true)}
              aria-label={editPhotoLabel}
              title={editPhotoLabel}
              data-comment-photo-edit
              className="relative block shrink-0 overflow-hidden rounded-lg"
            >
              <img src={attachment.preview} alt="" className="h-16 max-w-[160px] object-cover" />
              <EditPhotoBadge />
            </button>
          ) : attachment && (attachment.type === 'image' || attachment.type === 'gif') ? (
            <img src={attachment.type === 'gif' ? attachment.url : attachment.preview} alt="" className="h-16 max-w-[160px] rounded-lg object-cover" />
          ) : attachment && attachment.type === 'video' ? (
            <video src={attachment.preview} muted playsInline className="h-16 max-w-[160px] rounded-lg bg-black object-cover" />
          ) : attachment ? (
            <div className="w-56 max-w-full"><VoiceStripPlayer src={attachment.preview} duration={attachment.duration ?? 0} /></div>
          ) : null}
          {attachment && !uploading && (
            <button
              type="button"
              onClick={() => {
                // The next queued photo moves up into the main slot.
                setAttachment(extraImages[0] ?? null);
                setExtraImages((current) => current.slice(1));
              }}
              data-keep-dark
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/60 text-white"
              aria-label={t('common.remove')}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {!isAuthenticated && labels.signInToComment ? (
        <button
          type="button"
          onClick={() => openLoginModal()}
          className="w-full h-10 rounded-xl bg-white/[0.08] border border-white/[0.12] text-zinc-400 hover:text-white text-xs transition-colors"
        >
          {labels.signInToComment}
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="relative">
          {/* One bar: text on the left, attach / emoji / voice / Post inside it on
              the right, every control the same 32px. Past one line the text takes
              the full width and the controls sit on their own row below it. */}
          <div
            data-comment-bar
            data-stacked={stacked || undefined}
            className={cn(
              'flex min-h-10 w-full min-w-0 items-end gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.08] py-[3px] pl-3 pr-[3px] backdrop-blur-xl',
              stacked && 'flex-wrap gap-y-1',
            )}
          >
            <Textarea
              ref={inputRef}
              value={text}
              onChange={(e) => {
                const val = e.target.value;
                setText(val);
                mention.handleInput(val, e.target.selectionStart ?? val.length);
              }}
              onPaste={media ? (e) => {
                const files = e.clipboardData?.files;
                const file = firstAttachableFile(files);
                const gif = file || attachment ? null : pastedGif(e.clipboardData);
                if (gif) { e.preventDefault(); attachGif(gif); }
                if (!file) return;
                if (canAddImages || !attachment) { e.preventDefault(); void attachFiles(files); }
              } : undefined}
              onKeyDown={(e) => {
                if (mention.isOpen) {
                  const handled = mention.handleKeyDown(e);
                  if (handled) {
                    if (e.key === 'Enter' || e.key === 'Tab') {
                      e.preventDefault();
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const liveResults = (window as any).__mentionResults || [];
                      if (liveResults[mention.selectedIndex]) {
                        mention.handleSelect(liveResults[mention.selectedIndex]);
                      }
                    }
                    return;
                  }
                }
                // Enter sends with a keyboard; on a phone it is the new line key.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
                  e.preventDefault();
                  if (canSend) e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={replyTo ? labels.writeReply : labels.addComment}
              maxLength={maxLength}
              rows={1}
              className={cn(
                'h-8 min-h-8 max-h-[140px] min-w-0 resize-none rounded-none border-0 bg-transparent px-0 py-1.5 text-sm leading-5 text-white shadow-none placeholder:text-zinc-500 focus-visible:ring-0 focus-visible:ring-offset-0',
                stacked ? 'basis-full pr-2.5' : 'flex-1',
              )}
            />
            <div className={cn('flex shrink-0 items-center gap-1.5', stacked && 'ml-auto')}>
            {media && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={COMMENT_ATTACH_ACCEPT}
                  multiple={maxImages > 1}
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    if (files.length) void attachFiles(files);
                  }}
                />
                <button
                  type="button"
                  onClick={() => { if (!isAuthenticated) { openLoginModal(); return; } fileInputRef.current?.click(); }}
                  disabled={uploading || recording || (!!attachment && !canAddImages)}
                  className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 transition-colors"
                  aria-label={t('comments.attachMedia')}
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <EmojiGifPicker
                  onEmojiSelect={(emoji) => setText((current) => (current + emoji).slice(0, maxLength))}
                  onGifSelect={(gifUrl) => {
                    if (!isAuthenticated) { openLoginModal(); return; }
                    attachGif(gifUrl);
                  }}
                  triggerClassName="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-transparent text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                  iconClassName="w-4 h-4"
                />
                <button
                  type="button"
                  onClick={() => { if (recording) stopRecording(); else void startRecording(); }}
                  disabled={uploading || transcribing || (!recording && !dictate && !!attachment)}
                  className={cn(
                    'w-8 h-8 shrink-0 flex items-center justify-center rounded-lg disabled:opacity-30 transition-colors',
                    recording ? 'bg-red-500/80 text-white' : 'text-zinc-400 hover:text-red-400 hover:bg-white/[0.06]',
                  )}
                  aria-label={recording ? t('comments.stopRecording') : dictate ? t('copy.a7c1e0f4b2d9') : t('comments.recordVoiceNote')}
                  title={recording ? t('comments.stopRecording') : dictate ? t('copy.a7c1e0f4b2d9') : undefined}
                >
                  {recording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
                </button>
              </>
            )}
            <button
              type="submit"
              disabled={!canSend}
              aria-label={t('comments.post')}
              data-comment-send
              className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg bg-transparent text-white hover:bg-white/[0.06] [html[data-theme=light]_&]:text-[var(--ink)] [html[data-system-tone=light]_&]:text-[var(--ink)] disabled:text-zinc-500 transition-colors"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <SendIcon className="w-[18px] h-[18px]" />}
            </button>
            </div>
          </div>
          {translateDraft && isAuthenticated && !!text.trim() && (
            <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400" data-reply-translate>
              <button
                type="button"
                disabled={submitting || translator.busy}
                onClick={() => { void translator.translate(targetLang); }}
                className="inline-flex min-h-8 items-center gap-1.5 hover:text-white disabled:opacity-50"
              >
                {translator.busy ? <Loader2 className="size-4 animate-spin" /> : <Languages className="size-4" />}
                {t('comments.translate')}
              </button>
              <select
                aria-label={t('copy.a4fe65264ef7', 'Language')}
                className="max-w-36"
                value={targetLang}
                disabled={submitting || translator.busy}
                onChange={event => {
                  const code = event.target.value;
                  setChosenTarget(code);
                  try { localStorage.setItem(REQUESTS_TRANSLATE_TO_KEY, code); } catch { /* The selection still works for this draft. */ }
                }}
              >
                {SUPPORTED_LANGUAGES.map(language => <option key={language.code} value={language.code}>{language.nativeName}</option>)}
              </select>
              {undoTranslate && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => { setText(undoTranslate.original); setBeforeTranslate(null); }}
                  className="inline-flex min-h-8 items-center gap-1 hover:text-white disabled:opacity-50"
                  data-reply-translate-undo
                >
                  <Undo2 className="size-4" />
                  {t('common.undo', 'Undo')}
                </button>
              )}
            </div>
          )}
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
        </form>
      )}

      {loadLikers && (
        <CommentLikersDrawer
          open={!!likersFor}
          onOpenChange={(open) => { if (!open) setLikersFor(null); }}
          commentId={likersFor}
          loadPage={loadLikers}
          cacheScope={draftScope}
        />
      )}

      {askDelete && (
        <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
          <AlertDialogContent className="bg-black/80 backdrop-blur-[24px] border-white/10">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-white">{labels.deleteTitle}</AlertDialogTitle>
              <AlertDialogDescription className="text-zinc-400">{labels.deleteDescription}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-white/5 border-white/10 text-white hover:bg-white/10 hover:text-white">
                {t('common.cancel')}
              </AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-500/80 text-white hover:bg-red-500"
                onClick={() => {
                  if (pendingDelete) deleteWithPhotos(pendingDelete);
                  setPendingDelete(null);
                }}
              >
                {t('common.delete')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
    </CommentCreatorContext.Provider>
  );
}

/** One stable context value per author, so rows are not re-rendered for it. */
const creatorValues = new Map<string, { address: string }>();
function creatorValue(address: string) {
  let value = creatorValues.get(address);
  if (!value) { value = { address }; creatorValues.set(address, value); }
  return value;
}
