import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRequestCommentScroll } from '@/components/app/features/useRequestCommentScroll';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThreadedComments, type ThreadedCommentsProps } from '@/components/app/comments/ThreadedComments';
import type { ThreadedComment } from '@/lib/comment-threads';

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'es' }, t: (key: string) => key }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: '0xviewer', openLoginModal: vi.fn() }) }));
vi.mock('@/hooks/use-draft-state', async () => {
  const { useState } = await import('react');
  return { useDraftState: (_key: string, initial: unknown) => {
    const [value, set] = useState(initial);
    return [value, Object.assign(set, { complete: (_sent: unknown, next: unknown) => { set(next); return true; } })];
  } };
});
vi.mock('@/hooks/use-mention', () => ({ useMention: () => ({ isOpen: false, handleInput: vi.fn() }) }));
vi.mock('@/hooks/use-reaction-tray', () => ({ useReactionTray: () => ({ open: false, areaProps: {}, buttonProps: {} }) }));
vi.mock('@/components/ui/cut-icons/create-cut-icon', () => ({ createCutIcon: () => () => null }));
vi.mock('@/components/app/BadgedName', () => ({ BadgedName: ({ children }: any) => <span>{children}</span> }));
vi.mock('@/components/app/NewMemberChip', () => ({ NewMemberChip: () => null }));
vi.mock('@/components/app/TranslatableText', () => ({ TranslatableText: ({ text }: any) => <p>{text}</p> }));
vi.mock('@/components/app/cards/ReactionPicker', () => ({ ReactionPicker: () => null }));
vi.mock('@/components/app/cards/ReactionEmoji', () => ({ ReactionEmoji: () => null }));
vi.mock('@/components/app/mentions', () => ({ UserMentionDropdown: () => null }));
vi.mock('@/lib/media-url', () => ({ buildAvatarUrl: () => null }));
vi.mock('@/lib/feed-utils', () => ({ formatTimeAgo: () => 'now' }));
vi.mock('@/components/app/cards/CommentsSection', async () => {
  const { createContext } = await import('react');
  return {
    PostCommentRow: ({ comment }: { comment: { id: string; text: string } }) => <p data-comment-id={comment.id}>{comment.text}</p>,
    CommentCreatorContext: createContext(null),
  };
});
vi.mock('@/components/app/cards/CommentLikersDrawer', () => ({ CommentLikersDrawer: () => null }));
vi.mock('@/components/app/chat/EmojiGifPicker', () => ({ EmojiGifPicker: () => null }));
vi.mock('@/components/app/audio/VoiceStripPlayer', () => ({ VoiceStripPlayer: () => null }));
vi.mock('@/lib/comment-threads', () => ({ countThreadComments: (threads: any[] | undefined) => threads?.reduce((sum, thread) => sum + 1 + thread.replies.length, 0) ?? 0 }));

