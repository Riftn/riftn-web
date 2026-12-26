/**
 * Builds the Street Slayer engine into public/street-slayer-game:
 *   slayer.<hash>.js  one classic script (the frame is sandboxed with no origin,
 *                     so a single non-module file is the least that can go wrong)
 *   play.html         the page the arcade loads
 *
 * Run: node packages/street-slayer/build.mjs   (after atlas.mjs if the art changed)
 */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../public/street-slayer-game');

const result = await build({
  entryPoints: [resolve(here, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
  legalComments: 'none',
});
const code = result.outputFiles[0].contents;
const hash = createHash('sha256').update(code).digest('hex').slice(0, 10);
const name = `slayer.${hash}.js`;
// The folder is cached for a day (public/_headers), so a play.html from the
// last deploy may still be asking for the bundle it was built with. Keep the
// two before this one; drop anything older.
const older = readdirSync(out)
  .filter((f) => /^slayer\.[0-9a-f]+\.js$/.test(f) && f !== name)
  .sort((a, b) => statSync(resolve(out, b)).mtimeMs - statSync(resolve(out, a)).mtimeMs);
for (const f of older.slice(2)) unlinkSync(resolve(out, f));
writeFileSync(resolve(out, name), code);
const html = readFileSync(resolve(here, 'play.template.html'), 'utf8').replace('__BUNDLE__', name);
writeFileSync(resolve(out, 'play.html'), html);
console.log(`${name} ${(code.length / 1024).toFixed(1)} KB, play.html written`);
