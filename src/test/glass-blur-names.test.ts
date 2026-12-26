import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sheets = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? sheets(join(dir, entry.name)) : entry.name.endsWith('.css') ? [join(dir, entry.name)] : []);

// Calls draw over moving video, where the blur is left to iPhones.
const VIDEO = ['call-stage.css'];

describe('frosted glass', () => {
  // The build writes the Safari name itself. Written by hand after the standard
  // one, it replaces it, and every other browser shows the scene sharp.
  it('never ends on the Safari name of the blur', () => {
    const lost = sheets('src').filter(file => !VIDEO.some(name => file.endsWith(name))).flatMap(file =>
      [...readFileSync(file, 'utf8').matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap(([, selector, body]) => {
        const names = [...body.matchAll(/(-webkit-)?backdrop-filter:\s*([^;]+)/g)];
        const last = names.at(-1);
        return names.length > 1 && last?.[1] && !last[2].includes('none') ? [`${file}: ${selector.trim().slice(-80)}`] : [];
      }));
    expect(lost).toEqual([]);
  });
});
