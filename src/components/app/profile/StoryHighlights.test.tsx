import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { useStoriesStore } from '@/store/storiesStore';
import { StoryHighlights } from './StoryHighlights';
import HighlightEditor from './HighlightEditor';

const api = vi.hoisted(() => ({ list: vi.fn(), open: vi.fn(), save: vi.fn(), archive: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: '0xOWNER' }) }));
vi.mock('@/hooks/use-mature-content', () => ({ useMatureContent: () => ({ showMatureContent: false }) }));
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => false }));
vi.mock('@/components/app/page-kit/PageKit', () => ({ KitButton: ({ variant: _v, ...props }: any) => <button type="button" {...props} /> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api/dehub/stories', () => ({ getStoryArchive: api.archive, momentStill: (item: any) => item?.mediaUrl ?? null }));
vi.mock('@/lib/api/dehub/story-highlights', () => ({ HIGHLIGHT_NAME_MAX: 30, HIGHLIGHT_STORIES_MAX: 100, getHighlights: api.list, openHighlight: api.open, saveHighlight: api.save, deleteHighlight: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.title ? `${key} ${o.title}` : key, i18n: { language: 'en' } }) }));

const item = (id: string, extra = {}) => ({ id, status: 'ready', type: 'photo', audience: 'everyone', mediaUrl: `/${id}.jpg`, createdAt: '2026-12-01', ...extra });
const wrap = (node: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

beforeEach(() => { Object.values(api).forEach(fn => fn.mockReset()); useStoriesStore.setState({ viewer: null }); });

it('plays a circle for a visitor, with nothing to edit', async () => {
  api.list.mockResolvedValue({ highlights: [{ id: 'h1', title: 'Sea', count: 2, cover: item('a') }] });
  api.open.mockResolvedValue({ id: 'h1', title: 'Sea', author: { address: '0xother' }, items: [item('a'), item('b')] });
  wrap(<StoryHighlights profileAddress="0xOther" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Sea' }));
  await waitFor(() => expect(useStoriesStore.getState().viewer?.entries[0].items.map(i => i.id)).toEqual(['a', 'b']));
  expect(useStoriesStore.getState().viewer?.entries[0].own).toBe(false);
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(api.archive).not.toHaveBeenCalled();
});

it('shows nothing on a profile without circles, and a way to add the first on your own', async () => {
  api.list.mockResolvedValue({ highlights: [] });
  api.archive.mockResolvedValue({ items: [item('a')], next: null });
  const visitor = wrap(<StoryHighlights profileAddress="0xother" />);
  await waitFor(() => expect(api.list).toHaveBeenCalled());
  expect(visitor.container).toBeEmptyDOMElement();
  wrap(<StoryHighlights profileAddress="0xowner" />);
  expect(await screen.findByRole('button', { name: 'stories.highlightNewTitle' })).toBeVisible();
});

it('saves the chosen stories under a name', async () => {
  api.archive.mockResolvedValue({ items: [item('a'), item('b'), item('c', { status: 'failed' }), item('d', { isMature: true })], next: null });
  api.save.mockResolvedValue({ id: 'h1' });
  const close = vi.fn();
  wrap(<HighlightEditor address="0xowner" highlight={null} canSeeMature={false} onClose={close} />);
  const tiles = await waitFor(() => { const all = document.querySelectorAll('button[aria-pressed]'); expect(all).toHaveLength(2); return all; });
  expect(screen.getByRole('button', { name: 'common.save' })).toBeDisabled();
  fireEvent.click(tiles[1]);
  const add = screen.getByRole('button', { name: 'stories.highlightAdd' });
  expect(add).toBeDisabled();
  fireEvent.change(screen.getByLabelText('stories.highlightName'), { target: { value: ' Sea ' } });
  fireEvent.click(add);
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(api.save).toHaveBeenCalledWith(null, { title: 'Sea', storyIds: ['b'] });
});
