import { afterEach, beforeEach, expect, it } from 'vitest';
import { resetMusicOverviewScroll } from '@/lib/back-scroll';

const matchMedia = window.matchMedia;
const page = document.createElement('div');
const overview = page.appendChild(document.createElement('div'));
const shelf = overview.appendChild(document.createElement('div'));

beforeEach(() => {
  window.matchMedia = query => ({ ...matchMedia.call(window, query), matches: true });
  page.dataset.cachedPage = 'music';
  page.dataset.pageVisible = 'true';
  overview.dataset.musicOverview = '';
  document.body.appendChild(page);
  overview.scrollTop = 840;
  shelf.scrollLeft = 172;
});

afterEach(() => {
  page.remove();
  window.matchMedia = matchMedia;
});

it.each(['/music', '/app/music'])('opens %s at the top without moving its shelves', pathname => {
  resetMusicOverviewScroll('/explore', { pathname, search: '', hash: '' });
  expect(overview.scrollTop).toBe(0);
  expect(shelf.scrollLeft).toBe(172);
});

it.each([
  ['/music', '/music'],
  ['/app/music', '/music'],
  ['/explore', '/music?tab=radio'],
  ['/explore', '/app/music?station=abc'],
  ['/explore', '/music#track'],
  ['/music', '/tv'],
])('keeps the offset from %s to %s', (previous, destination) => {
  resetMusicOverviewScroll(previous, new URL(destination, 'https://example.org'));
  expect(overview.scrollTop).toBe(840);
});

it('leaves other tabs and hidden overviews alone', () => {
  const music = { pathname: '/music', search: '', hash: '' };
  delete overview.dataset.musicOverview;
  resetMusicOverviewScroll('/tv', music);
  expect(overview.scrollTop).toBe(840);
  overview.dataset.musicOverview = '';
  delete page.dataset.pageVisible;
  resetMusicOverviewScroll('/tv', music);
  expect(overview.scrollTop).toBe(840);
});

it('preserves the phone scroll position', () => {
  window.matchMedia = matchMedia;
  resetMusicOverviewScroll('/tv', { pathname: '/music', search: '', hash: '' });
  expect(overview.scrollTop).toBe(840);
});
