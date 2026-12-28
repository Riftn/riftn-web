import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = (readdirSync('src', { recursive: true }) as string[])
  .map((file) => file.split('\\').join('/'))
  .filter((file) => /^(components\/app|pages\/app)\/.*\.tsx$/.test(file) && !file.includes('.test.'));

describe('loading shapes', () => {
  // A box with its own faint fill is cleared or lost on some themes. `theme-skeleton` is seen on all of them.
  it('use the shared fill, not one drawn by hand', () => {
    const drawn = files.flatMap((file) => readFileSync(`src/${file}`, 'utf8')
      .split('\n')
      .filter((line) => (line.match(/className=["{`][^>]*/g) ?? []).some((name) => /animate-pulse/.test(name)
        && /rounded-(lg|xl|2xl)\b/.test(name)
        && /(^|[\s"'`])bg-(white\/|zinc-\d)/.test(name)
        && !/data-skeleton-group/.test(line)))
      .map((line) => `${file}: ${line.trim().slice(0, 120)}`));
    expect(drawn).toEqual([]);
  });

  it('keep the big cover visible while it waits on the open dark theme', () => {
    expect(readFileSync('src/styles/legacy-open.css', 'utf8')).toContain('.show-hero:not([data-waiting])');
  });
});
