import { create } from 'zustand';
import { galleryIndex } from '@/lib/media-presentation';
import type { ShelfEntry } from '@/lib/api/dehub/stories';

/**
 * Who is being watched in the story viewer, whether the creator is open, and
 * the moment being shared right now (its tile shows the upload filling).
 * The viewer and creator mount on first use (StoriesHost in AppLayout).
 */
export interface PendingMoment {
  key: string;
  preview: string;
  progress: number;
  state: 'uploading' | 'processing' | 'failed';
  error?: string;
  retry?: () => void;
}

export interface StoryRemixSource {
  id: string;
  name: string;
}

export interface ParkedViewer {
  /** The history entry the post was opened from: Back to it shows the viewer again. */
  origin: string;
  /** The post page open over the viewer. */
  path: string;
  wallet: string | null;
  /** Set once the post page is up, so the origin entry reads as a return. */
  away?: boolean;
}

interface StoriesState {
  /** The viewer is open but hidden under a post opened from it (see StoriesHost). */
  parked: ParkedViewer | null;
  mounted: boolean;
  viewer: { entries: ShelfEntry[]; author: number; item: number; openComments: boolean; from?: DOMRect | null } | null;
  creator: { remixSource?: StoryRemixSource; postTokenId?: number; postImageIndex?: number; photo?: File; /** How long it runs, when it is a video. */ seconds?: number } | null;
  pending: PendingMoment | null;
  openViewer: (entries: ShelfEntry[], author: number, opts?: { item?: number; openComments?: boolean; from?: DOMRect | null }) => void;
  closeViewer: () => void;
  parkViewer: (parked: ParkedViewer) => void;
  openCreator: (remixSource?: StoryRemixSource) => void;
  /**
   * "Share to Moment": the creator opens on one of your own posts. A photo
   * post with several pictures uses the one its card is swiped to.
   */
  openPostMoment: (postTokenId: number, postImageIndex?: number) => void;
  /** The creator opens on a picture made somewhere else in the app. */
  openPhotoMoment: (photo: File, seconds?: number) => void;
  closeCreator: () => void;
  setPending: (pending: PendingMoment | null | ((p: PendingMoment | null) => PendingMoment | null)) => void;
}

export const useStoriesStore = create<StoriesState>((set) => ({
  mounted: false,
  parked: null,
  viewer: null,
  creator: null,
  pending: null,
  openViewer: (entries, author, opts = {}) =>
    set({ mounted: true, parked: null, viewer: { entries, author, item: opts.item ?? -1, openComments: opts.openComments ?? false, from: opts.from ?? null } }),
  closeViewer: () => set({ viewer: null, parked: null }),
  parkViewer: (parked) => set((s) => (s.viewer ? { parked } : {})),
  // From the post page over a hidden viewer: that viewer is done with.
  openCreator: (remixSource) => set((s) => ({ mounted: true, parked: null, creator: { remixSource }, ...(s.parked ? { viewer: null } : {}) })),
  openPostMoment: (postTokenId, postImageIndex = galleryIndex(String(postTokenId))) =>
    set({ mounted: true, parked: null, viewer: null, creator: { postTokenId, postImageIndex } }),
  openPhotoMoment: (photo, seconds) => set({ mounted: true, parked: null, viewer: null, creator: { photo, seconds } }),
  closeCreator: () => set({ creator: null }),
  setPending: (pending) => set((s) => ({ pending: typeof pending === 'function' ? pending(s.pending) : pending })),
}));
