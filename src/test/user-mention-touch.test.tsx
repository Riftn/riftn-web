import { useRef, useState } from 'react';
import { useEditMention } from '@/components/app/modals/useEditMention';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserMentionDropdown } from '@/components/app/mentions/UserMentionDropdown';

const { apiCallMock, communityRows } = vi.hoisted(() => ({ apiCallMock: vi.fn(), communityRows: { current: [] as unknown[] } }));

// The community lookup: a chain that ends in the rows the test sets.
vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'or', 'order']) chain[m] = () => chain;
  chain.limit = () => Promise.resolve({ data: communityRows.current, error: null });
  return { supabase: { from: () => chain } };
});

vi.mock('@/lib/api/dehub/core', () => ({ apiCall: apiCallMock }));
vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <>{children}</> : null,
  DrawerContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DrawerHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DrawerTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
}));
vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AvatarFallback: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  AvatarImage: () => null,
}));
vi.mock('@/components/app/VerifiedBadge', () => ({ VerifiedBadge: () => null }));
vi.mock('@/components/app/AppState', () => ({ AppState: () => null }));
vi.mock('@/lib/media-url', () => ({ buildAvatarUrl: () => null, storageImage: (u: string) => u }));
vi.mock('@/lib/assistant', () => ({
  ASSISTANT_AVATAR: '',
  ASSISTANT_USERNAME: 'assistant',
  isAssistantAddress: () => false,
}));

describe('user mention touch selection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    apiCallMock.mockResolvedValue({
      result: [{ username: 'alice', displayName: 'Alice', address: '0xalice' }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    communityRows.current = [];
  });

  it('lets a swipe pass without selecting and accepts a completed tap', async () => {
    const onSelect = vi.fn();
    // The row now carries a badge: it links to the glossary and resolves
    // through a cached query, so the dropdown needs router and query context
    // the way every other list that draws one does.
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <UserMentionDropdown
            query="ali"
            isOpen
            position={{ top: 0, left: 0 }}
            selectedIndex={0}
            onSelectedIndexChange={vi.fn()}
            onSelect={onSelect}
            onClose={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    const row = screen.getByRole('button', { name: 'Mention @alice' });
    fireEvent.touchStart(row);
    fireEvent.touchMove(row);
    fireEvent.touchCancel(row);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(row, { detail: 1 });

    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ username: 'alice' }));
  });

  it('puts Build ahead of @build and selects the page with Enter', async () => {
    apiCallMock.mockResolvedValue({ result: [{ username: 'build', displayName: 'Build', address: '0xbuild' }] });
    const onSelect = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <UserMentionDropdown query="build" isOpen position={{ top: 0, left: 0 }}
            selectedIndex={0} onSelectedIndexChange={vi.fn()} onSelect={onSelect} onClose={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(screen.getByRole('button', { name: 'Mention @build' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ kind: 'page', insertText: 'https://riftn.com/build' }));
  });

  it('keeps community and page links selectable', async () => {
    communityRows.current = [
      { id: 'c1', name: 'Leaders Club', slug: 'leaders', avatar_url: null, member_count: 42, is_private: false, kind: 'community' },
      { id: 'c2', name: 'Lead group', slug: 'leadgroup', avatar_url: null, member_count: 3, is_private: false, kind: 'group' },
    ];
    const onSelect = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <UserMentionDropdown
            query="lead"
            isOpen
            position={{ top: 0, left: 0 }}
            selectedIndex={0}
            onSelectedIndexChange={vi.fn()}
            onSelect={onSelect}
            onClose={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    // Groups are private chats and never offered.
    expect(screen.queryByRole('button', { name: 'Link Lead group' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Link Leaders Club' }));
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({
      kind: 'community',
      insertText: 'https://riftn.com/app/communities/leaders',
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Link Leaderboard' }));
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({
      kind: 'page',
      insertText: 'https://riftn.com/app/leaderboard',
    }));
  });

  it.each(['title', 'description'])('inserts the selected handle inside an existing post %s', async field => {
    apiCallMock.mockResolvedValue({
      result: [{ username: 'river', displayName: 'Morgan', address: '0xriver' }],
    });
    function EditField() {
      const [text, setText] = useState('Hi , welcome!');
      const title = useRef<HTMLInputElement>(null);
      const description = useRef<HTMLTextAreaElement>(null);
      const { picker, ...events } = useEditMention(field === 'title' ? title : description, setText, true);
      return <>
        {field === 'title'
          ? <input ref={title} value={text} {...events} />
          : <textarea ref={description} value={text} {...events} />}
        {picker}
      </>;
    }
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><EditField /></MemoryRouter>
      </QueryClientProvider>,
    );
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Hi @mor, welcome!', selectionStart: 7, selectionEnd: 7 } });
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    const row = screen.getByRole('button', { name: 'Mention @river' });
    if (field === 'title') fireEvent.click(row);
    else fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('Hi @river, welcome!');
    expect(row).not.toBeInTheDocument();
  });

  it('says while the list is open, so an edit in place does not end when the list takes the focus', async () => {
    function InPlace() {
      const ref = useRef<HTMLTextAreaElement>(null);
      const [text, setText] = useState('hello');
      const edit = useEditMention(ref, setText, true);
      return <><textarea ref={ref} aria-label="Edit" value={text} onChange={edit.onChange} /><p>{edit.isOpen ? 'picking' : 'writing'}</p>{edit.picker}</>;
    }
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><InPlace /></MemoryRouter>
      </QueryClientProvider>,
    );
    const field = screen.getByLabelText('Edit') as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: 'hello @ali' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(screen.getByText('picking')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mention @alice' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(field.value).toBe('hello @alice ');
    expect(screen.getByText('writing')).toBeTruthy();
  });
});
