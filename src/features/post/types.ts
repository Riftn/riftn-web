import type { ExtraVideo } from './lib/video-set';
import type { PostVideoEdits } from './lib/video-edits';
import type { ComicBorder } from '@/lib/comic-borders';
import type { PostQuotaStatus } from '@/lib/api/dehub';
import type { PostVisibility, QuotePolicy, ReplyPolicy } from '@/lib/api/dehub/types';
import type { ListAudience } from '@/lib/post-lists';
import type { FilterSettings, CropSettings } from './types/filters';
import type { StudioEdits } from './lib/studioPaint';

export interface AudioFile {
  blob: Blob;
  url: string;
  duration: number;
  trimStart?: number;
  trimEnd?: number;
  originalDuration?: number;
}

export interface LinkPreviewData {
  url: string;
  title: string;
  description: string;
  image: string | null;
  siteName: string;
}

export interface CoverTest {
  /** Covers B and C; a gap is one not added. */
  covers: Array<Blob | undefined>;
  title: string;
  hours: number;
  /** The first covers were filled in, or picked by hand. */
  touched?: boolean;
}

export interface MediaFile {
  file: File;
  preview: string;
  type: 'image' | 'video' | 'audio';
  duration?: number;
  audio?: AudioFile;
  isMusicVideo?: boolean;
  /** Display URL for thumbnail (blob URL or external) */
  thumbnail?: string;
  /** Blob for uploading thumbnail to backend */
  thumbnailBlob?: Blob;
  /** Whether the thumbnail was auto-generated (vs custom uploaded) */
  isAutoThumbnail?: boolean;
  filterSettings?: FilterSettings;
  filterPresetId?: string;
  cropSettings?: CropSettings;
  trimStart?: number;
  trimEnd?: number;
  /** Video: mirror, quarter turn, look and adjust dials, baked by the server. */
  videoEdits?: PostVideoEdits;
  /** Video: the other covers and title to try on it (CoverTitleTest). */
  coverTest?: CoverTest;
  /** Video post: deletes itself this many seconds after it goes up. */
  destructSeconds?: number | null;
  /** Video with its sound taken off: `file` is the silent copy, this is what brings it back. */
  soundOriginal?: File;
  /** The silent copy is being made; posting waits for it. */
  soundPending?: boolean;
  /** Alt text: what the image or video shows, for people who cannot see it. */
  description?: string;
  /** Comic page caption, shown to everyone on the card. */
  caption?: string;
  /** The photo before any studio edit, so the edits stay changeable. */
  studioOriginal?: File;
  /** The studio settings `file` was baked from. */
  studioEdits?: StudioEdits;
}

/**
 * PPV / bounty pricing currency. USD and DHB are the EVM options; the SPL
 * symbols are only selectable while the post's chain is Solana, where DHB
 * does not exist.
 */
export type Currency = 'USD' | 'DHB' | 'SOL' | 'USDC' | 'USDT';

export interface PollOption {
  id: string;
  text: string;
}

export interface PollData {
  question: string;
  options: PollOption[];
  duration: number; // hours: 24, 72, 168
  isMultipleChoice?: boolean;
}

export type LiveMode = 'video' | 'townhall' | null;

export interface PostFormState {
  text: string;
  media: MediaFile[];
  /** Videos two to four of a video carousel (lib/video-set). */
  extraVideos: ExtraVideo[];
  /** Gate this post behind the creator's own subscription plans. */
  isSubscribersOnly: boolean;
  isPPV: boolean;
  ppvAmount: string;
  ppvPreviewSeconds: string;
  canConfigurePpvPreview: boolean;
  ppvCurrency: Currency;
  isWatch2Earn: boolean;
  w2eViews: string;
  w2eComments: string;
  w2eLikes: string;
  w2eFollows: string;
  w2eTotal: string;
  w2eCurrency: Currency;
  isTokenGated: boolean;
  tokenContract: string;
  tokenSymbol: string;
  tokenAmount: string;
  liveMode: LiveMode;
  poll: PollData | null;
  /** A file from My Files the post hands out, free or for tokens. */
  postFile: import('@/lib/api/dehub/post-files').PostFileDraft | null;
  /** Create Post > Quiz (riftn-backend src/quiz). */
  quiz: import('@/lib/api/dehub').QuizDraft | null;
  /** The song's own words (riftn-backend src/post-lyrics). */
  lyrics: string;
  /** People tagged on the photos. */
  photoTags: import('@/lib/api/dehub').PhotoTag[];
  /** The content warning being written; null when the post has none. */
  contentWarning: string | null;
  /** The poster closed the market card, so the post carries none. */
  hideAssetCards: boolean;
  /** The links whose preview card the poster closed, so the post shows none for them. */
  hiddenLinkPreviews: string[];
  /** Who may quote the post. */
  quotePolicy: import('@/lib/api/dehub/types').QuotePolicy;
  /** Who may reply to the post. */
  replyPolicy: import('@/lib/api/dehub/types').ReplyPolicy;
  /** How others may reuse the post. Starts at the account's default license. */
  license: import('@/lib/post-license').PostLicense;
  /** Who may stitch a video post; null follows the account setting. */
  stitchPolicy: import('@/lib/remix-links').RemixPolicy | null;
  /** Who may see the post. Fixed once it is posted. */
  visibility: import('@/lib/api/dehub/types').PostVisibility;
  listAudience: ListAudience;
  shareGroups: string[];
  isEnhancing: boolean;
  /** Set while the draft is a translation from the AI menu, so it can be undone. */
  translatedDraft: { original: string; translated: string; from: string | null } | null;
  isPosting: boolean;
  uploadProgress: number; // 0–100 stage-based progress
  /** The mint is waiting on a wallet that has not answered yet. */
  mintAwaitingWallet: boolean;
  /** 'comic' posts the photos as collector cards. */
  postLayout: 'comic' | null;
  /** The comic's border preset; null is the theme's own foil. */
  comicBorder: ComicBorder | null;
}

