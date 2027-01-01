import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { TAG_MAX, tagWidth } from './tag-width';

const folder = resolve(__dirname, '../../../i18n/locales');
const kinds = ['moment', 'stage', 'stream', 'lobby', 'square', 'replay', 'mint', 'event', 'post', 'tv'];

it('has a word for every kind that fits under a face, in every language', () => {
  const wrong = readdirSync(folder).filter(name => name.endsWith('.json')).flatMap(name => {
    const words = JSON.parse(readFileSync(resolve(folder, name), 'utf8')).stories?.tag ?? {};
    return kinds.filter(kind => !words[kind] || tagWidth(words[kind]) > TAG_MAX).map(kind => `${name} ${kind}: ${words[kind] ?? 'missing'}`);
  });
  expect(wrong, `Use a shorter word, at most ${TAG_MAX}px wide`).toEqual([]);
});

it('knows a word that is too wide', () => {
  for (const word of ['Acuñación', 'Repetición', 'Événement', 'Трансляция', 'தொலைக்காட்சி', 'ストーリー']) expect(tagWidth(word), word).toBeGreaterThan(TAG_MAX);
});
