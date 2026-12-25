import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// A game folder the Worker sees first is read as a profile handle when the
// browser asks for HTML, so the game frame got the 404 page instead of the game.
const WORKER_HANDLED = new Set(['gods-eye-game']);

describe('arcade game folders', () => {
  const folders = readdirSync(join(process.cwd(), 'public'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name.endsWith('-game') && !WORKER_HANDLED.has(entry.name))
    .map(entry => entry.name);

  for (const config of ['wrangler.jsonc', 'wrangler.staging.jsonc']) {
    it(`${config} serves every game folder straight from assets`, () => {
      const text = readFileSync(join(process.cwd(), config), 'utf8');
      expect(folders.length).toBeGreaterThan(0);
      for (const folder of folders) expect(text).toContain(`"!/${folder}/*"`);
    });
  }
});