export interface PostFormActions {
  setText: React.Dispatch<React.SetStateAction<string>>;
  setMedia: React.Dispatch<React.SetStateAction<MediaFile[]>>;
  setIsSubscribersOnly: (value: boolean) => void;
  setIsPPV: (value: boolean) => void;
  setPpvAmount: (value: string) => void;
  setPpvPreviewSeconds: (value: string) => void;
  setPpvCurrency: (value: Currency) => void;
  setIsWatch2Earn: (value: boolean) => void;
  setW2eViews: (value: string) => void;
  setW2eComments: (value: string) => void;
  setW2eLikes: (value: string) => void;
  setW2eFollows: (value: string) => void;
  setW2eTotal: (value: string) => void;
  setW2eCurrency: (value: Currency) => void;
  setIsTokenGated: (value: boolean) => void;
  setTokenContract: (value: string) => void;
  setTokenSymbol: (value: string) => void;
  setTokenAmount: (value: string) => void;
  setLiveMode: (value: LiveMode) => void;
  setPoll: import('@/hooks/use-draft-state').DraftSetter<PollData | null>;
  setPostFile: import('@/hooks/use-draft-state').DraftSetter<import('@/lib/api/dehub/post-files').PostFileDraft | null>;
  setQuiz: (quiz: import('@/lib/api/dehub').QuizDraft | null) => void;
  setLyrics: (lyrics: string) => void;
  setPhotoTags: (tags: import('@/lib/api/dehub').PhotoTag[]) => void;
  setContentWarning: (value: string | null) => void;
  setComicBorder: (border: ComicBorder | null) => void;
  setHideAssetCards: (value: boolean) => void;
  setHiddenLinkPreviews: (value: string[]) => void;
  setQuotePolicy: (value: import('@/lib/api/dehub/types').QuotePolicy) => void;
  setLicense: (value: import('@/lib/post-license').PostLicense) => void;
  setStitchPolicy: (value: import('@/lib/remix-links').RemixPolicy | null) => void;
  setReplyPolicy: (value: import('@/lib/api/dehub/types').ReplyPolicy) => void;
  setVisibility: (value: import('@/lib/api/dehub/types').PostVisibility) => void;
  setListAudience: (value: ListAudience) => void;
  setShareGroups: (ids: string[]) => void;
  handleImageSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Add image files to the post (a painting from the Painting canvas, say). */
  addImageFiles: (files: File[]) => void;
  handleVideoSelect: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleAudioSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleFileDrop: (files: FileList) => void;
  removeMedia: (index: number) => void;
  moveMedia: (from: number, to: number) => void;
  addAudioToMedia: (index: number, audio: AudioFile) => void;
  removeAudioFromMedia: (index: number) => void;
  toggleMusicVideo: (index: number) => void;
  addThumbnailToMedia: (index: number, thumbnailUrl: string) => Promise<void>;
  removeThumbnailFromMedia: (index: number) => void;
  applyFilterToMedia: (index: number, settings: FilterSettings, presetId?: string) => void;
  clearFilterFromMedia: (index: number) => void;
  applyCropToMedia: (index: number, settings: CropSettings) => void;
  clearCropFromMedia: (index: number) => void;
  applyTrimToMedia: (index: number, trimStart: number, trimEnd: number) => void;
  replaceImageFile: (index: number, file: File, studio?: { original: File; edits: StudioEdits }) => void;
  /** Swaps the attached video for another file. */
  replaceVideoFile: (file: File) => Promise<void>;
  addExtraVideo: (file: File) => void;
  /** Puts another set of extra videos in place and hands back the ones that were there. */
  swapExtraVideos: (next: ExtraVideo[]) => ExtraVideo[];
  removeExtraVideo: (index: number) => void;
  moveExtraVideo: (index: number, step: -1 | 1) => void;
  /** Merges fields into one attached item (video edits, post timer). */
  updateMediaItem: (index: number, patch: Partial<MediaFile>) => void;
  /** Alt text for one attached image or video; blank clears it. */
  setMediaDescription: (index: number, description: string) => void;
  /** Comic page caption for one image; blank clears it. */
  setMediaCaption: (index: number, caption: string) => void;
  setPostLayout: (layout: 'comic' | null) => void;
  /** Adds comic pages, shrinking big art first. */
  addComicPages: (files: File[]) => Promise<void>;
  handleEnhanceWithAI: (mode?: 'spellcheck' | 'grammar' | 'style' | 'expand', style?: string) => Promise<void>;
  /** AI menu > Translate: turn the draft into another language. */
  handleTranslateDraft: (lang: string) => Promise<void>;
  undoTranslateDraft: () => void;
  insertFormatting: (format: 'bold' | 'italic' | 'mention') => void;
  handlePost: (extra?: { privateLive?: { askNote: boolean }; allowLyricSongs?: boolean; lyricSong?: boolean; soundtrackTag?: string; articleBody?: string; articleImage?: File; socialImage?: File }) => void | Promise<void>;
  /** Give up on the wallet and publish the post off-chain. */
  abandonMint: () => void;
  resetForm: () => void;
  markCategorySaved: () => void;
}