const { invoke, reveal } = vi.hoisted(() => ({ invoke: vi.fn(), reveal: vi.fn() }));
vi.mock('@/lib/focus-scroll', () => ({ bringIntoView: reveal }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/i18n', () => ({ SUPPORTED_LANGUAGES: [{ code: 'en', nativeName: 'English' }, { code: 'es', nativeName: 'Español' }, { code: 'fr', nativeName: 'Français' }] }));
afterEach(() => { cleanup(); localStorage.removeItem('riftn.chat.translateTo'); localStorage.removeItem('riftn.requests.translateTo'); invoke.mockReset(); });
const base: ThreadedCommentsProps<ThreadedComment> = {
  draftScope: 'test', threads: undefined, isLoading: false, isError: true, isFetching: false,
  onRetry: vi.fn(), entityAuthorAddress: '0xauthor', busy: false, submitting: false,
  onSubmit: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(), onReact: vi.fn(),
  labels: { addComment: 'Add a comment', writeReply: 'Reply', reply: 'Reply', replyingTo: name => name,
    edited: 'Edited', empty: 'No comments yet', showMoreReplies: () => 'More' },
};

describe('Requests comment links', () => {
  const comment: ThreadedComment = { id: 'target', wallet_address: '0xauthor', username: 'author', avatar: null,
    content: 'Linked comment', created_at: '2026-10-28T00:00:00Z', parent_id: null, updated_at: null,
    reactionCounts: {}, likes: 0, dislikes: 0, myReaction: null };

  function Board({ link, open = true, loading = false }: { link: string; open?: boolean; loading?: boolean }) {
    const scrollToComment = useRequestCommentScroll(link, comment.id);
    return open ? <ThreadedComments key={link} {...base} isError={false} focusCommentId={comment.id} scrollToComment={scrollToComment}
      threads={loading ? undefined : [{ comment, replies: [] }]} isLoading={loading} /> : null;
  }

  afterEach(() => { vi.unstubAllGlobals(); reveal.mockClear(); });

  it('leaves the reader in place when a linked row loads after a wheel event', () => {
    vi.stubGlobal('CSS', { escape: (id: string) => id });
    const view = render(<Board link="first" loading />);
    fireEvent.wheel(window);
    view.rerender(<Board link="first" />);
    expect(screen.getByText('Linked comment')).toBeVisible();
    expect(reveal).not.toHaveBeenCalled();
  });

  it('scrolls once on arrival and again only on a fresh link', () => {
    vi.stubGlobal('CSS', { escape: (id: string) => id });
    const view = render(<Board link="first" />);
    expect(reveal).toHaveBeenCalledWith(screen.getByText('Linked comment'));
    view.rerender(<Board link="first" open={false} />);
    view.rerender(<Board link="first" />);
    expect(reveal).toHaveBeenCalledOnce();
    view.rerender(<Board link="second" />);
    expect(reveal).toHaveBeenCalledTimes(2);
  });
});

describe('discussion read failures', () => {
  it('offers retry instead of claiming a failed read is empty, and keeps the draft', () => {
    const retry = vi.fn();
    const props = { ...base, onRetry: retry };
    const view = render(<ThreadedComments {...props} />);
    expect(screen.getByRole('alert')).toHaveTextContent('comments.loadFailed');
    expect(screen.queryByText('No comments yet')).toBeNull();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'My unsent reply' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(retry).toHaveBeenCalledOnce();
    view.rerender(<ThreadedComments {...props} isFetching />);
    expect(screen.getByRole('button', { name: 'common.loading' })).toBeDisabled();
    expect(screen.getByRole('textbox')).toHaveValue('My unsent reply');
    view.rerender(<ThreadedComments {...props} threads={[]} isError={false} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('No comments yet')).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveValue('My unsent reply');
  });

  it('keeps cached comments visible when a refresh fails', () => {
    const comment: ThreadedComment = { id: 'cached', wallet_address: '0xauthor', username: 'author', avatar: null,
      content: 'Previously loaded comment', created_at: '2026-10-28T00:00:00Z', parent_id: null, updated_at: null,
      reactionCounts: {}, likes: 0, dislikes: 0, myReaction: null };
    render(<ThreadedComments {...base} threads={[{ comment, replies: [] }]} />);
    expect(screen.getByText('Previously loaded comment')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('comments.loadFailed');
    expect(screen.queryByText('No comments yet')).toBeNull();
  });
});

describe('request comment translation', () => {
  it('translates to English by default, keeps the chosen language, and Undo puts the typing back', async () => {
    invoke.mockResolvedValue({ data: { translatedText: 'Bonjour' } });
    render(<ThreadedComments {...base} translateDraft />);
    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: 'Hello' } });
    const language = screen.getByRole('combobox');
    expect(language).toHaveValue('en');
    fireEvent.change(language, { target: { value: 'fr' } });
    fireEvent.click(screen.getByRole('button', { name: 'comments.translate' }));
    await waitFor(() => expect(field).toHaveValue('Bonjour'));
    expect(invoke).toHaveBeenCalledWith('translate-text', { body: { text: 'Hello', targetLang: 'fr' } });
    expect(localStorage.getItem('riftn.requests.translateTo')).toBe('fr');
    expect(base.onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'common.undo' }));
    expect(field).toHaveValue('Hello');
  });

  it('retains newer typing when a translation returns late', async () => {
    let finish!: (response: unknown) => void;
    invoke.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<ThreadedComments {...base} translateDraft />);
    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'comments.translate' }));
    fireEvent.change(field, { target: { value: 'Hello again' } });
    await act(async () => finish({ data: { translatedText: 'Hola' } }));
    expect(field).toHaveValue('Hello again');
    expect(base.onSubmit).not.toHaveBeenCalled();
  });
});

describe('several screenshots in one reply', () => {
  it('pastes several photos, sends the first with the text and the rest as replies under it', async () => {
    const saved = { id: 'new-comment', parent_id: null };
    const onSubmit = vi.fn().mockResolvedValueOnce(saved).mockResolvedValue({ id: 'extra' });
    let n = 0;
    const upload = vi.fn(async () => `https://cdn/shot-${++n}.png`);
    const createObjectURL = vi.fn(() => 'blob:preview');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    render(<ThreadedComments {...base} isError={false} threads={[]} onSubmit={onSubmit} media={{ upload }} maxImages={6} maxLength={5000} />);
    const box = screen.getByRole('textbox');
    expect(box).toHaveAttribute('maxLength', '5000');
    const shots = [1, 2, 3].map((i) => new File(['x'], `shot-${i}.png`, { type: 'image/png' }));
    fireEvent.paste(box, { clipboardData: { files: shots } });
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(document.querySelectorAll('[data-comment-extra-photo]')).toHaveLength(2));
    fireEvent.change(box, { target: { value: 'Here are the screens' } });
    await act(async () => { fireEvent.submit(box.closest('form')!); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(3));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ content: 'Here are the screens', parent: null, media: { url: 'https://cdn/shot-1.png', type: 'image' } });
    expect(onSubmit.mock.calls[1][0]).toMatchObject({ content: '', parent: saved, media: { url: 'https://cdn/shot-2.png' } });
    expect(onSubmit.mock.calls[2][0]).toMatchObject({ content: '', parent: saved, media: { url: 'https://cdn/shot-3.png' } });
  });

  it('keeps one attachment where a surface takes one', async () => {
    const upload = vi.fn(async () => 'https://cdn/one.png');
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() });
    render(<ThreadedComments {...base} isError={false} threads={[]} media={{ upload }} />);
    const box = screen.getByRole('textbox');
    expect(box).toHaveAttribute('maxLength', '500');
    const shots = [1, 2].map((i) => new File(['x'], `shot-${i}.png`, { type: 'image/png' }));
    fireEvent.paste(box, { clipboardData: { files: shots } });
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(document.querySelectorAll('[data-comment-extra-photo]')).toHaveLength(0);
  });
});
