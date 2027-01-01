import { LyricsField } from '@/components/app/audio/LyricsField';
import { openOutside } from '@/lib/outside-links';
import { useTranslation as _useCopy } from 'react-i18next';
import { ExtraVideosStrip } from './ExtraVideosStrip';
import type { ExtraVideo } from '../lib/video-set';
import { emojiTarget, titleCaret } from '@/features/post/lib/emoji-target';
import type { StudioEdits } from '../lib/studioPaint';
import { translateCopy as _translateCopy } from '@/i18n/copy';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DrawerClose } from '@/components/ui/drawer';
import { BASE_POST_TEXT_CHARS } from '@/lib/post-text-limit';
import { createLinkScanRegex, splitLeadingUrlBoundary } from '@/components/app/TranslatableText';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { MediaWork, PostMediaPreview, ScheduleSheet } from './on-use';
import { LinkPreviews } from './LinkPreviews';
import { PollEditor } from './PollEditor';
import { QuizEditor } from './QuizEditor';
import type { QuizDraft } from '@/lib/api/dehub';
import type { MediaFile, AudioFile, LiveDevices, LiveMode, PollData } from '../types';
import type { FilterSettings, CropSettings } from '../types/filters';
import type { DraftVideoSnapshot } from '../lib/draft-video';
import { useEffect, useCallback, useRef, useState } from 'react';
import { PostCharCounter } from './PostCharCounter';
import { Save, Clock, Square, Hash, AlertTriangle, AlignLeft, Layers, ScreenShare } from "lucide-react";
import { canShareScreen } from '@/lib/livepeer/display-capture';
import { withDevice } from '../lib/live-devices';
import { CONTENT_WARNING_MAX } from '@/components/app/cards/ContentWarningGate';
import Upload from "@/components/ui/cut-icons/upload";
import Calendar from "@/components/ui/cut-icons/events";

import Mic from "@/components/ui/cut-icons/mic";
import Video from "@/components/ui/cut-icons/video";
import { Switch } from '@/components/ui/switch';
import { CameraSideSwitch } from './CameraSideSwitch';
import { useIsMobile } from '@/hooks/use-mobile';
import Plus from "@/components/ui/cut-icons/add";
import X from "@/components/ui/cut-icons/close";

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { usePostSpacing } from './PostSpacingSection';
import { gapLabel } from '../lib/post-spacing';
import { DraftsSheet, type Draft } from './DraftsSheet';
import { clockTime, dayAt } from '@/lib/day-time';
import { UserMentionDropdown, type MentionUser } from '@/components/app/mentions';
import { useMention } from '@/hooks/use-mention';
import { AssetPickerDropdown } from '@/components/app/assets/AssetPickerDropdown';
import { useAssetPicker } from '@/hooks/use-asset-picker';
import { useAssetSearch } from '@/hooks/use-asset-ref';
import { useAuth } from '@/contexts/AuthContext';
import { buildAvatarUrl } from '@/lib/media-url';
import { getEditorCaret, setEditorCaret, serializeEditor, editorTextNodes, replaceEditorSuggestion, restoreFormattedEditor, serializeFormattedEditor } from '@/lib/editor-text';
import { PostTextContextMenu, postStyleShortcut } from './PostTextContextMenu';
import { cleanAcronymMeaning, cleanPostLinkLabel, createPostAcronymRegex, createPostLinkRegex, encodePostAcronym, encodePostLink, stripPostTextStyles, type PostTextStyle } from '@/lib/post-text-format';
import { toast } from 'sonner';
import { PostSelectionToolbar } from './PostSelectionToolbar';
import { paintCashtags, clearCashtags } from '@/lib/cashtag-highlight';
import { PageSlot, useComposerPage } from '../page/slots';
import { WORDS_LABEL } from '../page/types';
import { PlanButtons, TimingCards } from '../page/PageParts';

interface PostContentAreaProps {
  modeTabs?: React.ReactNode;
  quotedContent?: React.ReactNode;
  text: string;
  /** Longest text this author may post — scales with their badge tier. */
  maxChars?: number;
  draftsOpen: boolean;
  onDraftsOpenChange: (open: boolean) => void;
  setText: (text: string) => void;
  editorRef: React.RefObject<HTMLDivElement>;
  media: MediaFile[];
  onRemoveMedia: (index: number) => void;
  onMoveMedia: (from: number, to: number) => void;
  onAddAudio: (index: number, audio: AudioFile) => void;
  onRemoveAudio: (index: number) => void;
  onToggleMusicVideo: (index: number) => void;
  onAddThumbnail: (index: number, thumbnailUrl: string) => void;
  onRemoveThumbnail: (index: number) => void;
  onApplyFilter: (index: number, settings: FilterSettings, presetId?: string) => void;
  onClearFilter: (index: number) => void;
  onApplyCrop: (index: number, settings: CropSettings) => void;
  onClearCrop: (index: number) => void;
  onReplaceVideo?: (file: File) => Promise<void> | void;
  onUpdateMedia?: (index: number, patch: Partial<MediaFile>) => void;
  onApplyTrim: (index: number, trimStart: number, trimEnd: number) => void;
  onReplaceImage: (index: number, file: File, studio?: { original: File; edits: StudioEdits }) => void;
  onSetMediaDescription?: (index: number, description: string) => void;
  /** The content warning being written, or null when the post has none. */
  contentWarning?: string | null;
  onContentWarningChange?: (text: string) => void;
  /** The poster closed the market card; the post goes out without one. */
  hideAssetCards?: boolean;
  onHideAssetCardsChange?: (hidden: boolean) => void;
  hiddenLinkPreviews?: string[];
  onHiddenLinkPreviewsChange?: (urls: string[]) => void;
  liveMode: LiveMode;
  liveDevices?: LiveDevices;
  onLiveDevicesChange?: (devices: LiveDevices) => void;
  canPost: boolean;
  destinations: string[];
  hasVideo: boolean;
  hasImage: boolean;
  hasAudio: boolean;
  onFileDrop: (files: FileList) => void;
  // Schedule/Drafts props
  scheduledDate: Date | null;
  onSchedule: (date: Date | null) => void;
  /** Photos that could each become their own post ("One post each"). */
  dripCount?: number;
  dripGap?: number | null;
  onDripChange?: (gap: number | null) => void;
  drafts: Draft[];
  onSaveDraft: () => void;
  onLoadDraft: (draft: Draft) => void;
  onDeleteDraft: (id: string) => void;
  canSaveDraft: boolean;
  /** Replaces the media preview (the Comic tab's page list). */
  mediaSlot?: React.ReactNode;
  dictation?: React.ReactNode;
  // Recording props
  isRecording?: boolean;
  recordingTime?: number;
  onStopRecording?: () => void;
  // Title props
  showTitle: boolean;
  titleText: string;
  setTitleText: (text: string) => void;
  // Category
  onOpenCategories?: () => void;
  // Poll
  poll: PollData | null;
  onPollChange: (poll: PollData | null) => void;
  /** Create Post > Quiz. */
  quiz?: QuizDraft | null;
  onQuizChange?: (quiz: QuizDraft | null) => void;
  /** Music only: the song's own words. */
  lyrics?: string;
  onLyricsChange?: (lyrics: string) => void;
  onMediaFullscreenChange?: (open: boolean) => void;
  onMediaEditorChange?: (open: boolean) => void;
  /** The attached video's early upload. */
  draftVideo?: DraftVideoSnapshot | null;
  /** Videos two to four of a video carousel, and their controls. */
  extraVideos?: ExtraVideo[];
  onAddExtraVideo?: (file: File) => void;
  onRemoveExtraVideo?: (index: number) => void;
  onMoveExtraVideo?: (index: number, step: -1 | 1) => void;
}