export interface PostFormComputed {
  hasVideo: boolean;
  hasImage: boolean;
  hasAudio: boolean;
  /** Music or a music video: its words can be added. */
  takesLyrics: boolean;
  isShort: boolean;
  destinations: string[];
  canPost: boolean;
  /** Composer has something to publish. */
  hasContent: boolean;
  /** e.g. "17 DHB" — null while unpriced, or when minting costs nothing. */
  mintFeeLabel: string | null;
  mintPaysStorage: boolean;
  /** Bounty locks tokens through the mint, so minting cannot be turned off. */
  mintRequired: boolean;
  /** Today’s free posting allowance and what is left of it. Null when unread. */
  postQuota: PostQuotaStatus | null;
}

/**
 * The stream a live post's mint provisioned, on its way to the broadcaster.
 *
 * `mintPost` creates the stream alongside the post and returns these in the
 * same response, so nothing has to be asked for twice or polled for. Shaped to
 * match GoLiveModal's own streamData exactly — it is handed straight in.
 */
export interface LiveStreamHandoff {
  tokenId: string;
  streamKey: string;
  ingestUrl: string;
  playbackUrl: string;
  streamId: string;
  hlsUrl?: string;
  playbackId?: string;
  provider?: string;
  /** Picked in the composer. Present means go on air at once; a scheduled
   *  stream started later has none, so the sheet asks first. */
  devices?: LiveDevices;
  /** The screen picked when Go live was pressed: the browser only opens its picker from that press. */
  screen?: MediaStream | null;
  /** A minted live: its replay is kept whole. */
  whole?: boolean;
}

export type CameraSide = 'front' | 'back';

/** What a phone or browser livestream goes on air with. */
export interface LiveDevices {
  camera: boolean;
  mic: boolean;
  /** Computers only, and in place of the camera. */
  screen?: boolean;
  /** Which phone camera opens the live. Unset means the front one. */
  side?: CameraSide;
}

/**
 * Everything a saved draft carries besides its text and media flags.
 *
 * Before this existed a draft was text plus three booleans, so a poll, a
 * schedule, a price or a category all survived until the moment the draft was
 * reopened and then quietly weren't there. Every field is optional: drafts
 * written before a setting existed (and drafts written by mobile) simply fall
 * back to the composer's default for it.
 */
export interface DraftPayload {
  quotedTokenId?: number;
  titleText?: string;
  showTitle?: boolean;
  selectedCategory?: string;
  isMature?: boolean;
  isForKids?: boolean;
  isSubscribersOnly?: boolean;
  isPPV?: boolean;
  ppvAmount?: string;
  ppvPreviewSeconds?: string;
  ppvCurrency?: Currency;
  isWatch2Earn?: boolean;
  w2eViews?: string;
  w2eComments?: string;
  w2eLikes?: string;
  w2eFollows?: string;
  w2eTotal?: string;
  w2eCurrency?: Currency;
  isTokenGated?: boolean;
  tokenContract?: string;
  tokenSymbol?: string;
  tokenAmount?: string;
  poll?: PollData | null;
  postFile?: import('@/lib/api/dehub/post-files').PostFileDraft | null;
  /** ISO string — a Date does not survive JSON. */
  scheduledDate?: string | null;
  chainId?: number;
  shopLinks?: unknown[];
  shopListingIds?: string[];
  // Who may see, quote and reply, and the content warning. A draft without
  // them must not reopen as a public post.
  visibility?: PostVisibility;
  listAudience?: ListAudience;
  shareGroups?: string[];
  contentWarning?: string | null;
  quotePolicy?: QuotePolicy;
  replyPolicy?: ReplyPolicy;
  /** The license picked for this post; absent follows the account default. */
  license?: import('@/lib/post-license').PostLicense;
}
