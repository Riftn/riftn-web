/**
 * Which post type the page is on.
 *
 * The type follows what is in the post: drop a video on an empty Post and the
 * page becomes Video. Picking another type puts what does not fit there (the
 * photos, the poll) to one side, and coming back brings it out again.
 */
import { useCallback, useRef, useState } from 'react';
import type { QuizDraft } from '@/lib/api/dehub';
import type { MediaFile, PollData } from '../types';
import type { usePostForm } from '../hooks/usePostForm';
import type { ExtraVideo } from '../lib/video-set';
import { OWN_MAKER, SHORT_MAX_SECONDS, type CreateType } from './types';

type Form = ReturnType<typeof usePostForm>;

/** Types that share the same attachments keep them when you switch between them. */
const SHELF: Record<CreateType, string> = {
  post: 'post', photos: 'image', comic: 'image', video: 'video', short: 'video', song: 'audio',
  poll: 'poll', quiz: 'quiz', article: 'article', live: 'cover', stage: 'cover',
  story: 'post', status: 'post', nft: 'post',
};

const blankPoll = (): PollData => ({
  question: '', options: [{ id: '1', text: '' }, { id: '2', text: '' }], duration: 24, isMultipleChoice: false,
});
const blankQuiz = (): QuizDraft => ({ topic: '', questions: [], pointsPerQuestion: 10 });

interface Modes {
  articleMode: boolean;
  setArticleMode: (on: boolean) => void;
  comicMode: boolean;
  selectComicMode: () => void;
  selectArticleMode: () => void;
}

export function typeOf(picked: CreateType | null, { state, computed }: Pick<Form, 'state' | 'computed'>, modes: Pick<Modes, 'articleMode' | 'comicMode'>): CreateType {
  if (picked && OWN_MAKER.has(picked)) return picked;
  if (modes.articleMode) return 'article';
  if (state.liveMode === 'video') return 'live';
  if (state.liveMode === 'townhall') return 'stage';
  if (modes.comicMode) return 'comic';
  if (state.quiz) return 'quiz';
  if (state.poll) return 'poll';
  if (computed.hasVideo) {
    const seconds = state.media.find((m) => m.type === 'video')?.duration ?? 0;
    return picked === 'short' && seconds < SHORT_MAX_SECONDS ? 'short' : 'video';
  }
  if (computed.hasAudio) return 'song';
  // With a file on it the photo is its cover, and the post stays a post.
  if (computed.hasImage) return state.postFile ? 'post' : 'photos';
  return picked === 'photos' || picked === 'video' || picked === 'short' || picked === 'song' ? picked : 'post';
}

export function useCreateType(form: Form, modes: Modes) {
  const [picked, setPicked] = useState<CreateType | null>(null);
  const shelf = useRef<{ media: Record<string, MediaFile[]>; extras: ExtraVideo[]; poll: PollData | null; quiz: QuizDraft | null }>({ media: {}, extras: [], poll: null, quiz: null });
  const type = typeOf(picked, form, modes);

  const select = useCallback((next: CreateType) => {
    if (next === type) { setPicked(next); return; }
    const { state, actions } = form;
    const from = SHELF[type];
    const to = SHELF[next];
    setPicked(next);
    // A maker of its own takes over the page; the post waits as it is.
    if (OWN_MAKER.has(next)) return;
    if (from !== to) {
      if (from === 'video') shelf.current.extras = actions.swapExtraVideos([]);
      if (state.media.length) shelf.current.media[from] = state.media;
      actions.setMedia(shelf.current.media[to] ?? []);
      delete shelf.current.media[to];
      if (to === 'video') { actions.swapExtraVideos(shelf.current.extras); shelf.current.extras = []; }
      if (state.poll) { shelf.current.poll = state.poll; actions.setPoll(null); }
      if (state.quiz) { shelf.current.quiz = state.quiz; actions.setQuiz(null); }
    }
    if (next === 'comic') { modes.selectComicMode(); return; }
    if (next === 'article') { modes.selectArticleMode(); return; }
    modes.setArticleMode(false);
    actions.setPostLayout(null);
    actions.setLiveMode(next === 'live' ? 'video' : next === 'stage' ? 'townhall' : null);
    // Live and Stage carry their own title line.
    actions.setShowTitle(next === 'live' || next === 'stage');
    if (next === 'poll') { actions.setPoll(shelf.current.poll ?? blankPoll()); shelf.current.poll = null; }
    if (next === 'quiz') { actions.setQuiz(shelf.current.quiz ?? blankQuiz()); shelf.current.quiz = null; }
  }, [form, modes, type]);

  /** The post went out, or the composer was emptied: nothing is waiting any more. */
  const clear = useCallback(() => {
    shelf.current = { media: {}, extras: [], poll: null, quiz: null };
    setPicked(null);
  }, []);

  return { type, select, clear };
}
