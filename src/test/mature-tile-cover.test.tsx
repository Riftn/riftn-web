import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProfileMixedGrid, type MixedGridEntry } from '@/components/app/profile/ProfileMixedGrid';
import { QuotedPostMedia } from '@/components/app/cards/QuotedPostEmbed';

const state = vi.hoisted(() => ({ show: false }));
vi.mock('@/hooks/use-mature-content', () => ({ useMatureContent: () => ({ showMatureContent: state.show }) }));
beforeEach(() => { state.show = false; });
afterEach(() => localStorage.clear());

const entry = (id: string, contentRating?: string) => ({
  key: id, type: 'image',
  data: { id, type: 'image', image: `https://example.test/${id}.jpg`, contentRating, caption: id },
}) as unknown as MixedGridEntry;

const show = (node: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>,
);
const covers = () => document.querySelectorAll('[data-mature-cover]').length;

it('covers only the marked tiles of a profile grid', () => {
  show(<ProfileMixedGrid entries={[entry('1', 'mature'), entry('2'), entry('3', 'safe')]} />);
  expect(covers()).toBe(1);
  expect(screen.getByRole('button', { name: 'Mature content' })).toBeTruthy();
});

it('leaves them open for people who allow them, until they ask for a warning', () => {
  state.show = true;
  const { unmount } = show(<ProfileMixedGrid entries={[entry('1', 'mature')]} />);
  expect(covers()).toBe(0);
  unmount();
  localStorage.setItem('dehub.matureWarning', 'true');
  show(<ProfileMixedGrid entries={[entry('1', 'mature')]} />);
  expect(covers()).toBe(1);
});

it('never covers the owner’s own posts', () => {
  show(<ProfileMixedGrid entries={[entry('1', 'mature')]} onMove={async () => {}} />);
  expect(covers()).toBe(0);
});

it('covers a marked post inside a quote', () => {
  const post = { tokenId: 9, postType: 'feed-images', imageUrls: ['https://example.test/9.jpg'], contentRating: 'mature' };
  show(<QuotedPostMedia post={post as never} />);
  expect(covers()).toBe(1);
});
