import { describe, expect, it } from 'vitest';
import { pictureRect, rgb } from './dotWall';
import { pixelPalette, promptPalette } from './paintPalette';

describe('the colours a wait is painted in', () => {
  it('listens to the words', () => {
    expect(promptPalette('Neon alley in Osaka after the rain')).toBe(promptPalette('a cyberpunk club'));
    expect(promptPalette('an ocean at noon')).not.toBe(promptPalette('a desert at noon'));
  });

  it('is the same for the same prompt', () => {
    expect(promptPalette('my dog Bruno')).toBe(promptPalette('my dog Bruno'));
    expect(promptPalette('')).toHaveLength(5);
  });

  it('borrows from a picture, darkest first', () => {
    const pixels: number[] = [];
    for (let n = 0; n < 100; n++) pixels.push(n * 2, n, 20, 255);
    const five = pixelPalette(pixels)!;
    const light = five.map((hex) => rgb(hex).reduce((a, b) => a + b));
    expect(five).toHaveLength(5);
    expect([...light].sort((a, b) => a - b)).toEqual(light);
    expect(five[0]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('leaves an empty picture alone', () => {
    expect(pixelPalette(new Array(400).fill(0))).toBeNull();
  });
});

describe('where the picture lands', () => {
  it('fills the wall when next to nothing is lost', () => {
    expect(pictureRect(366, 208, 16 / 9)).toEqual({ x: 0, y: 0, width: 366, height: 208 });
  });

  it('is whole and centred when it is another shape', () => {
    const rect = pictureRect(1040, 400, 9 / 16);
    expect(rect).toEqual({ x: 408, y: 0, width: 225, height: 400 });
  });
});
