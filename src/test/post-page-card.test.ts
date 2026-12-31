import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('an opened post', () => {
  it('keeps its card on dark System', () => {
    expect(read('src/styles/legacy-open.css')).toContain(
      "[data-main-panel] [data-feed-item]:not([data-cached-page='home'] *, [data-post-page] *) {",
    );
    for (const file of ['src/pages/app/SinglePostPage.tsx', 'src/components/app/post-stage/PostStagePhone.tsx']) {
      const roots = read(file).match(/data-post-page(?!\])\s+\S+/g) ?? [];
      expect(roots.length).toBeGreaterThan(0);
      for (const root of roots) expect(root).toMatch(/data-keep-bento$/);
    }
  });

  it('keeps rounded media: the glow only runs to the card edge in a feed', () => {
    expect(read('src/styles/media-controls.css')).toContain(
      '[data-feed-item].p-3 [data-ambient-bleed]:not(:where([data-post-page] *))',
    );
  });
});
