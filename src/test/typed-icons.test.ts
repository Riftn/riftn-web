import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

// A typed sign (×, ›, ▾, ●) sits off centre and changes with the phone's own font. Buttons and marks use the icon set.
const SIGN = /(?:>\s*|\}\s+)(?:×|✕|✖|▾|›|‹|→|←|●|⋮|☰|🔇|🔊|🖼|👑|🥈|🥉)[\uFE0E\uFE0F]?\s*<\//u;
// Drawn picture of an old screen, not a control.
const DRAWN = new Set(['components/app/home-intro/HomeIntroPanel.tsx']);

it('controls use the icon set, not a typed sign', () => {
  const typed = (readdirSync('src', { recursive: true }) as string[])
    .map((file) => file.split('\\').join('/'))
    .filter((file) => /^(components|pages|features)\/.*\.tsx$/.test(file) && !/\.test\.|components\/editor\/|StateGallery/.test(file) && !DRAWN.has(file))
    .flatMap((file) => readFileSync(`src/${file}`, 'utf8').split('\n')
      .filter((line) => SIGN.test(line) && !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line))
      .map((line) => `${file}: ${line.trim().slice(0, 120)}`));
  expect(typed).toEqual([]);
});
