import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { MomentArchive } from './MomentArchive';

const read = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: 'owner' }) }));
vi.mock('@/hooks/use-mature-content', () => ({ useMatureContent: () => ({ showMatureContent: false }) }));
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => false }));
vi.mock('@/components/app/page-kit/PageKit', () => ({ KitButton: ({ variant: _v, ...props }: any) => <button type="button" {...props} /> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api/dehub/stories', () => ({
  getStoryArchive: read,
  setArchiveCover: save,
  momentStill: (item: any) => item ? (item.type === 'video' ? item.posterUrl : item.mediaUrl || item.posterUrl) || null : null,
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));

const item = { id: 'expired', viewCount: 1234567, likeCount: 0, replyCount: 42, address: 'OWNER', caption: 'yesterday', createdAt: '2026-08-15', expired: true, type: 'photo', mediaUrl: '/a.jpg' };

function setup() {
  const client = new QueryClient();
  const app = (address: string) => <QueryClientProvider client={client}><MemoryRouter><MomentArchive profileAddress={address} /></MemoryRouter></QueryClientProvider>;
  return { app, client };
}

it('shows the owner’s Moments as photo tiles on demand, paginates, and excludes other accounts and restricted media', async () => {
  read.mockReset();
  // Bubble cover read (limit 1), then the archive pages.
  read.mockResolvedValueOnce({ items: [item], next: 'cursor', cover: null })
    .mockResolvedValueOnce({ items: [item, { ...item, id: 'other', address: 'other' }, { ...item, id: 'restricted', isMature: true }], next: 'cursor' })
    .mockResolvedValueOnce({ items: [{ ...item, id: 'older', caption: 'older', type: 'video', posterUrl: '/older.jpg' }], next: null });
  const { app } = setup();
  const view = render(app('visitor'));
  expect(screen.queryByRole('button')).toBeNull();
  expect(read).not.toHaveBeenCalled();
  view.rerender(app('OWNER'));
  await waitFor(() => expect(read).toHaveBeenCalledWith(undefined, 1));
  const archiveToggle = await screen.findByRole('button', { name: 'stories.momentArchive' });
  expect(archiveToggle).toHaveAccessibleDescription('stories.archiveOnlyYou');
  // The bubble shows the newest moment until a cover is picked.
  await waitFor(() => expect(archiveToggle.querySelector('img')).toHaveAttribute('src', '/a.jpg'));
  fireEvent.click(archiveToggle);
  const link = await screen.findByRole('link');
  expect(link).toHaveAttribute('href', '/app/moment/expired');
  expect(link).not.toHaveAccessibleName(/yesterday/);
  expect(link.querySelector('img')).toHaveAttribute('src', '/a.jpg');
  expect(link).toHaveTextContent('1.2M');
  expect(screen.getByTitle('1234567')).toBeVisible();
  expect(screen.getAllByRole('link')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'common.loadMore' }));
  await waitFor(() => expect(screen.getAllByRole('link').map(l => l.getAttribute('href'))).toContain('/app/moment/older'));
  expect(read).toHaveBeenNthCalledWith(3, 'cursor');
  const older = screen.getAllByRole('link').find(l => l.getAttribute('href') === '/app/moment/older')!;
  expect(older.querySelector('img')).toHaveAttribute('src', '/older.jpg');
  view.rerender(app('visitor'));
  expect(screen.queryByRole('link')).toBeNull();
});

it('picks one of your moments as the bubble cover', async () => {
  read.mockReset();
  save.mockReset();
  const older = { ...item, id: 'older', mediaUrl: '/older.jpg' };
  read.mockResolvedValueOnce({ items: [item], next: null, cover: null })
    .mockResolvedValueOnce({ items: [item, older], next: null });
  save.mockResolvedValueOnce({ cover: older });
  const { app } = setup();
  render(app('OWNER'));
  const archiveToggle = await screen.findByRole('button', { name: 'stories.momentArchive' });
  fireEvent.click(archiveToggle);
  await screen.findAllByRole('link');
  fireEvent.click(screen.getByRole('button', { name: 'stories.changeCover' }));
  const tiles = screen.getAllByRole('button', { pressed: false }).filter(b => b.querySelector('img[src="/older.jpg"]'));
  expect(tiles).toHaveLength(1);
  fireEvent.click(tiles[0]);
  await waitFor(() => expect(save).toHaveBeenCalledWith('older'));
  await waitFor(() => expect(archiveToggle.querySelector('img')).toHaveAttribute('src', '/older.jpg'));
  // Back to links once the cover is saved.
  expect(screen.getAllByRole('link')).toHaveLength(2);
});

it('hides the archive on an owner profile with no Moments', async () => {
  read.mockResolvedValueOnce({ items: [], cover: null, next: null });
  const { app, client } = setup();
  const view = render(app('OWNER'));
  await waitFor(() => expect(client.getQueryState(['moment-archive-cover', 'owner', false])?.status).toBe('success'));
  expect(view.container).toBeEmptyDOMElement();
});
