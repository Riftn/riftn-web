import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A text box is a light wash on every theme (`Input` and `Textarea` have it by
 * themselves, a plain one takes `border-white/10 bg-white/5`). A black fill is
 * repainted page white on System Light, so the box vanishes beside the others.
 */
const LEFT_OUT = [
  // Written straight on the picture being edited.
  'features/post/components/ImageAnnotator.tsx',
  // Has its own light and dark classes side by side.
  'components/app/navigation/DesktopSidebar.tsx',
];
const FIELD = /<(input|textarea|Input|Textarea|SelectTrigger)\b/g;

function blackBoxes(source: string): number[] {
  const lines: number[] = [];
  for (const found of source.matchAll(FIELD)) {
    const rest = source.slice(found.index, found.index + 1500);
    const end = rest.search(/\/>|\n\s*>/);
    const tag = end < 0 ? rest : rest.slice(0, end);
    const classes = tag.match(/className=(?:"([^"]*)"|\{([^}]*)\})/);
    if (/(^|[\s'"`:])bg-black\//.test(classes?.[1] ?? classes?.[2] ?? '')) lines.push(source.slice(0, found.index).split('\n').length);
  }
  return lines;
}

describe('text boxes', () => {
  it('sees a black fill, also behind a theme or a state', () => {
    expect(blackBoxes('<Input className="pl-9 bg-black/60" />')).toEqual([1]);
    expect(blackBoxes('<input className="bg-white/5 [[data-theme=light]_&]:bg-black/[0.04]" />')).toEqual([1]);
    expect(blackBoxes('<input className="bg-white/5" />')).toEqual([]);
  });

  it('never has a black fill', () => {
    const files = readdirSync('src', { recursive: true })
      .map((file) => String(file).split('\\').join('/'))
      .filter((file) => file.endsWith('.tsx') && !file.includes('.test.') && !file.startsWith('components/editor/') && !LEFT_OUT.includes(file));
    const wrong = files.flatMap((file) => blackBoxes(readFileSync(join('src', file), 'utf8')).map((line) => `${file}:${line}`));
    expect(wrong).toEqual([]);
  });
});
