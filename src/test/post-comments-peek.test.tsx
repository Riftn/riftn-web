import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/* A phone post shows one row for its comments; the list opens in a drawer. */
const state = vi.hoisted(() => ({
  items: [] as Record<string, unknown>[], focus: undefined as string | undefined,
  entryIds: new Set<string>(), threadLoading: false,
}));
vi.mock('@/lib/api/dehub', () => ({ getNFTCommentPage: async () => ({ items: state.items, hasMore: false }) }));
vi.mock('@/lib/comment-mapper', () => ({ mapApiComment: (c: unknown) => c }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: undefined }) }));
vi.mock('@/hooks/use-author-thread', () => ({ useAuthorThread: () => ({ entryIds: state.entryIds, isLoading: state.threadLoading }) }));
vi.mock('@/lib/comment-count-store', () => ({ useCommentCount: (_: string, known: number) => known }));
vi.mock('@/lib/focus-comment', () => ({ useFocusComment: () => state.focus }));

import { PostCommentsPeek } from '@/components/app/post-stage/PostCommentsPeek';

const comment = (id: string, text: string, more = {}) => ({ id, text, username: 'mia', displayName: 'Mia', ...more });
async function show(props: Partial<Parameters<typeof PostCommentsPeek>[0]> = {}) {
  const onOpen = vi.fn();
  const ui = (extra = {}) => (
    <QueryClientProvider client={client}>
      <PostCommentsPeek tokenId="7" knownCount={3} openNow={false} onOpen={onOpen} {...props} {...extra} />
    </QueryClientProvider>
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(ui());
  await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
  return { onOpen, view, again: (extra: object) => view.rerender(ui(extra)) };
}

describe('PostCommentsPeek', () => {
  beforeEach(() => { state.items = []; state.focus = undefined; state.entryIds = new Set(); state.threadLoading = false; });

  it('shows the first written comment, not a hidden one or part of the author\'s thread', async () => {
    state.entryIds = new Set(['1']);
    state.items = [comment('1', 'my thread'), comment('2', '  '), comment('3', 'gone', { hiddenByCreator: true }), comment('4', 'Lovely snow')];
    const { onOpen } = await show();
    expect(screen.getByText('Lovely snow')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button'));
    // The drawer reads its argument as a comment to go to: never the click itself.
    expect(onOpen).toHaveBeenCalledExactlyOnceWith();
  });

  it('asks for the first comment when there is none, and goes away when comments are off', async () => {
    const { view, again } = await show({ knownCount: 0 });
    expect(screen.getByRole('button')).toHaveTextContent('Add a comment...');
    expect(screen.getByRole('button')).not.toHaveTextContent('0');
    again({ disabled: true });
    expect(view.container).toBeEmptyDOMElement();
  });

  it('opens once for a link to a comment, and stays shut for one of the author\'s own thread', async () => {
    state.focus = '4';
    const { onOpen, again } = await show({ openNow: true });
    again({ knownCount: 4 });
    expect(onOpen).toHaveBeenCalledTimes(1);
    state.entryIds = new Set(['4']);
    const own = await show({ openNow: true });
    expect(own.onOpen).not.toHaveBeenCalled();
  });
});
