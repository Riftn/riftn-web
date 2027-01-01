import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const PALE = /text-(emerald|green|amber|yellow|orange|rose|red|sky|blue|violet|purple|teal|cyan|pink|indigo|lime|fuchsia)-(50|100)(?!\d)/;
// Dark on every theme (a game table, a night picture, the editor), or painted by the button kit.
const DARK = ['components/editor/', 'components/ui/button.tsx', 'components/app/cards/TipGemIcon.tsx', 'pages/ArcadeOkeyPage.tsx', 'pages/app/SettingsPage.tsx'];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return entry.name.endsWith('.tsx') && !entry.name.includes('.test.') ? [path] : [];
  });
}

it('coloured words start at shade 200, which the light themes turn dark', () => {
  // "@name is not taken" was shade 100: pale green on pale green, nothing to read.
  const pale = [...files(join(root, 'components')), ...files(join(root, 'pages'))]
    .map((path) => path.slice(root.length + 1).replace(/\\/g, '/'))
    .filter((path) => !DARK.some((dark) => path.startsWith(dark)) && PALE.test(readFileSync(join(root, path), 'utf8')));
  expect(pale).toEqual([]);
});
