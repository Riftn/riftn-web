import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveThemeIconAsset } from '@/components/app/war/WarHudIcon';
import { DEFAULT_THEME_HUES } from '@/contexts/ThemeContext';
import { isDocsCanvasTheme } from '@/lib/docs-theme';

const source = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8');
describe('Glass coverage', () => {
  it('shares the saved colour and the docs canvas contract', () => {
    expect(DEFAULT_THEME_HUES.glass).toBe(185);
    expect(isDocsCanvasTheme('glass')).toBe(true);
    expect(source('src/hooks/use-feed-swallow-clip.ts')).toContain("'glass'");
    expect(source('src/lib/theme-css.ts')).toContain("import('@/styles/glass.css')");
  });
  it('tints the full phone menu from the first frame', () => {
    const menu = source('src/styles/menu-frost.css');
    const sheet = menu.split("html[data-theme='glass'] [data-menu-glass] {")[1]?.split('}')[0];
    expect(sheet).toContain('--menu-tint: rgb(var(--glass-tint, 4 24 28) / 0.86)');
  });
  it('owns every semantic icon and preserves currency artwork', () => {
    const manifest = JSON.parse(source('public/theme-icons/pack-manifest.json'));
    for (const key of manifest.keys) {
      expect(resolveThemeIconAsset(`/theme-icons/system/${key}.webp`, 'glass')).toBe(`/theme-icons/glass/${key}.svg`);
      expect(existsSync(resolve(__dirname, `../../public/theme-icons/glass/${key}.svg`))).toBe(true);
    }
    expect(resolveThemeIconAsset('/dehub-coin.png', 'glass')).toBeNull();
  });
  it('keeps direct posts and both overlay layers transparent, with accessible motion', () => {
    const css = source('src/styles/glass.css');
    for (const marker of ['data-post-page', 'data-post-overlay', 'data-post-overlay-backdrop', 'data-main-panel', 'data-feed-nav-outer']) expect(css).toContain(`[${marker}]`);
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('prefers-reduced-transparency: reduce');
    const scene = source('src/components/app/GlassBackground.tsx');
    expect(scene).toContain('subscribeBackgroundPaused');
    expect(scene).toContain("removeEventListener('visibilitychange'");
  });
  it('puts lists that have no panes of their own on one quiet pane', () => {
    const css = source('src/styles/glass.css');
    expect(css).toContain("html[data-theme='glass'] [data-kit-body]:not(:has([data-kit-section], [data-page-bento]))");
    expect(css).toContain("html[data-theme='glass'] [data-music-sections]");
    expect(source('src/components/app/feeds/MusicFeed.tsx')).toContain('data-music-sections');
    const kit = source('src/styles/page-kit.css');
    const others = "html:is([data-theme='cosmic'], [data-theme='hazy'], [data-theme='swarms'], [data-theme='lavalamp'], [data-theme='winter'], [data-theme='war'], [data-theme='osaka'], [data-theme='jungle'], [data-theme='island'], [data-theme='hacker'], [data-theme='horror'])";
    expect(kit).toContain(`${others} [data-kit-body]:not(:has([data-kit-section], [data-page-bento]))`);
    expect(kit).toContain(`${others} [data-music-sections]`);
    expect(kit).toContain(`${others} :is([data-scene-pane], .show-body > :is(section:not(.show-hero), .store-grid, .show-line))`);
    expect(css).toContain("html[data-theme='glass'] :is([data-scene-pane], .show-body > :is(section:not(.show-hero), .store-grid, .show-line))");
    expect(source('src/pages/app/FullWalletPage.tsx')).toContain('data-scene-pane');
  });
  it('keeps the SuperPowers intro button at full button height', () => {
    expect(source('src/pages/app/SuperPowersPage.tsx')).toContain("cn(POWER_ACTION, 'w-fit flex-none self-start')");
  });
});
