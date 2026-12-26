import { expect, it } from 'vitest';
import { applicationGroup, countOtherUses, sharedPartGroups } from '@/build/feed-code-groups';

const app = '/src/components/app/';
/** Module: what it needs, and what it loads later. */
const code: Record<string, [string[], string[]]> = {
  '/index.html': [['/src/main.tsx'], []],
  '/src/main.tsx': [['/src/App.tsx'], []],
  '/src/App.tsx': [['/src/lib/cn.ts'], ['/src/pages/app/HomePage.tsx', '/src/pages/Careers.tsx', '/src/pages/Market.tsx', '/src/pages/app/PostPage.tsx']],
  '/src/pages/app/HomePage.tsx': [['/src/lib/cn.ts'], [app + 'feeds/HomeFeed.tsx']],
  [app + 'feeds/HomeFeed.tsx']: [[app + 'cards/VideoCard.tsx', '/src/lib/order.ts'], []],
  [app + 'cards/VideoCard.tsx']: [['/src/lib/cn.ts', '/src/ui/Menu.tsx', '/src/lib/views.ts'], []],
  '/src/ui/Menu.tsx': [['/src/lib/tick.ts'], []],
  '/src/lib/tick.ts': [[], []],
  '/src/lib/views.ts': [[], []],
  '/src/lib/order.ts': [[], []],
  '/src/lib/cn.ts': [[], []],
  '/src/pages/Careers.tsx': [['/src/lib/tick.ts'], []],
  '/src/pages/Market.tsx': [['/src/ui/Menu.tsx'], []],
  '/src/pages/app/PostPage.tsx': [[app + 'cards/VideoCard.tsx', '/src/lib/views.ts'], []],
};
const who = (id: string, kind: 0 | 1) => Object.keys(code).filter(other => code[other][kind].includes(id));
const graph = {
  getModuleInfo: (id: string) => code[id] ? {
    isEntry: id === '/index.html', importedIds: code[id][0], dynamicallyImportedIds: code[id][1], importers: who(id, 0), dynamicImporters: who(id, 1),
  } : null,
};

it('counts the pages without post cards that need a part of Home', () => {
  const uses = countOtherUses(graph, '/src/lib/tick.ts');
  expect(uses.get('/src/lib/tick.ts')).toBe(2);
  expect(uses.get('/src/ui/Menu.tsx')).toBe(1);
  // A page that draws posts has the feed's file anyway.
  expect(uses.get('/src/lib/views.ts')).toBe(0);
  expect(uses.get('/src/lib/order.ts')).toBe(0);
  // Already there on every page.
  expect(uses.has('/src/lib/cn.ts')).toBe(false);
});

it('puts each shared part in one file, and leaves the rest to the feed', () => {
  const groups = sharedPartGroups([2, 1], 1);
  const taken = (id: string) => groups.map(group => group.name(id, graph) !== null);
  expect(taken('/src/lib/tick.ts')).toEqual([true, false]);
  expect(taken('/src/ui/Menu.tsx')).toEqual([false, true]);
  expect(taken(app + 'cards/VideoCard.tsx')).toEqual([false, false]);
  expect(taken('/src/lib/views.ts')).toEqual([false, false]);
});

it('keeps guest referral cleanup out of the post bundles without preloading account code', () => {
  const { test, priority } = applicationGroup;
  expect(test.test('/src/App.tsx')).toBe(true);
  expect(test.test('/src/lib/share-url.ts')).toBe(true);
  expect(test.test('C:\\src\\lib\\share-url.ts')).toBe(true);
  for (const part of sharedPartGroups([Infinity, 60, 30, 12, 1], 1)) {
    expect(priority).toBeGreaterThan(part.priority);
  }
  for (const path of ['lib/growth-session.ts', 'lib/useAffiliateShareUrl.ts', 'components/app/feeds/HomeFeed.tsx']) {
    expect(test.test('/src/' + path)).toBe(false);
  }
});
