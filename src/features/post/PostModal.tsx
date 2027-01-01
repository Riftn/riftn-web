import { useTranslation as _useCopy } from 'react-i18next';
import { useAccountDraftKey, useDraftState } from '@/hooks/use-draft-state';
import { lazy, Suspense, useEffect, useLayoutEffect, useState, useCallback, useRef } from 'react';
import { useFollowGroupList } from '@/lib/follow-groups';
import { postTextLimit } from '@/lib/post-text-limit';
import { HomePostsWarning } from '@/components/app/allowance/AllowanceWarnings';
import X from '@/components/ui/cut-icons/close';
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import { useLiveHandoff } from './hooks/useLiveHandoff';
import { usePostForm } from './hooks/usePostForm';
import { useVideoSuggestions, withHashtags, withoutHashtag, hasHashtag } from './hooks/useVideoSuggestions';
import { usePostSound, type AttachedSound } from './hooks/usePostSound';
import { useSheetHeightEase } from './hooks/useSheetHeightEase';
import { buildSoundtrackTag } from '@/lib/soundtrack';
import type { PollData, LiveDevices } from './types';
import './post-composer.css';
import { PostContentArea } from './components/PostContentArea';
import { PostDictationButton } from './components/PostDictationButton';
import { TranslatedDraftNote } from './components/TranslatedDraftNote';
import { PostCharCounter } from './components/PostCharCounter';
import { PostAccessToggles } from './components/PostAccessToggles';
import { PostActionBar } from './components/PostActionBar';
import { ArticleComposer, CameraCaptureModal, ComicPagesEditor, SoundPicker, useWarmParts } from './components/on-use';
import { ComicBorderPicker } from './components/ComicBorderPicker';
import { getComicImageLimitForBadge } from '@/lib/post-image-allowance';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { postFilesReady } from '@/lib/api/dehub/post-files';
import { preloadGoLive } from '@/lib/go-live-preload';
import { CrossPostPicker } from './components/CrossPostPicker';
import { soundMix, withSoundMix } from '@/lib/sound-window';
import { cn } from '@/lib/utils';
import { useKeyboardSafeSheet } from '@/hooks/use-keyboard-open';
import { afterNextFrame, useSheetFlickClose } from '@/hooks/use-sheet-flick-close';
import { BannedAccountNotice } from '@/components/app/BannedAccountNotice';
import { useBannedAccount } from '@/hooks/use-banned-account';
import { QuotedPostEmbed } from '@/components/app/cards/QuotedPostEmbed';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { toast } from 'sonner';
import { PhotoTagger } from '@/components/app/photo-tags/PhotoTagger';
import type { Draft } from './components/DraftsSheet';
import { openQuoteComposer } from './lib/quote-composer';
import { onOpenDraftRequest, takePendingDraft } from './lib/open-draft';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useImmersiveShellDesktop } from '@/hooks/use-is-desktop';
import { ComposerPageProvider } from './page/slots';
import { ComposerActionsContext, type ComposerActions } from './page/ComposerActions';
import { useCreateType } from './page/useCreateType';
import { isCreateType, isUploadPath, type CreateType } from './page/types';

const PostPreviewSheet = lazy(() => import('./components/PostPreviewSheet').then((m) => ({ default: m.PostPreviewSheet })));

/** Closing with more words than this saves the post to Drafts. */
const AUTO_DRAFT_MIN_WORDS = 3;
const DEVICES_OFF: LiveDevices = { camera: false, mic: false };
const stripTags = (html: string) => html.replace(/<[^>]*>/g, ' ');
const countWords = (value: string) => value.split(/\s+/).filter(Boolean).length;

const CreatePlanModal = lazy(() =>
  import('@/components/app/subscriptions/CreatePlanModal').then((module) => ({
    default: module.CreatePlanModal,
  })),
);
const ScheduledLivestreams = lazy(() => import('./components/ScheduledLivestreams'));
const PaintingStudio = lazy(() => import('./components/PaintingStudio'));
const CreatePage = lazy(() => import('./page/CreatePage').then((m) => ({ default: m.CreatePage })));
const FreeImagesSheet = lazy(() => import('./components/FreeImagesSheet'));
const PostFilePicker = lazy(() => import('./components/PostFilePicker'));
const PostFileEditor = lazy(() => import('./components/PostFileEditor').then((m) => ({ default: m.PostFileEditor })));

interface PostModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialFiles?: FileList | null;
  /** One reviewed audio file in a profile playlist upload. */
  playlistDraftKey?: string;
  lyricSongFile?: File;
  onFilesProcessed?: () => void;
  initialText?: string;
  initialCategory?: string;
  /** A post's song to start with, from tapping the song on that post. */
  initialSound?: AttachedSound | null;
  initialPoll?: PollData | null;
  /** Open on the Livestream tab instead of Post. */
  initialLiveMode?: 'video';
  /** Open with "Mint" switched on, e.g. from Fractions > Create > Fraction. */
  initialMint?: boolean;
  /** The original to display below the new post and publish with it. */
  quotedPost?: DeHubNFT | null;
  initialQuoteDraft?: Draft;
  /** Called with the new post's token id as soon as it exists. */
  onPosted?: (tokenId: string) => void;
}

