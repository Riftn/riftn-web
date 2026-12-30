import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Only after the browser refused the picked language. */
const FALLBACK = new Set([
  'lib/last-seen.ts',
  'components/app/badge-showcase/StreamerShowcase.tsx',
  'components/app/live/StreamerLevelCard.tsx',
]);
const files = (readdirSync('src', { recursive: true }) as string[])
  .map((name) => name.split('\\').join('/'))
  .filter((name) => /\.tsx?$/.test(name) && !/\.test\.|^test\//.test(name) && !FALLBACK.has(name));

/** `[]` and `undefined` mean the language of the device, not the one picked in Riftn. */
const DAY = /toLocale(?:Date|Time)String\(\s*(?:\[\]|undefined)?\s*[,)]/;
const BOTH = /toLocaleString\(\s*(?:\[\]|undefined)\s*,\s*\{[^}]*\b(?:month|weekday|hour|dateStyle|timeStyle)\b/;

describe('dates on screen', () => {
  it('are written in the language picked in Riftn', () => {
    const wrong = files.filter((name) => {
      const source = readFileSync(join('src', name), 'utf8');
      return DAY.test(source) || BOTH.test(source);
    });
    expect(wrong).toEqual([]);
  });
});
