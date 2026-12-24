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
    expect(css).toContain("html[data-theme='glass'] [data-music-sections] [data-listening-desk]");
    expect(source('src/styles/page-kit.css')).toContain('[data-music-sections] [data-listening-desk] { padding: 12px; }');
    const kit = source('src/styles/page-kit.css');
    expect(kit).toContain('.show-page .show-hero { margin-inline: 0; border-radius: 16px; }');
    // Panes take the theme's own card fill, never a darker one.
    expect(kit).toContain('calc(max(var(--tint-bento, .46), .5) * 100%)');
    expect(css).not.toContain('rgb(var(--glass-tint) / .58)');
    expect(css).toContain('background: var(--glass-pane);');
    expect(css).not.toContain('rgb(var(--glass-tint) / .58)');
    expect(source('src/components/app/feeds/MusicFeed.tsx')).toContain('data-music-sections');
  });
  it('frosts the phone bottom bar so page text does not read through it', () => {
    const css = source('src/styles/glass.css');
    expect(css).toContain("html[data-theme='glass'] [data-bottom-nav] > nav:not(#_):not(#_):not(#_)");
    expect(css).toContain('backdrop-filter: blur(14px) saturate(1.35) !important;');
  });
  it('keeps the SuperPowers intro button at full button height', () => {
    expect(source('src/pages/app/SuperPowersPage.tsx')).toContain("cn(POWER_ACTION, 'w-fit flex-none self-start')");
  });
});
