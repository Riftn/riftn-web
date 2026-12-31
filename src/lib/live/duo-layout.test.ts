import { describe, expect, it } from 'vitest';
import { duoLayout, soloBox, type DuoBox } from './duo-layout';

const WIDE = 16 / 9;
const TALL = 9 / 16;
const apart = (a: DuoBox, b: DuoBox) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe('duoLayout', () => {
  it('puts two wide lives over each other on a phone, full width', () => {
    const { tiles, upright } = duoLayout(390, 844, WIDE, WIDE);
    expect(upright).toBe(true);
    expect(tiles.map((t) => t.w)).toEqual([390, 390]);
    expect(tiles[1].y).toBeGreaterThan(tiles[0].h);
  });

  it('puts two tall lives next to each other on a phone', () => {
    const { tiles } = duoLayout(390, 844, TALL, TALL);
    expect(tiles[0].y).toBe(tiles[1].y);
    expect(tiles[0].w + tiles[1].w).toBeGreaterThan(380);
  });

  it('is always side by side on a computer, at the same height', () => {
    for (const [a, b] of [[WIDE, WIDE], [WIDE, TALL], [TALL, TALL]]) {
      const { tiles } = duoLayout(1440, 900, a, b);
      expect(tiles[0].y).toBe(tiles[1].y);
      expect(tiles[0].h).toBe(tiles[1].h);
    }
  });

  it('never overlaps or leaves the screen, whatever the shapes and the screen', () => {
    for (const [w, h] of [[320, 568], [360, 740], [390, 844], [390, 460], [768, 1024], [844, 390], [1024, 768], [1440, 900], [2560, 1300]]) {
      for (const a of [WIDE, 4 / 3, 1, TALL]) for (const b of [WIDE, 1, TALL]) {
        const { tiles, chat, strip } = duoLayout(w, h, a, b, true, { top: 20, bottom: 10 });
        const boxes = [...tiles, chat, ...(strip ? [strip] : [])];
        boxes.forEach((box, i) => {
          expect(box.x).toBeGreaterThanOrEqual(-1);
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.x + box.w).toBeLessThanOrEqual(w + 1);
          expect(box.y + box.h).toBeLessThanOrEqual(h + 1);
          boxes.slice(i + 1).forEach((other) => expect(apart(box, other)).toBe(true));
        });
        tiles.forEach((tile, i) => expect(Math.abs(tile.w / tile.h - [a, b][i])).toBeLessThan(0.06));
      }
    }
  });

  it('leaves the strip of other lives out when there is no room or nobody else', () => {
    expect(duoLayout(1440, 900, WIDE, WIDE, true).strip).not.toBeNull();
    expect(duoLayout(1440, 900, WIDE, WIDE, false).strip).toBeNull();
    expect(duoLayout(1280, 420, TALL, TALL, true).strip).toBeNull();
  });
});

describe('soloBox', () => {
  it('turns a wide live on an upright screen only when the screen cannot turn', () => {
    expect(soloBox(390, 844, WIDE, true)).toMatchObject({ turned: true, h: 390 });
    expect(soloBox(390, 844, WIDE, false)).toMatchObject({ turned: false, w: 390 });
    expect(soloBox(390, 844, TALL, true).turned).toBe(false);
  });
});