// Links the editor turns into chips: the same matcher the feed renders with
// (so a bare `riftn.com` chips too), plus the `<url>` text form.
type LinkMatch = { index: number; length: number; url: string; mode: 'icon' | 'text' | 'label' | 'acronym'; label?: string; meaning?: string };
function findLinks(text: string): LinkMatch[] {
  const out: LinkMatch[] = [];
  // Linked words (`[label](https://…)`) first; the address inside one is not
  // a bare link of its own.
  const labelled: LinkMatch[] = [];
  for (const m of text.matchAll(createPostLinkRegex())) {
    labelled.push({ index: m.index ?? 0, length: m[0].length, url: m[2], mode: 'label', label: m[1] });
  }
  // Your own acronyms (`[GM]{Good morning}`) show as the term, underlined dotted.
  for (const m of text.matchAll(createPostAcronymRegex())) {
    labelled.push({ index: m.index ?? 0, length: m[0].length, url: '', mode: 'acronym', label: m[1], meaning: m[2] });
  }
  const insideLabelled = (at: number) => labelled.some((l) => at >= l.index && at < l.index + l.length);
  const re = createLinkScanRegex();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const { leadingBoundary, url } = splitLeadingUrlBoundary(m[0]);
    const start = m.index + leadingBoundary.length;
    if (insideLabelled(start)) continue;
    const wrapped = leadingBoundary.endsWith('<') && text[re.lastIndex] === '>';
    if (wrapped) {
      out.push({ index: start - 1, length: url.length + 2, url, mode: 'text' });
      re.lastIndex += 1;
    } else {
      out.push({ index: start, length: url.length, url, mode: 'icon' });
    }
  }
  return [...out, ...labelled].sort((a, b) => a.index - b.index);
}
const hasLinks = (text: string) => findLinks(text).length > 0;

// The house link icon (cut-icons/link), drawn into the chip as static markup.
const LINK_GLYPH_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1.05em" height="1.05em" viewBox="0 0 32 32" fill="none" aria-hidden="true" class="inline-block text-white" style="vertical-align:-0.18em"><path d="M12 10L16 6Q22 0 27 5Q32 10 26 16L22 20 M10 12L6 16Q0 22 5 27Q10 32 16 26L20 22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M12.8328 20.8642L21.8485 11.8485L21.1358 11.1358Q20.1515 10.1515 19.1672 11.1358L10.1515 20.1515L10.8642 20.8642Q11.8485 21.8485 12.8328 20.8642Z" fill="currentColor" fill-rule="evenodd"/></svg>';

// Create a link chip element. 'icon' shows the link icon; 'text' shows the
// full address and is saved as `<url>` (see
// lib/link-display); 'label' shows linked words, saved as `[words](url)`.
// Backspace on an icon chip turns it into a text chip; again removes it.
// Backspace on linked words turns them back into plain words.
function createLinkChip(url: string, mode: 'icon' | 'text' | 'label' | 'acronym' = 'icon', label = '', meaning = ''): HTMLSpanElement {
  const chip = document.createElement('span');
  chip.setAttribute('data-link-chip', 'true');
  chip.setAttribute('data-url', url);
  chip.setAttribute('data-link-mode', mode);
  if (mode === 'label' || mode === 'acronym') chip.setAttribute('data-label', label);
  chip.contentEditable = 'false';
  if (mode === 'acronym') {
    // An acronym is not a link: the term, underlined dotted, its meaning on hover.
    chip.setAttribute('data-meaning', meaning);
    chip.className = 'inline text-white underline decoration-dotted underline-offset-[3px] cursor-help';
    chip.textContent = label;
    chip.title = meaning;
    return chip;
  }
  chip.className = mode === 'icon'
    ? 'inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 bg-white/10 text-white rounded-lg text-sm cursor-pointer hover:bg-white/20 transition-colors'
    : mode === 'label'
      ? 'inline text-white underline underline-offset-2 cursor-pointer'
      : 'inline mx-0.5 text-white underline underline-offset-2 decoration-white/40 cursor-pointer';
  if (mode === 'icon') chip.innerHTML = LINK_GLYPH_SVG;
  else chip.textContent = mode === 'label' ? label : url;
  chip.title = mode === 'icon' ? _translateCopy("copy.42484309dc66", { defaultValue: "{{value1}}: Backspace to show the link", value1: url }) : url;
  chip.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    openOutside(href);
  };
  return chip;
}

