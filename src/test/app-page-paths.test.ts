import { describe, expect, it } from 'vitest';
import { LINKABLE_PAGE_ROWS, appPageRow } from '@/components/app/navigation/app-page-rows';
import { appPageFor } from '@/lib/app-page-paths';
import { publicPageAsset } from '@/lib/seo/public-locales';
import { renderLocaleBody } from '@/lib/seo/locale-routes.js';
import { findDehubLinks, parseDehubLink, mentionLinkFor } from '@/lib/dehub-links';

describe('linkable pages', () => {
  it('only serves game translations for the game and resolves their links', () => {
    expect(publicPageAsset('/jackpot', 'es')).toBeNull();
    expect(publicPageAsset('/christmasjackpot', 'es')).toMatch(/\/es\/jackpot\.json$/);
    const anchor = '<a href="https://riftn.com/jackpot">Bote de Navidad</a>';
    for (const route of ['/explore', '/christmasjackpot']) {
      expect(renderLocaleBody(route, anchor)).toContain('href="https://riftn.com/christmasjackpot"');
    }
    expect(renderLocaleBody('/jackpot', anchor)).toEqual(anchor);
  });

  it('distinguishes the Christmas Jackpot page from the jackpot account', () => {
    expect(parseDehubLink('https://riftn.com/christmasjackpot')).toMatchObject({
      kind: 'page', pagePath: '/christmasjackpot',
    });
    for (const handle of ['jackpot', '@jackpot']) {
      expect(parseDehubLink(`https://riftn.com/${handle}`)).toMatchObject({ kind: 'profile', username: 'jackpot' });
    }
  });

  it('opens the Git directory from a page mention or pasted link', () => {
    for (const raw of ['https://git.riftn.com/build', 'https://riftn.com/build?tab=git', 'https://riftn.com/build/git']) {
      expect(findDehubLinks('See ' + raw + ' today')).toEqual([
        { raw, kind: 'page', pagePath: '/build/git', path: '/build?tab=git' },
      ]);
    }
    expect(parseDehubLink('https://riftn.com/build')?.pagePath).toBe('/build');
    expect(parseDehubLink('https://git.riftn.com.evil.example/build')).toBeNull();
    expect(parseDehubLink('https://git.riftn.com/build#/author/maldoteth')?.pagePath).not.toBe('/build/git');
  });

  it('cards every menu and search-only page as itself', () => {
    for (const item of LINKABLE_PAGE_ROWS) {
      expect(appPageFor(item.path), item.path).not.toBeNull();
      const link = parseDehubLink(mentionLinkFor.page(item.path));
      expect(link?.kind, item.path).toBe('page');
      expect(appPageRow(link!.pagePath!)?.path, item.path).toBe(item.path);
    }
  });

  it('cards an item as the page it sits on', () => {
    expect(appPageRow('/packs/starter')?.path).toBe('/packs');
    expect(appPageRow('/arcade/kings-gambit')?.label).toBe('Crownfall');
    expect(appPageRow('/arcade/not-listed')?.path).toBe('/arcade');
  });

  it('types links to the live site', () => {
    expect(mentionLinkFor.community('builders')).toBe('https://riftn.com/app/communities/builders');
    expect(mentionLinkFor.page('/app/leaderboard')).toBe('https://riftn.com/app/leaderboard');
  });
});
