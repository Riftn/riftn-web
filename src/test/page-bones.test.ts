import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listShapes } from '@/data/list-bones';
import { isFullScreenPlay, routeBonesKey } from '@/lib/page-bones-routes';
import { isStandalonePath } from '@/lib/standalone-route';
import { CACHED, ROUTES, SIGNED_IN } from '../../scripts/page-bones-pages.mjs';

const root = resolve(__dirname, '../..');
const DATA = resolve(root, 'src/data/page-bones');
const files = readdirSync(DATA);

describe('page placeholders', () => {
  it('finds the measured shapes of every route page by its address', () => {
    for (const [key, path] of Object.entries(ROUTES as Record<string, string>)) {
      expect(routeBonesKey(path), path).toBe(key);
    }
    expect(routeBonesKey('/app/premium/')).toBe('premium');
    expect(routeBonesKey('/somebody')).toBeNull();
  });

  it('has shapes for every look at every size', () => {
    for (const look of ['', 'scene-', 'immersive-']) for (const size of ['phone', 'tablet', 'desktop', 'wide']) expect(files).toContain(`${look}${size}.json`);
  });

  it('draws the lists that belong to one member in every look, on phones and tablets', () => {
    for (const look of ['phone', 'scene-phone', 'immersive-phone', 'tablet', 'scene-tablet', 'immersive-tablet'] as const) {
      const shapes = listShapes(look);
      expect(Object.keys(shapes)).toEqual(look.endsWith('phone') ? ['messages', 'notifications', 'bookmarks'] : ['messages', 'notifications']);
      for (const [page, [, height, , raw]] of Object.entries(shapes)) for (const bone of raw.split(';')) {
        expect(bone, `${look} ${page}`).toMatch(/^(?:\d+(?:\.\d+)?,){5}[tbisp]$/);
        const [x, y, w, h] = bone.split(',').map(Number);
        expect(x + w, `${look} ${page} ${bone}`).toBeLessThanOrEqual(1001);
        expect(y + h, `${look} ${page} ${bone}`).toBeLessThanOrEqual(height);
      }
    }
    expect(listShapes('desktop')).toEqual({});
  });

  it('draws nothing over full-screen games', () => {
    expect(isFullScreenPlay('/arcade/riftoff')).toBe(true);
    expect(isFullScreenPlay('/apps/dev')).toBe(false);
    expect(isFullScreenPlay('/arcade')).toBe(false);
  });

  it('keeps index.html and the app agreeing on which pages have no sidebars', () => {
    const app = readFileSync(resolve(root, 'src/lib/standalone-route.ts'), 'utf8').match(/STANDALONE = (\/.+\/i);/)?.[1];
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    expect(app).toBeTruthy();
    expect(html).toContain(`${app}.test(bootPath)`);
    expect(isStandalonePath('/pricing')).toBe(true);
    expect(isStandalonePath('/apps/dev')).toBe(false);
    expect(isStandalonePath('/careers')).toBe(false);
  });

  it.each(files)('%s holds well-formed shapes for known pages', (file) => {
    const data = JSON.parse(readFileSync(resolve(DATA, file), 'utf8')) as Record<string, [number, number, number, string]>;
    const known = new Set([...Object.keys(CACHED), ...Object.keys(ROUTES)]);
    expect(Object.keys(data).length).toBeGreaterThan(60);
    for (const [key, [width, height, , raw]] of Object.entries(data)) {
      expect(known.has(key.replace(/@in$/, '')), key).toBe(true);
      expect(width).toBeGreaterThan(300);
      expect(height).toBeGreaterThan(100);
      for (const bone of raw.split(';')) expect(bone, key).toMatch(/^(?:-?\d+(?:\.\d+)?,){5}[tbispc]$/);
    }
    // A member waiting under a visitor's sign-in prompt sees the page change shape as it arrives.
    for (const key of SIGNED_IN) expect(Object.keys(data), key).toContain(`${key}@in`);
  });
});