function PostModalForAccount({ lyricSongFile, isOpen, onClose, initialFiles, onFilesProcessed, initialText, initialCategory, initialSound, initialPoll, initialLiveMode, initialMint, draftScope, quotedPost, initialQuoteDraft, onPosted }: PostModalProps & { draftScope: string }) {
  const { t: _copy } = _useCopy();
  const isQuoting = !!quotedPost;
  const composerRef = useRef<HTMLDivElement>(null);
  const { style: keyboardStyle, keyboardOpen } = useKeyboardSafeSheet(isOpen, composerRef);
  const { isBanned } = useBannedAccount();
  // Where a live post goes once its mint has provisioned the stream. Held here
  // rather than in the action bar so it survives the bar's own re-renders, and
  // cleared on close so reopening the composer never reopens a dead broadcast.
  const [liveDevices, setLiveDevices] = useState<LiveDevices>(DEVICES_OFF);
  const { liveStream, goOnAir, openLiveStream, clearLiveStream, pickScreen, dropScreen } = useLiveHandoff(isOpen, liveDevices);
  // Off again for every new live: last time's choice must not put anyone on air.
  useEffect(() => { if (!liveStream) setLiveDevices(DEVICES_OFF); }, [isOpen, liveStream]);
  const [articleMode, setArticleMode] = useDraftState(draftScope + ':articleMode', false);
  const [articleBody, setArticleBody] = useDraftState(draftScope + ':articleBody', '');
  const [articleImage, setArticleImage] = useState<File | null>(null);
  const articleCoverEdited = useRef(false);
  const clearTypeRef = useRef<() => void>(() => undefined);
  const finishPost = () => {
    if (initialQuoteDraft) actions.deleteDraft(initialQuoteDraft.id);
    setArticleBody.complete(articleBody, ''); setArticleBody.clear(); setArticleMode(false); setArticleMode.clear(); setArticleImage(null); clearTypeRef.current(); onClose();
  };
  const { user: authUser, walletAddress } = useAuth();
  const { state, actions, computed, refs } = usePostForm(finishPost, goOnAir, draftScope, quotedPost, onPosted, isOpen, articleMode);
  const suggestVideo = state.media.find((m) => m.type === 'video');
  const videoSuggestions = useVideoSuggestions(suggestVideo, state.titleText, state.text);
  const queryClient = useQueryClient();
  // Livestream setup: have the broadcaster, host chat and scheduled list ready before Go Live.
  useEffect(() => { if (isOpen && state.liveMode) preloadGoLive(queryClient, walletAddress); }, [isOpen, state.liveMode, queryClient, walletAddress]);
  const { attachedSound, selectSound, clearSound } = usePostSound();
  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false);
  const [taggerOpen, setTaggerOpen] = useState(false);
  const renderingImage = useRef(false);
  const draftRevision = useRef(0);
  useEffect(() => {
    return () => { draftRevision.current++; };
  }, [isOpen, state.text, state.media, state.liveMode, state.poll, state.quiz, articleMode]);
  async function attachTextImage() {
    if (renderingImage.current) return;
    renderingImage.current = true;
    const revision = draftRevision.current;
    try {
      const { makeTextPostImage } = await import('./lib/text-post-image');
      const file = await makeTextPostImage(state.text);
      if (revision !== draftRevision.current) return;
      if (file) await actions.addImageFiles([file]);
      else toast.error(_copy('upload.textImageTooLong', { defaultValue: 'Shorten the text to fit it on one image.' }));
    } catch {
      if (revision === draftRevision.current) toast.error(_copy('upload.textImageFailed', { defaultValue: 'Could not create the image. Your draft is saved.' }));
    } finally {
      renderingImage.current = false;
    }
  }
  const [paintingOpen, setPaintingOpen] = useState(false);
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [sellFile, setSellFile] = useState<File | null>(null);
  const [freeImagesTarget, setFreeImagesTarget] = useState<'post' | 'article-cover' | null>(null);
  const articleFreeImagesButton = useRef<HTMLButtonElement | null>(null);
  const [allowLyricSongs, setAllowLyricSongs] = useState(false);
  // Off again with every new live: nobody should find their next one private by surprise, or the reverse.
  const [isPrivateLive, setIsPrivateLive] = useState(false);
  const [askJoinNote, setAskJoinNote] = useState(false);
  const choosingLive = isOpen && state.liveMode === 'video' && !isQuoting;
  useEffect(() => { if (!choosingLive) { setIsPrivateLive(false); setAskJoinNote(false); } }, [choosingLive]);
  const canOfferLyrics = isOpen && !articleMode && !attachedSound && !isQuoting && !state.liveMode && !state.media.length
    && !state.poll && !state.quiz && !state.isSubscribersOnly && !state.isPPV && !state.isTokenGated
    && !state.isMature && !state.contentWarning && !authUser?.isPrivate
    && state.visibility === 'public' && state.quotePolicy === 'public';
  useEffect(() => {
    if (!canOfferLyrics) setAllowLyricSongs(false);
  }, [canOfferLyrics]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [soundPickerOpen, setSoundPickerOpen] = useState(false);
  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [mediaFullscreenOpen, setMediaFullscreenOpen] = useState(false);
  const [mediaEditorOpen, setMediaEditorOpen] = useState(false);
  // On desktop the sheet stands taller once a photo or video is in it
  // (post-composer.css). A new photo or video opens its editor first, so the
  // sheet waits for that to close and then slides up where it can be seen;
  // once grown it stays grown while anything is attached.
  const hasMedia = state.media.length > 0;
  const [mediaRoom, setMediaRoom] = useState(hasMedia);
  useEffect(() => {
    if (!hasMedia) { setMediaRoom(false); return; }
    if (mediaRoom || mediaEditorOpen) return;
    // Two frames: a fresh photo opens its editor in the render after it lands.
    let live = true;
    requestAnimationFrame(() => afterNextFrame(() => { if (live) setMediaRoom(true); }));
    return () => { live = false; };
  }, [hasMedia, mediaEditorOpen, mediaRoom]);
  const [articleImagePreview, setArticleImagePreview] = useState('');
  // Credit line a free cover photo added to the body, dropped again when the cover changes.
  const articleCoverCredit = useRef<string | null>(null);
  const changeArticleCover = (file: File | null, credit: string | null = null) => {
    articleCoverEdited.current = true;
    setArticleImage(file);
    const previous = articleCoverCredit.current;
    articleCoverCredit.current = credit;
    if (!previous && !credit) return;
    let body = previous ? articleBody.replace(`\n\n${previous}`, '').replace(previous, '') : articleBody;
    if (credit) body = body.trim() ? `${body.trimEnd()}\n\n${credit}` : credit;
    if (body !== articleBody) setArticleBody(body);
  };
  // The draft this composer was filled from, so closing it again updates that
  // draft rather than stacking a copy beside it.
  const openedDraftRef = useRef<{ id: string; text: string; body: string; title: string; cover?: string } | null>(null);
  const loadDraftIntoComposer = (draft: Draft) => {
    // Restored quotes use their own source and draft scope. Never load the
    // author's words into a plain post when the source cannot be resolved.
    if (draft.payload?.quotedTokenId != null && Number(draft.payload.quotedTokenId) !== Number(quotedPost?.tokenId)) {
      onClose();
      openQuoteComposer(Number(draft.payload.quotedTokenId), draft);
      return;
    }
    setAllowLyricSongs(false);
    const opened = { id: draft.id, text: draft.text, body: draft.articleBody || '',
      title: draft.articleTitle ?? draft.payload?.titleText ?? '', cover: draft.socialImageData || draft.articleImageData };
    openedDraftRef.current = opened;
    articleCoverEdited.current = false;
    actions.loadDraft(draft);
    if (draft.articleBody) {
      setArticleMode(true);
      setArticleBody(draft.articleBody);
      actions.setTitleText(draft.articleTitle || '');
      actions.setShowTitle(true);
      void restoreDraftImage(draft.socialImageData || draft.articleImageData, 'article-share-image.jpg', (file) => {
        if (openedDraftRef.current === opened && !articleCoverEdited.current) setArticleImage(file);
      });
    } else {
      // Loading a plain draft while the article editor is open used to
      // leave the article's body and cover sitting under the new text.
      setArticleMode(false);
      setArticleBody.complete(articleBody, '');
      setArticleImage(null);
    }
  };
  // A draft opened from the Drafts tab on your profile fills the composer as
  // soon as it is open, the same as picking it in the Drafts sheet here.
  const loadDraftRef = useRef(loadDraftIntoComposer);
  loadDraftRef.current = loadDraftIntoComposer;
  useEffect(() => {
    if (!isOpen) return;
    if (isQuoting) {
      if (initialQuoteDraft && !state.text) loadDraftRef.current(initialQuoteDraft);
      return;
    }
    const take = () => {
      const draft = takePendingDraft();
      if (draft) loadDraftRef.current(draft);
    };
    take();
    return onOpenDraftRequest(take);
  }, [isOpen, isQuoting, initialQuoteDraft]);
  const draftImageData = async (file: File | null): Promise<string | undefined> => {
    if (!file) return undefined;
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1200 / bitmap.width, 1200 / bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    try {
      const context = canvas.getContext('2d');
      if (!context) throw new Error();
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.78);
      if (!data.startsWith('data:image/jpeg;base64,')) throw new Error();
      return data;
    } finally {
      bitmap.close();
    }
  };
  const restoreDraftImage = async (data: string | undefined, name: string, setter: (file: File | null) => void) => {
    if (!data?.startsWith('data:image/jpeg;base64,')) { setter(null); return; }
    const blob = await (await fetch(data)).blob();
    setter(new File([blob], name, { type: 'image/jpeg' }));
  };

  useEffect(() => {
    if (!articleImage) { setArticleImagePreview(''); return; }
    const url = URL.createObjectURL(articleImage);
    setArticleImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [articleImage]);

  const handleTogglePoll = useCallback(() => {
    if (state.poll) {
      actions.setPoll(null);
    } else {
      actions.setPoll({
        question: '',
        options: [
          { id: '1', text: '' },
          { id: '2', text: '' },
        ],
        duration: 24,
        isMultipleChoice: false,
      });
    }
  }, [state.poll, actions.setPoll]);


  // Opened from a post's song: start with that song attached.
  useEffect(() => {
    if (isOpen && initialSound) selectSound(initialSound);
  }, [isOpen, initialSound, selectSound]);

  // When opening from share (initialText provided), reset form first for a fresh start
  useEffect(() => {
    if (isOpen && initialText) {
      if (!state.text) actions.setText(initialText);
    }
  }, [isOpen, initialText]);

  // Opened from the Live feed's + button: land on Livestream, not Post. The
  // modal stays mounted between opens, so a later open from anywhere else
  // hands back the Post tab instead of inheriting Livestream.
  const liveModeFromOpenerRef = useRef(false);
  useEffect(() => {
    if (!isOpen) return;
    if (initialLiveMode) {
      setArticleMode(false);
      actions.setLiveMode(initialLiveMode);
      liveModeFromOpenerRef.current = true;
    } else if (liveModeFromOpenerRef.current) {
      actions.setLiveMode(null);
      liveModeFromOpenerRef.current = false;
    }
  }, [isOpen, initialLiveMode, setArticleMode]);

  // Set initial category when modal opens
  const openedInRef = useRef<string | null>(null);
  useEffect(() => {
    if (isOpen && initialCategory) {
      // Topics left from an unfinished post must not cost the community its post.
      actions.setSelectedCategory(chosen => [initialCategory, ...chosen.split('|||').filter(name => name && name !== initialCategory)].slice(0, 5).join('|||'));
      openedInRef.current = initialCategory;
    } else if (!isOpen && openedInRef.current) {
      // Closed with nothing written: the next post from elsewhere starts without the community.
      const openedIn = openedInRef.current;
      openedInRef.current = null;
      if (!state.text.trim() && !state.titleText.trim() && !state.media.length) {
        actions.setSelectedCategory(chosen => chosen.split('|||').filter(name => name && name !== openedIn).join('|||'));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCategory]);

  // Opened to make a fraction: the post is minted.
  useEffect(() => {
    if (isOpen && initialMint) actions.setShouldMint(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMint]);

  // Pre-initialize poll when opened with initialPoll
  useEffect(() => {
    if (isOpen && initialPoll) {
      actions.setPoll.initialize(initialPoll);
    }
  }, [isOpen, initialPoll]);

  // Process initial files when modal opens with pending files. Each list once:
  // the handler changes with the media it adds, and running again added the
  // same picture until the limit.
  const takenFiles = useRef<FileList | null>(null);
  useEffect(() => {
    if (!isOpen) takenFiles.current = null;
    else if (initialFiles && initialFiles.length > 0 && takenFiles.current !== initialFiles) {
      takenFiles.current = initialFiles;
      actions.handleFileDrop(initialFiles);
      onFilesProcessed?.();
    }
  }, [isOpen, initialFiles, actions.handleFileDrop, onFilesProcessed]);

  const handleClose = () => {
    // A finished broadcast must not be able to reopen itself the next time the
    // composer is opened.
    clearLiveStream();
    setPlanDrawerOpen(false);
    setFreeImagesTarget(null);
    onClose();
  };

  const savingDraft = useRef(false);
  const saveRevision = useRef(0);
  // A slow cover conversion or remote fallback must not dismiss a new edit.
  useLayoutEffect(() => () => { saveRevision.current++; }, [
    actions.saveDraft, articleMode, articleBody, articleImage, state.media, state.isPosting, state.liveMode, state.quiz, isOpen,
  ]);

  const finishDraft = () => {
    openedDraftRef.current = null;
    actions.resetForm();
    clearTypeRef.current();
    if (articleMode) {
      setArticleBody.complete(articleBody, '');
      setArticleMode.complete(true, false);
      setArticleImage(null);
    }
    handleClose();
  };

  const saveAndClose = async () => {
    if (savingDraft.current) return;
    savingDraft.current = true;
    const revision = saveRevision.current;
    const opened = openedDraftRef.current;
    const current = () => revision === saveRevision.current && opened === openedDraftRef.current;
    try {
      // Draft metadata cannot restore a local attachment.
      if (state.media.length) throw new Error();
      const originalCover = articleCoverEdited.current ? undefined : opened?.cover;
      const imageData = articleMode ? originalCover ?? await draftImageData(articleImage) : undefined;
      if (!current()) return;
      const saved = await actions.saveDraft(
        articleMode ? { body: articleBody, title: state.titleText, imageData, socialData: imageData } : undefined,
        opened?.id ?? initialQuoteDraft?.id,
      );
      if (!current()) return;
      if (!saved) throw new Error();
    } catch {
      if (current()) toast.error(_copy('articleTile.saveFailed'));
      return;
    } finally {
      savingDraft.current = false;
    }
    toast.success(_copy('drafts.saved', { defaultValue: 'Draft saved' }));
    setDraftsOpen(false);
    finishDraft();
  };

  const closeKeepingDraft = () => {
    if (savingDraft.current) return;
    const opened = openedDraftRef.current;
    const words = countWords(articleMode ? `${state.titleText} ${stripTags(articleBody)}` : `${state.titleText} ${state.text}`);
    const hasMedia = computed.hasImage || computed.hasVideo || computed.hasAudio;
    const keepCover = articleMode && articleCoverEdited.current;
    if (liveStream || state.liveMode !== null || state.isPosting || hasMedia || (!keepCover && words <= AUTO_DRAFT_MIN_WORDS)) {
      handleClose();
      return;
    }
    const unchanged = opened && opened.text === state.text && opened.title === state.titleText
      && opened.body === (articleMode ? articleBody : '') && (!articleMode || !articleCoverEdited.current);
    if (!unchanged) {
      void saveAndClose();
      return;
    }
    finishDraft();
  };

  const comicMode = !articleMode && state.liveMode === null && state.postLayout === 'comic';
  // A file goes on a text or photo post of your own.
  const { data: filesReady = false } = useQuery({
    queryKey: ['post-files-ready'],
    queryFn: postFilesReady,
    enabled: isOpen,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const takesFile = filesReady && !articleMode && state.liveMode === null && !comicMode && !isQuoting && !computed.hasVideo && !computed.hasAudio;
  const comicLimit = getComicImageLimitForBadge(authUser?.badgeBalance, authUser?.username, authUser?.badgeLock);

  const selectPostMode = () => {
    setArticleMode(false);
    actions.setLiveMode(null);
    // Comic is a post option now (the ... menu), so Post keeps it on.
    if (!comicMode) actions.setShowTitle(false);
  };

  // A comic is a photo post shown as collector cards: a title, then pages
  // with a caption and alt text each. Paywalls keep the normal carousel, so
  // they are switched off here.
  const selectComicMode = () => {
    setArticleMode(false);
    actions.setLiveMode(null);
    actions.setShowTitle(true);
    actions.setPostLayout('comic');
    actions.setIsPPV(false);
    actions.setIsTokenGated(false);
  };

  const exitComicMode = () => {
    actions.setPostLayout(null);
    actions.setShowTitle(false);
  };

  const selectLiveMode = (mode: 'video' | 'townhall') => {
    setArticleMode(false);
    actions.setPostLayout(null);
    actions.setLiveMode(mode);
  };

  const selectArticleMode = () => {
    actions.setPostLayout(null);
    setArticleMode(true);
    actions.setShowTitle(true);
    actions.setLiveMode(null);
    actions.setIsPPV(false);
    actions.setIsTokenGated(false);
    actions.setIsSubscribersOnly(false);
  };

  const original = quotedPost && (
    <div className="mt-3 pointer-events-none">
      <QuotedPostEmbed quotedPost={quotedPost} compact />
    </div>
  );
  const { theme } = useAppTheme();
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const setupTouch = useRef<{ x: number; y: number } | null>(null);
  const inSetup = theme === 'scroller' && isOpen && !isQuoting && state.liveMode === 'video' && !liveStream && !state.isPosting;
  useEffect(() => { if (!inSetup) setSourcesOpen(false); }, [inSetup]);
  const postModes = (
    <div data-post-mode-tabs className="flex min-w-0 items-center justify-center flex-wrap gap-x-2 gap-y-1 text-xs font-medium sm:gap-x-3">
      <button type="button" aria-pressed={!articleMode && state.liveMode === null} onClick={selectPostMode} className={cn('transition-colors', !articleMode && state.liveMode === null ? 'text-white' : 'text-white/55 hover:text-white')}>{_copy("copy.a5554622c655", { defaultValue: "Post" })}</button>
      <span aria-hidden="true" className="h-3 w-px bg-white/25" />
      <button type="button" aria-pressed={state.liveMode === 'video'} onClick={() => inSetup ? setSourcesOpen(true) : selectLiveMode('video')} className={cn('transition-colors', state.liveMode === 'video' ? 'text-white' : 'text-white/55 hover:text-white')}>{_copy("copy.9d4e6fe6676d", { defaultValue: "Livestream" })}</button>
      {!isQuoting && <>
        <span aria-hidden="true" className="h-3 w-px bg-white/25" />
        <button type="button" aria-pressed={state.liveMode === 'townhall'} onClick={() => selectLiveMode('townhall')} className={cn('transition-colors', state.liveMode === 'townhall' ? 'text-white' : 'text-white/55 hover:text-white')}>{_copy("copy.3a17aa4e4abb", { defaultValue: "Stages" })}</button>
      </>}
      <span aria-hidden="true" className="h-3 w-px bg-white/25" />
      <button type="button" aria-pressed={articleMode} onClick={selectArticleMode} className={cn('transition-colors', articleMode ? 'text-white' : 'text-white/55 hover:text-white')}>{_copy("copy.29d94922512b", { defaultValue: "Article" })}</button>
    </div>
  );

  const dictation = isOpen && authUser && !state.isPosting && !state.isRecording && !state.isCameraModalOpen && !state.liveMode && (
          <>
          {state.translatedDraft && (
            <TranslatedDraftNote from={state.translatedDraft.from} onUndo={actions.undoTranslateDraft} />
          )}
          <PostDictationButton
            key={JSON.stringify([draftScope, openedDraftRef.current?.id])}
            setText={actions.setText}
            maxChars={postTextLimit(computed.postQuota)}
            atLimit={state.text.length >= postTextLimit(computed.postQuota)}
          />
          </>
        );

  const form = { state, actions, computed, refs };
  const { type: createType, select: selectType, clear: clearType } = useCreateType(form, { articleMode, setArticleMode, comicMode, selectComicMode, selectArticleMode });
  clearTypeRef.current = clearType;

  const homeWarning = !state.liveMode && state.visibility === 'public'
    ? <HomePostsWarning quota={computed.postQuota} text={!computed.hasImage && !computed.hasVideo && !computed.hasAudio} className="px-4" /> : null;
  const accessToggles = (
      <PostAccessToggles
        // While typing, the options shrink so the post itself (title and
        // every line) has room to show and scroll.
        compact={keyboardOpen}
        draftScope={draftScope}
        isSubscribersOnly={state.isSubscribersOnly}
        setIsSubscribersOnly={actions.setIsSubscribersOnly}
        isPPV={state.isPPV}
        setIsPPV={actions.setIsPPV}
        ppvAmount={state.ppvAmount}
        setPpvAmount={actions.setPpvAmount}
        canConfigurePpvPreview={state.canConfigurePpvPreview}
        ppvPreviewSeconds={state.ppvPreviewSeconds}
        setPpvPreviewSeconds={actions.setPpvPreviewSeconds}
        ppvCurrency={state.ppvCurrency}
        setPpvCurrency={actions.setPpvCurrency}
        isWatch2Earn={state.isWatch2Earn}
        setIsWatch2Earn={actions.setIsWatch2Earn}
        w2eViews={state.w2eViews}
        setW2eViews={actions.setW2eViews}
        w2eComments={state.w2eComments}
        setW2eComments={actions.setW2eComments}
        w2eLikes={state.w2eLikes}
        setW2eLikes={actions.setW2eLikes}
        w2eFollows={state.w2eFollows}
        setW2eFollows={actions.setW2eFollows}
        w2eTotal={state.w2eTotal}
        setW2eTotal={actions.setW2eTotal}
        w2eCurrency={state.w2eCurrency}
        setW2eCurrency={actions.setW2eCurrency}
        isTokenGated={state.isTokenGated}
        setIsTokenGated={actions.setIsTokenGated}
        tokenContract={state.tokenContract}
        setTokenContract={actions.setTokenContract}
        tokenSymbol={state.tokenSymbol}
        setTokenSymbol={actions.setTokenSymbol}
        tokenAmount={state.tokenAmount}
        setTokenAmount={actions.setTokenAmount}
        postChainId={state.chainId}
        selectedCategory={state.selectedCategory}
        setSelectedCategory={actions.setSelectedCategory}
        markCategorySaved={actions.markCategorySaved}
        showTitle={state.showTitle}
        setShowTitle={actions.setShowTitlePref}
        isMature={state.isMature}
        setIsMature={actions.setIsMature}
        isPrivateLive={isPrivateLive}
        setIsPrivateLive={choosingLive ? setIsPrivateLive : undefined}
        askJoinNote={askJoinNote}
        setAskJoinNote={choosingLive ? setAskJoinNote : undefined}
        allowLyricSongs={allowLyricSongs}
        setAllowLyricSongs={canOfferLyrics ? setAllowLyricSongs : undefined}
        quotePolicy={state.quotePolicy}
        setQuotePolicy={actions.setQuotePolicy}
        replyPolicy={state.replyPolicy}
        setReplyPolicy={actions.setReplyPolicy}
        license={state.license}
        // A livestream has nothing lasting to license.
        setLicense={state.liveMode ? undefined : actions.setLicense}
        stitchPolicy={state.stitchPolicy}
        setStitchPolicy={state.media.some(m => m.type === 'video') ? actions.setStitchPolicy : undefined}
        visibility={state.visibility}
        // A quote and a livestream are always public.
        setVisibility={state.liveMode ? undefined : actions.setVisibility}
        listAudience={state.listAudience}
        setListAudience={actions.setListAudience}
        shareGroups={state.shareGroups}
        setShareGroups={state.liveMode || state.scheduledDate || state.dripGap ? undefined : actions.setShareGroups}
        isForKids={state.isForKids}
        setIsForKids={actions.setIsForKids}
        shopLinks={state.shopLinks}
        setShopLinks={actions.setShopLinks}
        shopListingIds={state.shopListingIds}
        setShopListingIds={actions.setShopListingIds}
        hasVideoOrAudio={computed.hasVideo || computed.hasAudio}
        categoryDrawerOpen={categoryDrawerOpen}
        setCategoryDrawerOpen={setCategoryDrawerOpen}
        photoEditorRef={computed.hasImage ? refs.editorRef : undefined}
        shouldMint={state.shouldMint}
        setShouldMint={actions.setShouldMint}
        mintFeeLabel={computed.mintFeeLabel}
        mintPaysStorage={computed.mintPaysStorage}
        mintRequired={computed.mintRequired}
        onCreatePlan={() => setPlanDrawerOpen(true)}
        quoteMode={isQuoting}
        crossPost={!state.liveMode && !articleMode && !isQuoting && state.visibility === 'public'}
      />
  );

  // Immersive on a computer: creating is a page of its own, inside the shell.
  // Phones, the other themes and pages without the shell keep the sheet.
  const immersiveDesktop = useImmersiveShellDesktop(theme === 'immersive');
  const asPage = immersiveDesktop && isOpen && !!document.querySelector('[data-im-guide]');
  useWarmParts(isOpen && !isBanned, asPage);
  const { pathname, search, state: routeState } = useLocation();
  const navigate = useNavigate();
  // At its own address the page follows ?type=, and picking a type updates it.
  const addressed = asPage && !isQuoting && draftScope === 'post:new' && isUploadPath(pathname);
  const askedType = addressed ? new URLSearchParams(search).get('type') : null;
  const followed = useRef<string | null>(null);
  const selectTypeRef = useRef(selectType);
  selectTypeRef.current = selectType;
  useEffect(() => {
    if (!asPage) { followed.current = null; return; }
    if (askedType === followed.current) return;
    followed.current = askedType;
    if (isCreateType(askedType)) selectTypeRef.current(askedType);
  }, [asPage, askedType]);
  // "Post to list" on a list opens the composer with that list picked.
  const askedList = isOpen && isUploadPath(pathname) ? new URLSearchParams(search).get('list') : null;
  const { setVisibility: pickVisibility, setListAudience: pickLists } = actions;
  const askedListKnown = useFollowGroupList().some(group => group.id === askedList);
  useEffect(() => {
    if (!askedList || !askedListKnown) return;
    pickVisibility('lists');
    pickLists({ lists: [askedList], except: [] });
  }, [askedList, askedListKnown, pickVisibility, pickLists]);
  const pickType = (next: CreateType) => {
    selectType(next);
    if (!addressed) return;
    followed.current = next;
    navigate({ pathname, search: `?type=${next}` }, { replace: true, state: routeState });
  };
  // Going anywhere else in the app leaves the page, keeping what was written.
  const leaveRef = useRef<() => void>(() => undefined);
  const openedAt = useRef<string | null>(null);
  useEffect(() => {
    if (!asPage) { openedAt.current = null; return; }
    const from = openedAt.current;
    openedAt.current = pathname;
    if (from !== null && from !== pathname && !isUploadPath(pathname)) leaveRef.current();
  }, [asPage, pathname]);
  const pageActions: ComposerActions = {
    authorName: authUser?.displayName || authUser?.username || '',
    pickFiles: (kind) => (kind === 'image' ? refs.imageInputRef : kind === 'video' ? refs.videoInputRef : refs.audioInputRef).current?.click(),
    addFile: takesFile ? () => setFilePickerOpen(true) : undefined,
    record: () => { void actions.startRecording(); },
    camera: actions.openCameraCapture,
    tagPeople: computed.hasImage && !comicMode ? () => setTaggerOpen(true) : undefined,
    photoLimitLeft: true,
  };

  // A banned account can read every post on Riftn and write none of them.
  // The API refuses the mint either way; showing the composer first would
  // only mean losing whatever was typed into it.
  const modalContent = isBanned ? (
    <div className="px-4 py-8">
      <BannedAccountNotice />
    </div>
  ) : (
    <>
      {articleMode && !asPage && (
        <div className="flex items-center px-4 pt-4">
          <div className="min-w-0 flex-1">{postModes}</div>
          <DrawerClose className="flex size-10 shrink-0 items-center justify-center text-white/70 hover:text-white" aria-label={_copy("copy.7d9eb7acb13e", { defaultValue: "Close" })}>
            <X className="size-5" />
          </DrawerClose>
        </div>
      )}
      {articleMode ? (
        <>
        <ArticleComposer
          quotedContent={original}
          title={state.titleText}
          setTitle={actions.setTitleText}
          summary={state.text}
          setSummary={actions.setText}
          body={articleBody}
          setBody={setArticleBody}
          coverPreview={articleImagePreview}
          onCoverChange={changeArticleCover}
          onOpenFreeImages={event => {
            articleFreeImagesButton.current = event.currentTarget;
            setFreeImagesTarget('article-cover');
          }}
          onSaveDraft={saveAndClose}
          onPublish={() => actions.handlePost({ articleBody: articleBody.trim(), articleImage: articleImage || undefined, socialImage: articleImage || undefined })}
          formReady={computed.canPost && !computed.hasVideo && !computed.hasImage && !computed.hasAudio}
          isPosting={state.isPosting}
          uploadProgress={state.uploadProgress ?? 0}
          mintAwaitingWallet={!!state.mintAwaitingWallet}
          onAbandonMint={actions.abandonMint}
        />
        {asPage && accessToggles}
        {asPage && homeWarning}
        </>
      ) : (
      <>
      <PostContentArea
        modeTabs={postModes}
        quotedContent={original}
        text={state.text}
        maxChars={postTextLimit(computed.postQuota)}
        draftsOpen={draftsOpen}
        onDraftsOpenChange={setDraftsOpen}
        dictation={dictation}
        setText={actions.setText}
        editorRef={refs.editorRef}
        media={state.media}
        onRemoveMedia={actions.removeMedia}
        onMoveMedia={actions.moveMedia}
        onAddAudio={actions.addAudioToMedia}
        onRemoveAudio={actions.removeAudioFromMedia}
        onToggleMusicVideo={actions.toggleMusicVideo}
        onAddThumbnail={actions.addThumbnailToMedia}
        onRemoveThumbnail={actions.removeThumbnailFromMedia}
        onApplyFilter={actions.applyFilterToMedia}
        onClearFilter={actions.clearFilterFromMedia}
        onApplyCrop={actions.applyCropToMedia}
        onClearCrop={actions.clearCropFromMedia}
        onApplyTrim={actions.applyTrimToMedia}
        onReplaceVideo={actions.replaceVideoFile}
        onUpdateMedia={actions.updateMediaItem}
        onReplaceImage={actions.replaceImageFile}
        onSetMediaDescription={actions.setMediaDescription}
        contentWarning={state.contentWarning}
        onContentWarningChange={actions.setContentWarning}
        hideAssetCards={state.hideAssetCards}
        onHideAssetCardsChange={actions.setHideAssetCards}
        hiddenLinkPreviews={state.hiddenLinkPreviews}
        onHiddenLinkPreviewsChange={actions.setHiddenLinkPreviews}
        liveMode={state.liveMode}
        liveDevices={liveDevices}
        onLiveDevicesChange={setLiveDevices}
        canPost={computed.canPost}
        destinations={computed.destinations}
        hasVideo={computed.hasVideo}
        hasImage={computed.hasImage}
        hasAudio={computed.hasAudio}
        onFileDrop={actions.handleFileDrop}
        scheduledDate={state.scheduledDate}
        onSchedule={actions.setScheduledDate}
        dripCount={!isQuoting && !comicMode && !state.postFile && state.liveMode === null && !computed.hasVideo && !computed.hasAudio ? state.media.filter(m => m.type === 'image').length : 0}
        dripGap={state.dripGap}
        onDripChange={actions.setDripGap}
        drafts={quotedPost ? state.drafts.filter(d => Number(d.payload?.quotedTokenId) === Number(quotedPost.tokenId)) : state.drafts}
        onSaveDraft={saveAndClose}
        onLoadDraft={loadDraftIntoComposer}
        onDeleteDraft={actions.deleteDraft}
        canSaveDraft={computed.hasContent && (!isQuoting || (!state.isPosting && !state.media.length && !lyricSongFile))}
        isRecording={state.isRecording}
        recordingTime={state.recordingTime}
        onStopRecording={actions.stopRecording}
        showTitle={state.showTitle}
        titleText={state.titleText}
        setTitleText={actions.setTitleText}
        onOpenCategories={() => setCategoryDrawerOpen(true)}
        poll={state.poll}
        onPollChange={actions.setPoll}
        quiz={state.quiz}
        onQuizChange={actions.setQuiz}
        lyrics={state.lyrics}
        onLyricsChange={computed.takesLyrics && !comicMode ? actions.setLyrics : undefined}
        onMediaFullscreenChange={setMediaFullscreenOpen}
        onMediaEditorChange={setMediaEditorOpen}
        draftVideo={state.draftVideo}
        extraVideos={state.extraVideos}
        onAddExtraVideo={actions.addExtraVideo}
        onRemoveExtraVideo={actions.removeExtraVideo}
        onMoveExtraVideo={actions.moveExtraVideo}
        mediaSlot={comicMode ? (
          <div className="space-y-3">
            <ComicPagesEditor
              media={state.media}
              limit={comicLimit}
              onAddPages={actions.addComicPages}
              onRemove={actions.removeMedia}
              onMove={actions.moveMedia}
              onCaption={actions.setMediaCaption}
              onAlt={actions.setMediaDescription}
            />
            <ComicBorderPicker
              value={state.comicBorder}
              onChange={actions.setComicBorder}
              cover={state.media.find(m => m.type === 'image')?.preview}
              title={state.titleText}
            />
          </div>
        ) : takesFile && state.postFile ? (
          <Suspense fallback={<div className="mt-3 h-[156px]" />}>
            <PostFileEditor
              file={state.postFile}
              onChange={actions.setPostFile}
              media={state.media}
              onAddImages={actions.addImageFiles}
              onReplaceImage={actions.replaceImageFile}
              onRemoveMedia={actions.removeMedia}
            />
          </Suspense>
        ) : undefined}
      />
      {/* Under the editor, not above it: if it arrives late it takes room
          from the editor's box instead of pushing the editor down. */}
      {isOpen && !asPage && state.liveMode === 'video' && <Suspense fallback={null}><ScheduledLivestreams onStart={openLiveStream} /></Suspense>}
      {accessToggles}
      {homeWarning}

      <PostActionBar
        sourceMenu={inSetup ? { open: sourcesOpen, change: setSourcesOpen } : undefined}
        dictation={asPage ? dictation : undefined}
        onOpenDrafts={() => setDraftsOpen(true)}
        charCounter={<PostCharCounter count={state.text.length} max={postTextLimit(computed.postQuota)} />}
        extraTool={!state.liveMode && !isQuoting && state.visibility === 'public' ? <CrossPostPicker /> : undefined}
        quoteMode={isQuoting}
        imageInputRef={refs.imageInputRef}
        videoInputRef={refs.videoInputRef}
        audioInputRef={refs.audioInputRef}
        onImageSelect={actions.handleImageSelect}
        onVideoSelect={actions.handleVideoSelect}
        onAudioSelect={actions.handleAudioSelect}
        onStartRecording={actions.startRecording}
        liveMode={state.liveMode}
        liveStream={liveStream}
        setLiveMode={actions.setLiveMode}
        onInsertFormatting={actions.insertFormatting}
        onInsertEmoji={actions.insertEmoji}
        onInsertGif={actions.insertGif}
        onCameraCapture={actions.openCameraCapture}
        onEnhanceWithAI={actions.handleEnhanceWithAI}
        onTranslate={actions.handleTranslateDraft}
        videoSuggest={suggestVideo && !state.liveMode ? {
          ...videoSuggestions,
          onSuggest: videoSuggestions.suggest,
          title: state.titleText,
          text: state.text,
          onUseTitle: actions.setTitleText,
          // An empty draft takes the description; words already typed stay, with it below.
          onUseDescription: (d) => actions.setText((cur) => (cur.trim() ? `${cur.replace(/\s+$/, '')}\n\n${d}` : d)),
          onToggleHashtag: (tag) => actions.setText((cur) => (hasHashtag(cur, tag) ? withoutHashtag(cur, tag) : withHashtags(cur, [tag]))),
          onAddAllHashtags: (tags) => actions.setText((cur) => withHashtags(cur, tags)),
        } : undefined}
        onPost={async () => {
          // Going live now needs a camera or a mic; a scheduled live is asked when it starts.
          if (state.liveMode === 'video' && !state.scheduledDate && !liveDevices.camera && !liveDevices.mic && !liveDevices.screen) {
            toast.error(_copy('goLive.selectDevice', { defaultValue: 'Choose a camera or microphone to go live.' }));
            return;
          }
          const sharing = state.liveMode === 'video' && !state.scheduledDate && !!liveDevices.screen;
          if (sharing && (state.isPosting || !(await pickScreen()))) return;
          const soundtrackTag = attachedSound ? buildSoundtrackTag(attachedSound) : undefined;
          await actions.handlePost({
            soundtrackTag,
            privateLive: choosingLive && isPrivateLive ? { askNote: askJoinNote } : undefined,
            allowLyricSongs: canOfferLyrics && allowLyricSongs,
            lyricSong: !!lyricSongFile && state.media.some(item => item.file === lyricSongFile),
          });
          // Nothing went live: stop sharing.
          if (sharing) dropScreen();
        }}
        // Photos, a video or plain text: what the feed card can show as it will post.
        onPreview={isQuoting || articleMode || computed.hasAudio || state.poll ? undefined : () => setPreviewOpen(true)}
        canPost={computed.canPost}
        isEnhancing={state.isEnhancing}
        isPosting={state.isPosting}
        uploadProgress={state.uploadProgress}
        mintAwaitingWallet={state.mintAwaitingWallet}
        onAbandonMint={actions.abandonMint}
        
        hasText={!!state.text.trim()}
        hasImage={computed.hasImage}
        hasVideo={computed.hasVideo}
        isScheduled={!!state.scheduledDate}
        onOpenCategories={() => setCategoryDrawerOpen(true)}
        onOpenSoundPicker={() => setSoundPickerOpen(true)}
        attachedSound={attachedSound}
        onClearSound={clearSound}
        onSoundMixChange={(mix) => { if (attachedSound) selectSound({ ...attachedSound, url: withSoundMix(attachedSound.url, mix) }); }}
        onCloseModal={closeKeepingDraft}
        onTogglePoll={handleTogglePoll}
        hasPoll={!!state.poll}
        onToggleQuiz={() => actions.setQuiz(state.quiz ? null : { topic: '', questions: [], pointsPerQuestion: 10 })}
        hasQuiz={!!state.quiz}
        onTagPeople={computed.hasImage && !comicMode ? () => setTaggerOpen(true) : undefined}
        tagCount={state.photoTags.length}
        onAddFile={takesFile ? () => setFilePickerOpen(true) : undefined}
        hasFile={!!state.postFile}
        onToggleComic={state.postFile && !comicMode ? undefined : () => (comicMode ? exitComicMode() : selectComicMode())}
        isComic={comicMode}
        onTextImage={state.text.trim() && !state.media.length && !state.liveMode && !state.poll && !state.quiz && !articleMode && !state.isPosting ? attachTextImage : undefined}
        onOpenPainting={() => setPaintingOpen(true)}
        onOpenFreeImages={() => setFreeImagesTarget('post')}
        onToggleContentWarning={() => actions.setContentWarning(state.contentWarning === null ? '' : null)}
        hasContentWarning={state.contentWarning !== null}
      />
      {isOpen && filePickerOpen && (
        <Suspense fallback={null}>
          <PostFilePicker
            first={sellFile}
            onClose={() => { setFilePickerOpen(false); setSellFile(null); }}
            onMedia={(file, asFile) => {
              if (!actions.addFileAsMedia(file)) return false;
              setFilePickerOpen(false);
              const video = file.type.startsWith('video/');
              toast.success(video ? _copy('postFile.asVideo', { defaultValue: 'Added as a video' }) : _copy('postFile.asPhoto', { defaultValue: 'Added as a photo' }), {
                action: {
                  label: _copy('postFile.sellInstead', { defaultValue: 'Sell as a file' }),
                  onClick: () => {
                    // A photo stays on as the cover of its own file.
                    if (video) actions.removeMedia(0);
                    if (asFile) { actions.setPostFile(asFile); return; }
                    setSellFile(file);
                    setFilePickerOpen(true);
                  },
                },
              });
              return true;
            }}
            onPick={(file) => {
              setFilePickerOpen(false);
              setSellFile(null);
              // Another file keeps the price already typed.
              actions.setPostFile((was) => ({ ...file, price: was?.price ?? '' }));
            }}
          />
        </Suspense>
      )}
      {paintingOpen && (
        <Suspense fallback={null}>
          <PaintingStudio
            onClose={() => setPaintingOpen(false)}
            onDone={(file) => {
              setPaintingOpen(false);
              actions.addImageFiles([file]);
            }}
          />
        </Suspense>
      )}
      {taggerOpen && (
        <PhotoTagger
          open={taggerOpen}
          onOpenChange={setTaggerOpen}
          images={state.media.filter((m) => m.type === 'image').map((m) => m.preview)}
          value={state.photoTags}
          onDone={(tags) => actions.setPhotoTags(tags)}
        />
      )}
      {previewOpen && (
      <Suspense fallback={null}>
      <PostPreviewSheet
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        text={state.text}
        title={state.titleText}
        media={state.media}
        file={takesFile ? state.postFile : null}
        quotedPost={quotedPost}
      />
      </Suspense>
      )}
      </>
      )}
      {isOpen && freeImagesTarget && (
        <Suspense fallback={null}>
          <FreeImagesSheet
            open
            onOpenChange={open => {
              if (open) return;
              setFreeImagesTarget(null);
              if (freeImagesTarget === 'article-cover') afterNextFrame(() => articleFreeImagesButton.current?.focus());
            }}
            initialQuery={freeImagesTarget === 'post' ? state.text : state.titleText}
            forArticleCover={freeImagesTarget === 'article-cover'}
            onPick={(file, credit) => {
              if (freeImagesTarget === 'article-cover') {
                changeArticleCover(file, credit);
                return;
              }
              actions.addImageFiles([file]);
              if (credit && !state.text.includes(credit)) actions.setText(state.text ? `${state.text}\n\n${credit}` : credit);
            }}
          />
        </Suspense>
      )}
    </>
  );

  const composeSheet = !asPage && !articleMode && !state.liveMode && !isQuoting && !isBanned && !keyboardOpen;
  // Slides to the taller height rather than jumping.
  useSheetHeightEase(composerRef, isOpen && composeSheet && mediaRoom, isOpen && composeSheet);

  const canDismiss = () => !state.isCameraModalOpen && !mediaFullscreenOpen && !freeImagesTarget;
  const closePendingRef = useRef(false);
  const handleDrawerChange = (open: boolean) => {
    if (!open && !canDismiss()) return;
    if (open || closePendingRef.current) return;
    // A frame late, so a swipe's slide-out is already running on the
    // compositor before the close re-renders the page around it.
    closePendingRef.current = true;
    afterNextFrame(() => {
      closePendingRef.current = false;
      closeKeepingDraft();
    });
  };
  const sheet = {
    content: modalContent,
    hasMedia: mediaRoom || undefined,
    comic: (comicMode && mediaRoom) || undefined,
    className: cn(
      "max-h-[90dvh] overflow-y-auto overscroll-contain",
      composeSheet && "post-compose-sheet",
      // The article writer is its own page, so it takes the full sheet.
      articleMode && "h-[92dvh] max-h-[92dvh] flex flex-col",
      // Setting up a live: one height from the first frame, so toggles,
      // the schedule and anything that loads late change what is inside
      // the sheet, never the sheet.
      !articleMode && state.liveMode && "h-[min(90dvh,46rem)]",
      state.isCameraModalOpen && "invisible pointer-events-none"
    ),
  };
  // Sending a post empties the form and closes the sheet in one go. While the
  // sheet slides away it stays as it was: emptied, it first dropped to half
  // its height in front of the reader.
  const lastSheet = useRef<typeof sheet | null>(null);
  if (isOpen) lastSheet.current = sheet;
  const shownSheet = isOpen ? sheet : lastSheet.current ?? sheet;
  useEffect(() => {
    if (isOpen) return;
    const timer = setTimeout(() => { lastSheet.current = null; }, 1000);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // A pull that is still moving down when let go closes in one motion.
  const flick = useSheetFlickClose(() => handleDrawerChange(false), canDismiss);

  // A post on its way out, or a broadcast on air, is never closed by a move
  // to another page: it finishes where it is.
  leaveRef.current = () => { if (!liveStream && !state.isPosting) closeKeepingDraft(); };

  return (
    <>
      {asPage ? (
        <ComposerPageProvider type={createType} quoting={isQuoting}>
          <ComposerActionsContext.Provider value={pageActions}>
            <Suspense fallback={null}>
              <CreatePage
                type={createType}
                onType={pickType}
                quoting={isQuoting}
                banned={isBanned}
                form={form}
                drafts={quotedPost ? [] : state.drafts}
                onOpenDrafts={() => setDraftsOpen(true)}
                onLoadDraft={loadDraftIntoComposer}
                onClose={closeKeepingDraft}
                onDone={() => { clearType(); handleClose(); }}
                devices={liveDevices}
                onDevices={setLiveDevices}
                onAir={!!liveStream || state.isPosting}
                comicLimit={comicLimit}
                scheduledLives={<Suspense fallback={null}><ScheduledLivestreams onStart={openLiveStream} /></Suspense>}
              >
                {!isBanned && modalContent}
              </CreatePage>
            </Suspense>
          </ComposerActionsContext.Provider>
        </ComposerPageProvider>
      ) : (
      <Drawer
        open={isOpen}
        onOpenChange={handleDrawerChange}
        repositionInputs={false}
        dismissible={!mediaFullscreenOpen && !freeImagesTarget}
        onRelease={flick.onRelease}
        // Slide away from wherever the finger let go, instead of vanishing.
      >
        <DrawerContent
          glass
          hideHandle
          hideClose={!articleMode && !isBanned}
          ref={composerRef}
          data-post-modal
          onTouchStart={e => {
            const target = e.target as HTMLElement;
            setupTouch.current = inSetup && !sourcesOpen && e.touches.length === 1 && e.currentTarget.contains(target) &&
              !target.closest('input,textarea,video,[role="slider"],[contenteditable],[data-no-swipe]')
              ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
          }}
          onTouchCancel={() => { setupTouch.current = null; }}
          onTouchEnd={e => {
            const start = setupTouch.current;
            setupTouch.current = null;
            if (!start || !inSetup || !e.changedTouches.length) return;
            const dx = start.x - e.changedTouches[0].clientX;
            if (dx > 64 && dx > 1.6 * Math.abs(start.y - e.changedTouches[0].clientY)) setSourcesOpen(true);
          }}
          data-has-media={shownSheet.hasMedia}
          data-comic={shownSheet.comic}
          data-no-navigate
          onPointerDown={flick.onPointerDown}
          onPointerMove={flick.onPointerMove}
          style={keyboardStyle ?? undefined}
          // The composer opens over the feed it posts into, so on desktop it
          // takes that column rather than the whole viewport — see `column` in
          // ui/drawer.
          column
          className={shownSheet.className}
        >
          <VisuallyHidden>
            <DrawerTitle>{isQuoting ? _copy("copy.6570c039b004", { defaultValue: "Quote post" }) : _copy("copy.2530702b87b0", { defaultValue: "Create a post" })}</DrawerTitle>
          </VisuallyHidden>
          {shownSheet.content}
        </DrawerContent>
      </Drawer>
      )}

      <CameraCaptureModal
        isOpen={state.isCameraModalOpen}
        onClose={actions.closeCameraCapture}
        onVideoRecorded={actions.handleCameraVideoRecorded}
        onPhotoCaptured={actions.handleCameraPhotoCaptured}
      />

      <SoundPicker
        isOpen={soundPickerOpen}
        onClose={() => setSoundPickerOpen(false)}
        // A new song keeps the levels the poster already set.
        onSelect={(sound) => selectSound(attachedSound ? { ...sound, url: withSoundMix(sound.url, soundMix(attachedSound.url)) } : sound)}
        currentSound={attachedSound}
        clipSeconds={state.media.find(m => m.type === 'video')?.duration}
      />

      {planDrawerOpen && (
        <Suspense fallback={null}>
          <CreatePlanModal
            open={planDrawerOpen}
            onOpenChange={setPlanDrawerOpen}
            onCreated={() => actions.setIsSubscribersOnly(true)}
          />
        </Suspense>
      )}
    </>
  );
}

export function PostModal(props: PostModalProps) {
  const draftScope = props.initialQuoteDraft ? `post:draft:${props.initialQuoteDraft.id}` : props.quotedPost
    ? `post:${props.lyricSongFile ? "song" : "quote"}:${props.quotedPost.tokenId}`
    : props.playlistDraftKey ? `post:playlist:${props.playlistDraftKey}`
    : props.initialText ? `post:share:${props.initialText}` : 'post:new';
  const accountKey = useAccountDraftKey(draftScope);
  return <PostModalForAccount key={accountKey ?? 'guest'} {...props} draftScope={draftScope} />;
}
