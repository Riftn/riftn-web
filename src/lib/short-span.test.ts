import i18n from 'i18next';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { shortestSpan, spanText } from './short-span';

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');

describe('short lengths of time', () => {
  const before = i18n.language;
  beforeEach(() => { i18n.language = 'en'; });
  afterEach(() => { i18n.language = before; });

  it('keeps the short English form', () => {
    expect(spanText({ day: 2, hour: 4 })).toBe('2d 4h');
    expect(spanText({ hour: 3, minute: 12 })).toBe('3h 12m');
    expect(spanText({ minute: 4, second: 9 }, { pad: true })).toBe('4m 09s');
    expect(spanText({ hour: 1, minute: undefined })).toBe('1h');
    expect(spanText({ minute: 2 }, { roomy: true })).toBe('2 min');
    expect([45, 720, 18000, 259200].map(shortestSpan)).toEqual(['45s', '12m', '5h', '3d']);
  });

  it('writes the units in the picked language', () => {
    i18n.language = 'fr';
    expect(plain(spanText({ day: 2, hour: 4 }))).toBe('2j 4h');
    i18n.language = 'ko';
    expect(plain(spanText({ hour: 3, minute: 12 }))).toBe('3시간 12분');
    i18n.language = 'zh_tw';
    expect(plain(spanText({ minute: 5 }))).toContain('分鐘');
    i18n.language = 'tr';
    expect(plain(spanText({ hour: 3, minute: 5 }))).toBe('3 sa. 5 dk.');
  });

  it('is used for every length on screen', () => {
    // "21m 21s" glued together by hand stays English in every other language.
    const glued = /\}(?:d|h|m) \$\{[^}]*\}(?:h|m|s)`/;
    const left = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file) && !file.startsWith('integrations'))
      .filter((file) => glued.test(readFileSync(`src/${file}`, 'utf8')));
    expect(left).toEqual([]);
  });
});
