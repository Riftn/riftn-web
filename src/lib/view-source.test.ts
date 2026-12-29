import { describe, it, expect, beforeEach } from 'vitest';
import { surfaceFor, noteRoute, currentViewSource, __resetViewSource } from './view-source';
import { sourceRows } from '@/components/app/post-stats/ReachSources';

describe('view source', () => {
  beforeEach(() => __resetViewSource());

  it('names the place a route is', () => {
    expect(surfaceFor('/')).toBe('feed');
    expect(surfaceFor('/app')).toBe('feed');
    expect(surfaceFor('/app/explore')).toBe('feed');
    expect(surfaceFor('/app/explore', '?q=cats')).toBe('search');
    expect(surfaceFor('/shorts')).toBe('shorts');
    expect(surfaceFor('/app/profile')).toBe('profile');
    expect(surfaceFor('/maldoteth')).toBe('profile');
    expect(surfaceFor('/app/notifications')).toBe('notification');
    expect(surfaceFor('/app/messages')).toBe('chat');
    expect(surfaceFor('/app/communities/riftn')).toBe('community');
    expect(surfaceFor('/app/post/123')).toBe('post');
    expect(surfaceFor('/video/9')).toBe('post');
    expect(surfaceFor('/app/settings')).toBe('other');
  });

  const go = (path: string) => {
    window.history.replaceState({}, '', path);
    noteRoute(path, '');
  };

  it('gives a post page the place it was opened from', () => {
    go('/app/profile');
    go('/app/post/1');
    expect(currentViewSource()).toBe('profile');
    go('/app/post/2');
    expect(currentViewSource()).toBe('profile');
  });

  it('a post page someone landed on came from a link', () => {
    go('/app/post/1');
    expect(currentViewSource()).toBe('link');
  });

  it('search is the explore page with a query', () => {
    go('/app/explore');
    window.history.replaceState({}, '', '/app/explore?q=cats');
    expect(currentViewSource()).toBe('search');
  });
});

describe('source rows', () => {
  it('lists every place, Other last, and adds to 100', () => {
    const rows = sourceRows({ feed: 48, link: 21, profile: 14, search: 9, chat: 5, notification: 2, other: 1 });
    expect(rows.map(r => r.key)).toEqual(['feed', 'link', 'profile', 'search', 'chat', 'notification', 'other']);
    expect(rows.reduce((s, r) => s + r.pct, 0)).toBe(100);
    expect(rows[6].n).toBe(1);
  });

  it('is empty with nothing counted', () => {
    expect(sourceRows({})).toEqual([]);
  });
});
