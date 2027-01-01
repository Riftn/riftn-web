import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), pick: vi.fn() }));
vi.mock('react-i18next', async () => {
  const { postTest } = (await import('@/i18n/locales/en.json')).default as any;
  const t = (key: string, values: any = {}) => String(postTest[key.replace('postTest.', '')] ?? key).replace(/{{(\w+)}}/g, (_, name) => values[name]);
  return { useTranslation: () => ({ t }) };
});
vi.mock('@/lib/api/dehub/post-tests', () => ({ getPostTest: api.get, pickPostTest: api.pick }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false, openLoginModal: vi.fn() }) }));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/components/app/page-kit/PageKit', () => {
  const Plain = ({ children, title, action }: any) => <div>{title}{children}{action}</div>;
  return { PageBody: Plain, PageEmpty: Plain, PageIsland: Plain, PageRowsLoading: Plain, PageSection: Plain, KitButton: (props: any) => <button {...props} /> };
});
vi.mock('@/components/app/LoadFailed', () => ({ LoadFailed: () => <p>failed</p> }));

import PostTestPage from './PostTestPage';

const version = (n: number, people: number, watched: number) =>
  ({ version: n, people, watched, followers: 0, tokens: 0, plays: people, still: [people, watched, 0], imageUrl: `images/${n}.jpg` });
const results = (over: object = {}) => ({
  tokenId: 7, hours: 24, startsAt: '2026-12-30T10:00:00Z', endsAt: '2099-01-01T00:00:00Z', done: false, people: 400, watchedSeconds: 10, marks: [3, 10, 30],
  covers: { versions: [version(0, 200, 60), version(1, 200, 120)], state: 'best', best: 1, surePct: 99, settled: null },
  titles: null, day: { parts: [], state: 'few', best: null, surePct: null }, ...over,
});
const open = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={['/app/post/7/test']}><Routes><Route path="/app/post/:postId/test" element={<PostTestPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => { api.get.mockReset(); api.pick.mockReset(); });

it('names the best version and uses it for everyone', async () => {
  api.get.mockResolvedValue(results());
  api.pick.mockResolvedValue(results({ covers: { ...results().covers, settled: { version: 1, by: 'creator', at: '' } } }));
  open();
  expect(await screen.findByText('Best')).toBeTruthy();
  fireEvent.click(screen.getByText('Use cover B for everyone'));
  await waitFor(() => expect(api.pick).toHaveBeenCalledWith('7', 'cover', 1));
  expect(await screen.findByText('Everyone sees')).toBeTruthy();
  expect(screen.queryByText('Use cover B for everyone')).toBeNull();
});

it('names no winner and offers nothing until one is picked when there are too few views', async () => {
  api.get.mockResolvedValue(results({ covers: { versions: [version(0, 12, 6), version(1, 9, 8)], state: 'few', best: null, surePct: null, settled: null } }));
  open();
  expect(await screen.findByText('Not enough views yet')).toBeTruthy();
  expect(screen.queryByText('Best')).toBeNull();
  expect(screen.queryByText(/for everyone/)).toBeNull();
  fireEvent.click(screen.getByText('Cover B'));
  expect(screen.getByText('Use cover B for everyone')).toBeTruthy();
});

it('says so when the post has no test', async () => {
  api.get.mockRejectedValue(Object.assign(new Error('No test on this post'), { httpStatus: 404 }));
  open();
  expect(await screen.findByText('No test on this post')).toBeTruthy();
});
