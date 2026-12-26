import { fireEvent, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Early = { __firstPosts__?: Element[]; __firstPostTap__?: unknown };
const page = window as unknown as Early;

function card(id: string, className = '') {
  const el = document.createElement('div');
  el.className = 'bskel-feed-card bfirst ' + className;
  el.setAttribute('data-first-post', id);
  el.innerHTML = '<p>Snow at last</p>';
  return el;
}

/** Each test has its own page load. */
async function home() {
  vi.resetModules();
  const { DrawnHome } = await import('@/components/app/feeds/FirstPostBones');
  const At = () => <i data-at>{useLocation().pathname}</i>;
  const show = (loading: boolean) => (
    <MemoryRouter>
      {loading ? <DrawnHome><b>grey</b></DrawnHome> : null}
      <Routes><Route path="*" element={<At />} /></Routes>
    </MemoryRouter>
  );
  const view = render(show(true));
  return { ...view, loading: (on: boolean) => view.rerender(show(on)), posts: () => view.container.querySelectorAll('[data-first-post]').length };
}

beforeEach(() => { page.__firstPosts__ = undefined; });
afterEach(() => { page.__firstPosts__ = undefined; page.__firstPostTap__ = undefined; });

it('keeps the posts index.html drew until the feed is there, once', async () => {
  page.__firstPosts__ = [card('7'), card('8')];
  const view = await home();
  expect(view.posts()).toBe(2);
  expect(view.container.querySelector('b')).toBeTruthy();
  view.loading(false);
  expect(view.posts()).toBe(0);
  // Another feed is loading now: those posts are not its own.
  view.loading(true);
  expect(view.posts()).toBe(0);
  expect(view.container.querySelector('b')).toBeTruthy();
});

it('shows only grey cards without them, and never the post of a link', async () => {
  expect((await home()).posts()).toBe(0);
  page.__firstPosts__ = [card('9', 'bfirst-post')];
  expect((await home()).posts()).toBe(0);
});

it('opens a post that is tapped meanwhile, and only then', async () => {
  page.__firstPosts__ = [card('7')];
  const view = await home();
  page.__firstPostTap__ = { id: '7', at: Date.now() };
  fireEvent.click(view.container.querySelector('p')!);
  expect(view.container.querySelector('[data-at]')!.textContent).toBe('/app/post/7');
  expect(page.__firstPostTap__).toBeUndefined();
});
