import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A query's `isError` is also true when only a refresh, or the next page,
 * failed. A page that answers it with "Couldn't load" throws away the list, or
 * the running game, people were looking at. `isLoadingError` means "failed and
 * nothing to show", which is what that screen is for.
 */
const STRAIGHT_TO_FAILED =
  /(?:\w+\.)*\bisError\b\s*(?:\?|&&)\s*\(?\s*(?:\/\/[^\n]*\n\s*)*<(?:LoadFailed|RequestLoadError|Failed)\b|if \((?:\w+\.)*isError\)\s*(?:\{\s*)?return\s*\(?\s*<(?:LoadFailed|RequestLoadError)\b|failed=\{(?:\w+\.)*isError\}/g;

/** Feeds: this only decides the look of their empty state. */
const EMPTY_STATE_ONLY = ['ImagesFeed.tsx', 'LiveFeed.tsx', 'ShortsFeed.tsx', 'TextFeed.tsx', 'VideosFeed.tsx']
  .map((name) => join('src/components/app/feeds', name));

const files = ['src/components', 'src/features', 'src/pages'].flatMap((root) =>
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.tsx') && !name.includes('.test.'))
    .map((name) => join(root, name)));

describe('a refresh that fails keeps what is on the page', () => {
  it('asks isLoadingError before it says "Couldn\'t load"', () => {
    const found = files
      .filter((file) => !EMPTY_STATE_ONLY.includes(file))
      .flatMap((file) => [...readFileSync(file, 'utf8').matchAll(STRAIGHT_TO_FAILED)]
        .map((match) => `${file}: ${match[0].replace(/\s+/g, ' ')}`));
    expect(found).toEqual([]);
  });
});
