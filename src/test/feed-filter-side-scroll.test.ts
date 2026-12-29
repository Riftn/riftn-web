import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const HOME_FEED = readFileSync(resolve(__dirname, '../components/app/feeds/HomeFeed.tsx'), 'utf8');
const ROW = readFileSync(resolve(__dirname, '../components/app/feeds/GlassFilterRow.tsx'), 'utf8');

describe('feed filter side scroll', () => {
  it('never lets the Home filter panel itself scroll sideways', () => {
    // overflow-y auto turns overflow-x visible into auto: a side swipe on any
    // row then dragged the whole panel along.
    expect(HOME_FEED).toContain('overflow-y-auto overflow-x-hidden overscroll-contain');
    expect(HOME_FEED).not.toContain('overflow-y-auto overflow-x-visible');
  });

  it('keeps each chip row a snapping carousel that clips its marker sideways', () => {
    expect(ROW).toContain("'relative overflow-x-clip overflow-y-visible'");
    expect(ROW).toContain('overscroll-x-contain snap-x snap-proximity');
    expect(ROW).toContain('snap-start');
  });

  it('keeps a topic called "all" from taking the All chip', () => {
    expect(HOME_FEED).toContain("String(cat.id).toLowerCase() !== 'all'");
  });
});