export function PostContentArea({
  modeTabs,
  quotedContent,
  maxChars = BASE_POST_TEXT_CHARS,
  draftsOpen,
  onDraftsOpenChange,
  text,
  setText,
  editorRef,
  media,
  onRemoveMedia,
  onMoveMedia,
  onAddAudio,
  onRemoveAudio,
  onToggleMusicVideo,
  onAddThumbnail,
  onRemoveThumbnail,
  onApplyFilter,
  onClearFilter,
  onApplyCrop,
  onClearCrop,
  onApplyTrim,
  onReplaceVideo,
  onUpdateMedia,
  onReplaceImage,
  onSetMediaDescription,
  contentWarning,
  onContentWarningChange,
  hideAssetCards,
  onHideAssetCardsChange,
  hiddenLinkPreviews,
  onHiddenLinkPreviewsChange,
  liveMode,
  liveDevices,
  onLiveDevicesChange,
  canPost,
  destinations,
  hasVideo,
  hasImage,
  hasAudio,
  onFileDrop,
  scheduledDate,
  dripCount = 0,
  dripGap = null,
  onDripChange,
  onSchedule,
  drafts,
  onSaveDraft,
  onLoadDraft,
  onDeleteDraft,
  canSaveDraft,
  mediaSlot,
  dictation,
  isRecording,
  recordingTime,
  onStopRecording,
  showTitle,
  titleText,
  setTitleText,
  onOpenCategories,
  poll,
  onPollChange,
  quiz,
  onQuizChange,
  lyrics,
  onLyricsChange,
  onMediaFullscreenChange,
  onMediaEditorChange,
  draftVideo,
  extraVideos,
  onAddExtraVideo,
  onRemoveExtraVideo,
  onMoveExtraVideo,
}: PostContentAreaProps) {
  const isMobile = useIsMobile();
  // A fresh composer starts with emoji going into the post text.
  useEffect(() => { emojiTarget.current = 'body'; }, []);
  const { t: _copy } = _useCopy();
  const t = _copy;
  const page = useComposerPage();
  // The saved "Space my posts" gap: shown as a chip so a spaced post is never a surprise.
  const spacing = usePostSpacing(!liveMode);
  const isLive = liveMode !== null;
  const isProcessingLinks = useRef(false);
  const linkDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);
  const [showSchedule, setShowSchedule] = useState(false);
  
  // Get user info for avatar - exactly like DesktopSidebar
  const { user } = useAuth();
  const displayName = user?.displayName || user?.username || 'Anonymous';
  const userAvatarUrl = user?.avatarImageUrl && user?.address
    ? buildAvatarUrl(user.address, user.avatarImageUrl)
    : null;
  
  // The post text this editor last reported. A `text` that differs came from
  // outside (draft loaded, form reset, mention inserted, AI rewrite) and is
  // written into the editor; one that matches is our own typing echoing back,
  // and rewriting the DOM for it is what used to move the caret.
  const lastEmittedText = useRef<string | null>(null);
  const replaceSuggestion = (next: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    replaceEditorSuggestion(editor, next);
    handleInput();
    processLinks(true);
  };

  // Mention hook - handles @mention detection and dropdown
  const mention = useMention({
    inputRef: editorRef,
    onMentionInsert: (_user, newText) => replaceSuggestion(newText),
  });

  // Ticker picker — same contract as the mention hook. The query lives here
  // rather than in the dropdown because the arrow keys need the results too.
  const assetPicker = useAssetPicker({
    inputRef: editorRef,
    onInsert: (_asset, newText) => replaceSuggestion(newText),
  });
  const { data: assetResults = [], isFetching: assetsLoading } = useAssetSearch(
    assetPicker.query,
    assetPicker.isOpen,
  );

  // Every character counts, links included: the API enforces the tier limit on
  // the raw text, so a looser count here let posts through that it then refused.
  const charCount = text.length;

  // Tickers are painted, not wrapped (see lib/cashtag-highlight), skipping any
  // `$` inside an address that has not become a chip yet.
  const repaintCashtags = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const links = findLinks(serializeEditor(editor));
    paintCashtags(editor, (start, end) => links.some((l) => start < l.index + l.length && end > l.index));
  }, [editorRef]);

  useEffect(() => {
    const editor = editorRef.current;
    return () => { if (editor) clearCashtags(editor); };
  }, [editorRef]);

  // Turn typed links into chips. Positions are counted in post text, where a
  // chip counts as its full address, so the caret stays exactly where it was.
  // A link the caret is still touching is left alone until the writer moves on
  // (space, new line, tapping elsewhere) — chipping half an address mid-word is
  // what split links and threw the caret around. `force` chips everything:
  // pastes, blur, and text loaded from outside.
  const processLinks = useCallback((force = false) => {
    const editor = editorRef.current;
    if (!editor || isProcessingLinks.current) return;

    const caret = getEditorCaret(editor);
    const nodesToProcess: { node: Text; matches: LinkMatch[] }[] = [];
    for (const { node, start } of editorTextNodes(editor)) {
      const matches = findLinks(node.textContent || '').filter((m) => {
        // Community links get a card under the post instead of a chip.
        if (/\/app\/communities\/[a-zA-Z0-9_-]+/.test(m.url)) return false;
        if (force || caret === null) return true;
        const from = start + m.index;
        return caret < from || caret > from + m.length;
      });
      if (matches.length > 0) nodesToProcess.push({ node, matches });
    }
    if (nodesToProcess.length === 0) return;

    isProcessingLinks.current = true;
    for (const { node, matches } of nodesToProcess) {
      const nodeText = node.textContent || '';
      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      for (const match of matches) {
        if (match.index > lastIndex) {
          fragment.appendChild(document.createTextNode(nodeText.substring(lastIndex, match.index)));
        }
        fragment.appendChild(createLinkChip(match.url, match.mode, match.label, match.meaning));
        lastIndex = match.index + match.length;
      }
      if (lastIndex < nodeText.length) {
        fragment.appendChild(document.createTextNode(nodeText.substring(lastIndex)));
      }
      node.parentNode?.replaceChild(fragment, node);
    }
    // A chip serializes to exactly the text it replaced, so the same offset is
    // the same spot. Put back synchronously: a frame with the caret lost is a
    // frame where the browser scrolls the editor to its start.
    if (caret !== null) setEditorCaret(editor, caret);
    isProcessingLinks.current = false;
    repaintCashtags();
  }, [editorRef, repaintCashtags]);

  // Handle input changes - preserve line breaks from contentEditable
  const handleInput = useCallback((e?: React.FormEvent<HTMLDivElement>) => {
    const editor = e?.currentTarget || editorRef.current;
    if (!editor) return;

    // Browsers leave a single filler break when the last character is
    // deleted. It hides the hint and would be saved as a one-line draft.
    if (editor.childNodes.length === 1 && editor.firstChild?.nodeName === 'BR') {
      editor.replaceChildren();
    }
    let plainText = serializeEditor(editor);
    let next = serializeFormattedEditor(editor);

    // Enforce the tier's character limit on the post text, as the API counts it.
    if (next.length > maxChars) {
      const caret = getEditorCaret(editor);
      next = next === plainText ? plainText.slice(0, maxChars) : lastEmittedText.current ?? '';
      restoreFormattedEditor(editor, next);
      plainText = serializeEditor(editor);
      processLinks(true);
      setEditorCaret(editor, Math.min(caret ?? plainText.length, plainText.length));
    }

    lastEmittedText.current = next;
    setText(next);
    repaintCashtags();

    // Trigger mention detection
    mention.handleInput(plainText);
    assetPicker.handleInput(plainText);

    // Chip finished links once typing pauses. Links still under the caret are
    // skipped, so this can be short.
    if (linkDebounceRef.current) clearTimeout(linkDebounceRef.current);
    linkDebounceRef.current = setTimeout(() => processLinks(), 400);
  }, [editorRef, setText, processLinks, repaintCashtags, mention, assetPicker, maxChars]);

  const formatSelection = (style: PostTextStyle) => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection?.anchorNode || !selection.focusNode ||
        !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return;
    editor.focus();
    const command = { b: 'bold', i: 'italic', u: 'underline' }[style];
    document.execCommand(command);
    handleInput();
  };

  // Turn the selected words into linked words. `range` is the selection the
  // toolbar saved before its address box took focus.
  const linkSelection = (range: Range, url: string): boolean => wrapSelection(range, { url });
  const acronymSelection = (range: Range, meaning: string): boolean => wrapSelection(range, { meaning });
  const wrapSelection = (range: Range, what: { url: string } | { meaning: string }): boolean => {
    const editor = editorRef.current;
    if (!editor || !editor.contains(range.commonAncestorContainer) || range.collapsed) return false;
    const words = serializeEditor(range.cloneContents());
    const label = 'url' in what
      ? cleanPostLinkLabel(stripPostTextStyles(words))
      : stripPostTextStyles(words).replace(/[[\]{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const meaning = 'meaning' in what ? cleanAcronymMeaning(what.meaning) : '';
    if (!label || ('meaning' in what && !meaning)) return false;
    // Spaces at the edges of the selection stay outside the link.
    const lead = words.match(/^\s*/)?.[0] ?? '';
    const trail = words.match(/\s*$/)?.[0] ?? '';
    const current = serializeFormattedEditor(editor);
    const link = 'url' in what ? encodePostLink(label, what.url) : encodePostAcronym(label, meaning);
    if (current.length - words.length + link.length > maxChars) {
      toast.error(_copy('postComposer.linkTooLong', { defaultValue: 'That link would take the post over its limit.' }));
      return false;
    }
    editor.focus({ preventScroll: true });
    range.deleteContents();
    const chip = 'url' in what ? createLinkChip(what.url, 'label', label) : createLinkChip('', 'acronym', label, meaning);
    const frag = document.createDocumentFragment();
    if (lead) frag.appendChild(document.createTextNode(lead));
    frag.appendChild(chip);
    if (trail) frag.appendChild(document.createTextNode(trail));
    range.insertNode(frag);
    const selection = window.getSelection();
    const caret = document.createRange();
    caret.setStartAfter(trail ? chip.nextSibling ?? chip : chip);
    caret.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(caret);
    handleInput();
    return true;
  };

  const pasteText = useCallback((text: string) => {
    document.execCommand('insertText', false, text);
    if (hasLinks(text)) processLinks(true);
    handleInput();
  }, [handleInput, processLinks]);

  // Handle paste - process links immediately
  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();

    const pastedText = e.clipboardData.getData('text/plain');

    // A screenshot, or a file copied from the desktop, arrives as clipboard
    // files with no text alongside it. Route it through the same handler
    // drag-and-drop uses so it attaches instead of vanishing. Text wins when
    // both are present — copying a rich paragraph out of a document carries
    // its inline images too, and the words are what was meant.
    const files = e.clipboardData.files;
    if (!pastedText && files && files.length > 0) {
      onFileDrop(files);
      return;
    }

    if (!pastedText) return;
    
    pasteText(pastedText);
  }, [onFileDrop, pasteText]);

  // Handle drag and drop
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      onFileDrop(files);
    }
  }, [onFileDrop]);

  // Write text that came from outside into the editor (draft restore, form
  // reset after posting, share text, removing a community link).
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (text === lastEmittedText.current) return;
    // Discard filler breaks persisted by earlier versions on reopen.
    if (text === '\n') {
      lastEmittedText.current = '';
      editor.replaceChildren();
      setText('');
      return;
    }
    lastEmittedText.current = text;
    const focused = document.activeElement === editor;
    if (serializeFormattedEditor(editor) !== text) restoreFormattedEditor(editor, text);
    processLinks(true);
    if (focused) setEditorCaret(editor, serializeEditor(editor).length);
  }, [text, editorRef, processLinks, setText]);

  useEffect(() => () => {
    if (linkDebounceRef.current) clearTimeout(linkDebounceRef.current);
  }, []);

  // The share sheet can restore focus to its opener as the drawer mounts.
  // Focus after draft restoration, then repair that hand-off once if needed.
  const isQuote = !!quotedContent;
  useEffect(() => {
    const editor = editorRef.current;
    if (!isQuote || !editor) return;
    const focus = () => {
      editor.focus({ preventScroll: true });
      setEditorCaret(editor, serializeEditor(editor).length);
    };
    focus();
    const frame = requestAnimationFrame(() => {
      const sheet = editor.closest('[data-post-modal]');
      if (sheet && !sheet.contains(document.activeElement) && sheet.getAttribute('data-state') !== 'closed') focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isQuote, editorRef]);

  const pageWords = page && WORDS_LABEL[page.type];
  const placeholder = pageWords
    ? _copy(pageWords[0], { defaultValue: pageWords[1] })
    : quotedContent
    ? _copy('postStage.quoteHint', { defaultValue: 'Add your own words' })
    : (showTitle || hasVideo || hasAudio)
      ? _copy('postComposer.descriptionOptional', { defaultValue: 'Description (optional)' })
      : _copy('postComposer.whatsHappening', { defaultValue: "What's happening?" });
  const iconButton = "flex h-10 w-10 shrink-0 items-center justify-center text-white/70 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2";
  const planningButton = `${iconButton} min-h-[44px] min-w-[44px]`;
  const scheduleLabel = scheduledDate ? _copy("copy.559b3708d9b1", { defaultValue: "Edit schedule" }) : liveMode === 'townhall' ? _copy("copy.e6c671395de3", { defaultValue: "Schedule stage" }) : liveMode === 'video' ? _copy("copy.e8b72dfec3eb", { defaultValue: "Schedule livestream" }) : _copy("copy.f88c723a216b", { defaultValue: "Schedule post" });

  const timingChips = (
        <div className="flex flex-wrap justify-end gap-2 empty:hidden">
          {/* Schedule indicator. A live has its own Now / Later row below. */}
          {scheduledDate && !isLive && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/15 text-xs font-medium text-white/80"
            >
              <Clock className="w-3 h-3" />
              {dayAt(scheduledDate)}
            </motion.div>
          )}
          {/* Space my posts / One post each: where this post will land. */}
          {!liveMode && (dripGap && dripCount > 1 ? (
            <button type="button" onClick={() => setShowSchedule(true)} data-post-spacing-chip className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-medium text-white/80">
              <Layers className="h-3 w-3" />
              {_copy("postSpacing.dripChip", { defaultValue: "{{count}} posts, {{gap}} apart", count: dripCount, gap: gapLabel(dripGap, t) })}
            </button>
          ) : !scheduledDate && spacing.data?.gapMinutes ? (
            <button type="button" onClick={() => setShowSchedule(true)} data-post-spacing-chip className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-medium text-white/80">
              <AlignLeft className="h-3 w-3" />
              {spacing.data.nextAt
                ? _copy("postSpacing.chipAt", { defaultValue: "Spaced · {{time}}", time: clockTime(spacing.data.nextAt) })
                : _copy("postSpacing.chipNow", { defaultValue: "Spaced · now" })}
            </button>
          ) : null)}
        </div>
  );
  const dragOverlay = (
        <AnimatePresence>
          {isDragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-primary/10 backdrop-blur-sm border-2 border-dashed border-white rounded-xl"
            >
              <Upload className="w-10 h-10 text-white mb-2" />
              <p className="text-white font-medium">{_copy("copy.37fcbf3020fb", { defaultValue: "Drop files here" })}</p>
              <p className="text-white/60 text-sm mt-1">
                {hasVideo ? _copy("copy.3b528b3e550d", { defaultValue: "Images not allowed with video" }) : hasImage ? _copy("copy.f918146e58c9", { defaultValue: "Videos not allowed with images" }) : _copy("copy.1aad167491f4", { defaultValue: "Images, videos, or audio" })}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
  );
  const recordingOverlay = (
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 flex flex-row items-center justify-center gap-4 bg-red-500/15 backdrop-blur-sm border border-red-500/40 rounded-xl p-4"
            >
              <motion.div
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center flex-shrink-0"
              >
                <Mic className="w-5 h-5 text-white" />
              </motion.div>
              <div className="flex flex-col items-start">
                <p className="text-white font-medium text-sm">{_copy("copy.80e8dd1a5a05", { defaultValue: "Recording" })}</p>
                <p className="text-white/80 text-lg font-mono">
                  {Math.floor((recordingTime || 0) / 60).toString().padStart(2, '0')}:
                  {((recordingTime || 0) % 60).toString().padStart(2, '0')}
                </p>
              </div>
              <motion.button
                type="button"
                onClick={onStopRecording}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-br from-white/20 via-white/10 to-white/5 backdrop-blur-xl border border-white/30 text-white shadow-[0_8px_32px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(255,255,255,0.1)] hover:from-white/30 hover:via-white/15 hover:to-white/10 text-sm font-medium transition-colors ml-auto"
              >
                <Square className="w-3 h-3 fill-current" />{_copy("copy.cae7d57bc067", { defaultValue: "Stop" })}</motion.button>
            </motion.div>
          )}
        </AnimatePresence>
  );
  const warningField = contentWarning !== null && contentWarning !== undefined && onContentWarningChange && (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <input
                  type="text"
                  value={contentWarning}
                  onChange={(e) => onContentWarningChange(e.target.value)}
                  placeholder={_copy('contentWarning.placeholder')}
                  aria-label={_copy('contentWarning.label')}
                  maxLength={CONTENT_WARNING_MAX}
                  autoFocus
                  className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/50"
                />
              </div>
            );
  const titleField = (showTitle || hasVideo || hasAudio) && (
              <input
                type="text"
                value={titleText}
                onChange={(e) => setTitleText(e.target.value)}
                data-post-title
                // The emoji button takes focus when pressed: remember that the
                // reader was in the title so the emoji lands here, not in the text.
                onFocus={() => { emojiTarget.current = 'title'; }}
                onSelect={(e) => { titleCaret.current = e.currentTarget.selectionStart ?? titleText.length; }}
                placeholder={_copy("copy.7e8cd2056da7", { defaultValue: "Title" })}
                maxLength={140}
                className="w-full bg-transparent text-white text-lg sm:text-xl font-medium resize-none outline-none mb-1 placeholder:text-white/50 sm:placeholder:text-white/70 caret-white"
              />
            );
  const editorField = (
        <>
        <PostTextContextMenu fieldRef={editorRef} onFormat={formatSelection} onPasteText={pasteText}>
            <div
              ref={editorRef}
              contentEditable
              onFocus={() => { emojiTarget.current = 'body'; }}
              role="textbox"
              aria-label={placeholder}
              aria-multiline="true"
              onInput={handleInput}
              onPaste={handlePaste}
              onBlur={event => {
                if (event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-post-text-menu]')) return;
                // Process links immediately when user leaves the editor
                if (linkDebounceRef.current) clearTimeout(linkDebounceRef.current);
                processLinks(true);
              }}
              onClick={() => {
                if (editorRef.current) {
                  editorRef.current.focus();
                }
              }}
              onKeyDown={(e) => {
                const style = postStyleShortcut(e);
                if (style) {
                  e.preventDefault();
                  formatSelection(style);
                  return;
                }
                // Backspace right after a link chip: 🔗 turns into the link's
                // text; a text link is removed. One keypress each, like
                // deleting a character.
                if (e.key === 'Backspace' && !e.metaKey && !e.ctrlKey && !e.altKey) {
                  const sel = window.getSelection();
                  if (sel && sel.isCollapsed && sel.rangeCount > 0) {
                    const { startContainer, startOffset } = sel.getRangeAt(0);
                    let prev: Node | null = null;
                    if (startContainer.nodeType === Node.TEXT_NODE) {
                      if (startOffset === 0) prev = startContainer.previousSibling;
                    } else {
                      prev = startContainer.childNodes[startOffset - 1] ?? null;
                    }
                    const chip = prev instanceof HTMLElement && prev.hasAttribute('data-link-chip') ? prev : null;
                    if (chip) {
                      e.preventDefault();
                      const url = chip.getAttribute('data-url') || '';
                      if (chip.getAttribute('data-link-mode') === 'label' || chip.getAttribute('data-link-mode') === 'acronym') {
                        const words = document.createTextNode(chip.getAttribute('data-label') || '');
                        chip.replaceWith(words);
                        const range = document.createRange();
                        range.setStart(words, words.length);
                        range.collapse(true);
                        sel.removeAllRanges();
                        sel.addRange(range);
                      } else if (chip.getAttribute('data-link-mode') === 'text') {
                        chip.remove();
                      } else {
                        const textChip = createLinkChip(url, 'text');
                        chip.replaceWith(textChip);
                        const range = document.createRange();
                        range.setStartAfter(textChip);
                        range.collapse(true);
                        sel.removeAllRanges();
                        sel.addRange(range);
                      }
                      handleInput();
                      return;
                    }
                  }
                }
                // Ticker picker first: it only claims a key while its own
                // dropdown is open, and the two cannot both be open — `@` and
                // `$` are different triggers at the same caret.
                if (assetPicker.handleKeyDown(e, assetResults)) return;
                if (mention.handleKeyDown(e)) {
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    const liveResults = (window as any).__mentionResults || [];
                    if (liveResults[mention.selectedIndex]) {
                      mention.handleSelect(liveResults[mention.selectedIndex]);
                    }
                  }
                }
              }}
              data-placeholder={placeholder}
              className={cn("relative block w-full cursor-text resize-none bg-transparent text-base text-white outline-none sm:text-lg empty:before:pointer-events-none empty:before:absolute empty:before:text-white/50 sm:empty:before:text-white/70 empty:before:content-[attr(data-placeholder)]",
                isLive ? "min-h-[72px]" : "min-h-[44px]")}
              style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', caretColor: 'currentColor' }}
            />
            </PostTextContextMenu>
            <PostSelectionToolbar editorRef={editorRef} onFormat={formatSelection} onLink={linkSelection} onAcronym={acronymSelection} />
        </>
  );
  const mediaField = mediaSlot ?? <PostMediaPreview 
            media={media} 
            onRemove={onRemoveMedia}
            onMove={onMoveMedia}
            onAddAudio={onAddAudio}
            onRemoveAudio={onRemoveAudio}
            onToggleMusicVideo={onToggleMusicVideo}
            onAddThumbnail={onAddThumbnail}
            onRemoveThumbnail={onRemoveThumbnail}
            onApplyFilter={onApplyFilter}
            onClearFilter={onClearFilter}
            onApplyCrop={onApplyCrop}
            onClearCrop={onClearCrop}
            onApplyTrim={onApplyTrim}
            onReplaceVideo={onReplaceVideo}
            onUpdateMedia={onUpdateMedia}
            onReplaceImage={onReplaceImage}
            onSetDescription={onSetMediaDescription}
            onFullscreenChange={onMediaFullscreenChange}
            onEditorChange={onMediaEditorChange}
            draftVideo={draftVideo}
            renderPage={page && !isLive ? (api) => (
              <MediaWork
                api={api}
                title={titleText}
                onTitle={setTitleText}
                extras={extraVideosField}
              />
            ) : undefined}
          />;
  const extraVideosField = !mediaSlot && !isLive && !isQuote && media[0]?.type === 'video' && onAddExtraVideo && onRemoveExtraVideo && onMoveExtraVideo && (
            <ExtraVideosStrip extras={extraVideos ?? []} onAdd={onAddExtraVideo} onRemove={onRemoveExtraVideo} onMove={onMoveExtraVideo} />
          );
  const linkCards = (
          <LinkPreviews 
            text={text} 
            hideAssetCards={hideAssetCards}
            onHideAssetCardsChange={onHideAssetCardsChange}
            hiddenUrls={hiddenLinkPreviews}
            onHiddenUrlsChange={onHiddenLinkPreviewsChange}
            onRemoveCommunityLink={() => {
              // Remove community URL from text
              const cleaned = text.replace(/https?:\/\/[^\s]*\/app\/communities\/[a-zA-Z0-9_-]+/g, '').trim();
              setText(cleaned);
            }}
          />
  );
  const sheets = (
    <>
      {/* Schedule Sheet */}
      <ScheduleSheet
        isOpen={showSchedule}
        onClose={() => setShowSchedule(false)}
        scheduledDate={scheduledDate}
        onSchedule={onSchedule}
        title={liveMode === 'townhall' ? _copy("copy.e6c671395de3", { defaultValue: "Schedule stage" }) : liveMode === 'video' ? _copy("copy.e8b72dfec3eb", { defaultValue: "Schedule livestream" }) : _copy("copy.765608de66a0", { defaultValue: "Schedule post" })}
        minimumMinutes={liveMode === 'video' ? 30 : 0}
        kind={liveMode === 'townhall' ? 'stage' : liveMode === 'video' ? 'live' : 'post'}
        dripCount={dripCount}
        dripGap={dripGap}
        onDripChange={onDripChange}
      />

      {/* Drafts Sheet */}
      <DraftsSheet
        isOpen={draftsOpen}
        onClose={() => onDraftsOpenChange(false)}
        drafts={drafts}
        onSaveDraft={onSaveDraft}
        onLoadDraft={onLoadDraft}
        onDeleteDraft={onDeleteDraft}
        canSave={canSaveDraft}
      />

      {/* Ticker picker — tokens and stocks for a `$` being typed */}
      <AssetPickerDropdown
        isOpen={assetPicker.isOpen}
        position={assetPicker.position}
        results={assetResults}
        loading={assetsLoading}
        selectedIndex={assetPicker.selectedIndex}
        onSelectedIndexChange={assetPicker.setSelectedIndex}
        onSelect={assetPicker.handleSelect}
      />

      {/* User Mention Dropdown */}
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
    </>
  );

  // The create post page: the same parts, each sent to its place in the layout.
  if (page) {
    return (
      <>
        <PageSlot name="notes">
          {timingChips}
          {warningField}
        </PageSlot>
        <PageSlot name="title">{titleField}</PageSlot>
        <PageSlot name="words">
          <div data-post-editor className="relative">
            {recordingOverlay}
            {editorField}
          </div>
        </PageSlot>
        <PageSlot name="links">{linkCards}</PageSlot>
        <PageSlot name="quoted">{quotedContent}</PageSlot>
        <PageSlot name="media">{mediaField}</PageSlot>
        {isLive && (
          <PageSlot name="timing">
            <TimingCards
              stage={liveMode === 'townhall'}
              scheduledDate={scheduledDate}
              onNow={() => onSchedule(null)}
              onLater={() => setShowSchedule(true)}
            />
          </PageSlot>
        )}
        <PageSlot name="plan">
          <PlanButtons
            canSave={canSaveDraft}
            onSave={onSaveDraft}
            onSchedule={isLive ? undefined : () => setShowSchedule(true)}
            scheduledDate={scheduledDate}
          />
        </PageSlot>
        {sheets}
      </>
    );
  }

  return (
    <>
      <div className="flex shrink-0 items-center justify-between px-4 pt-4">
        <Avatar className="h-10 w-10 shrink-0">
          <AvatarImage src={userAvatarUrl || undefined} />
          <AvatarFallback>{displayName.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        {isQuote ? (
          <span className="mx-3 min-w-0 flex-1 truncate font-semibold text-white">
            {_copy('copy.6570c039b004', { defaultValue: 'Quote post' })}
          </span>
        ) : (
          // Post / Livestream / Stages / Article share the top bar with the
          // avatar and the X, so the text box starts right under it.
          <div className="mx-2 min-w-0 flex-1">{modeTabs}</div>
        )}
        <DrawerClose className={iconButton} aria-label={_copy("copy.7d9eb7acb13e", { defaultValue: "Close" })}>
          <X className="h-5 w-5" />
        </DrawerClose>
      </div>
      {isQuote && modeTabs && <div className="px-4 pt-2 pb-1">{modeTabs}</div>}
      <div 
        // A live setup sheet keeps one height (PostModal); this box takes the
        // room that is left, so switching Title or Category on adds a field
        // inside it instead of growing the sheet.
        className={cn("px-4 pt-1 pb-4 min-h-0 overflow-y-auto overscroll-contain [touch-action:pan-y] relative", isLive ? "flex-1" : "max-h-[60dvh]", isQuote && "min-h-[min(7rem,25dvh)] [@media(max-height:390px)]:min-h-14")}
        data-post-editor
        data-vaul-no-drag
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {timingChips}

        {/* Drag overlay */}
        {dragOverlay}

        {/* Recording overlay */}
        {recordingOverlay}
        {/* One full-width editor below the avatar and control row. */}
        <div className={cn("min-w-0", isQuote ? "mt-3" : "mt-2")}>
            {/* Content warning: shown instead of the post until a viewer opens it. */}
            {warningField}
            {/* Title input - shown when title toggle is on OR video/audio */}
            {titleField}
            {editorField}
        </div>

        {/* Media preview follows the same full-width column as the editor. */}
        <div>
          {mediaField}
          {extraVideosField}
        </div>

        {isLive && (
          // One switch, two equal halves, and one line under it that always
          // holds text, so picking a time never moves anything below. The
          // chosen time sits inside the "Later" half instead of in a chip,
          // an icon button and a red banner as well.
          <div className="mt-3" data-live-timing>
            <div role="radiogroup" aria-label={_copy("copy.39f3c85e7452", { defaultValue: "Broadcast timing" })} className="grid h-11 grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
              <button type="button" role="radio" aria-checked={!scheduledDate} onClick={() => onSchedule(null)}
                className={cn('flex min-w-0 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors', !scheduledDate ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white')}>
                <span aria-hidden className={cn('size-1.5 rounded-full', !scheduledDate ? 'bg-red-500' : 'bg-white/30')} />
                {liveMode === 'townhall' ? _copy("liveTiming.startNow", { defaultValue: "Start now" }) : _copy("copy.d1ebd650ec05", { defaultValue: "Go live now" })}
              </button>
              <button type="button" role="radio" aria-checked={!!scheduledDate} onClick={() => setShowSchedule(true)}
                className={cn('flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors', scheduledDate ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white')}>
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{scheduledDate ? dayAt(scheduledDate) : _copy("liveTiming.later", { defaultValue: "Schedule for later" })}</span>
              </button>
            </div>
            <p className="mt-2 h-4 truncate text-[11px] leading-4 text-white/50">
              {scheduledDate
                ? _copy("liveTiming.laterHint", { defaultValue: "Followers can set a reminder. You start it yourself when it's time." })
                : liveMode === 'townhall'
                  ? ''
                  : liveDevices?.screen
                    ? _copy("goLive.screenPickHint", { defaultValue: "You'll pick the screen, window or tab next. Then it goes live with your selected audio." })
                  : liveDevices && !liveDevices.camera
                    ? liveDevices.mic
                      ? _copy("goLive.nowHintMic", { defaultValue: "Only your mic comes on when you tap Go Live." })
                      : _copy("goLive.selectDevice", { defaultValue: "Choose a camera or microphone to go live." })
                    : _copy("liveTiming.nowHint", { defaultValue: "Your camera comes on as soon as you tap Go Live." })}
            </p>
            {liveMode === 'video' && liveDevices && onLiveDevicesChange && (
              // Dimmed, not removed, once a time is picked: the row keeps its
              // seat so nothing below jumps. A scheduled live asks when it starts.
              <div className={cn('mt-2 flex gap-2 transition-opacity', scheduledDate && 'opacity-45')} data-live-devices>
                {([
                  { key: 'camera', Glyph: Video, label: _copy("goLive.sourceCamera", { defaultValue: "Camera" }) },
                  { key: 'mic', Glyph: Mic, label: _copy("goLive.microphone", { defaultValue: "Microphone" }) },
                  ...(canShareScreen ? [{ key: 'screen', Glyph: ScreenShare, label: _copy("goLive.sourceScreen", { defaultValue: "Screen" }) } as const] : []),
                ] as const).map(({ key, Glyph, label }) => (
                  <label key={key} className="flex h-11 min-w-0 flex-auto cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-white">
                    <Glyph className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <Switch aria-label={label} checked={!!liveDevices[key]} disabled={!!scheduledDate}
                      onCheckedChange={(on) => onLiveDevicesChange(withDevice(liveDevices, key, on))}
                      className="shrink-0 data-[state=checked]:bg-white" />
                  </label>
                ))}
              </div>
            )}
            {liveMode === 'video' && isMobile && liveDevices?.camera && onLiveDevicesChange && !scheduledDate && (
              <CameraSideSwitch className="mt-2" value={liveDevices.side ?? 'front'} onChange={(side) => onLiveDevicesChange({ ...liveDevices, side })} />
            )}
          </div>
        )}
        {/* Link previews follow the same full-width column as the editor. */}
        <div>
          {linkCards}



        </div>

        {quotedContent}

        {/* Poll editor */}
        {poll && (
          <PollEditor
            poll={poll}
            onChange={onPollChange}
            onRemove={() => onPollChange(null)}
          />
        )}
        {onLyricsChange && (
          <LyricsField value={lyrics ?? ''} onChange={onLyricsChange} className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2" />
        )}
        {quiz && onQuizChange && (
          <QuizEditor quiz={quiz} onChange={onQuizChange} onRemove={() => onQuizChange(null)} />
        )}
        <div className={cn(
          "flex items-center gap-1.5 flex-wrap pt-2",
          !canPost && "hidden"
        )}>
          <span className="text-xs text-zinc-500">{_copy("copy.76d6aad1a2a0", { defaultValue: "In:" })}</span>
          <span className="text-xs text-zinc-300">{destinations.join(', ')}</span>
          {onOpenCategories && (
            <button
              type="button"
              aria-label={_copy("copy.b8b1d894c683", { defaultValue: "Categories" })}
              onClick={onOpenCategories}
              className="text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              <Hash className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Keep both actions in reach while the editor and original scroll. A live
          carries them in its tools row instead. */}
      {!isLive && <div className="flex shrink-0 items-center gap-2 px-4 py-1">
        <div data-post-planning className="-my-[2px] -ml-[8px] mr-auto flex shrink-0 items-center">
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={_copy('drafts.title')} onClick={() => onDraftsOpenChange(true)} className={planningButton}>
                <Save className="h-[18px] w-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{_copy('drafts.title')}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" onClick={() => setShowSchedule(true)} aria-label={scheduleLabel}
                className={planningButton}>
                <Calendar className="h-[18px] w-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{scheduleLabel}</TooltipContent>
          </Tooltip>
        </div>
        {dictation}
        <PostCharCounter count={charCount} max={maxChars} />
      </div>}

      {sheets}
    </>
  );
}
