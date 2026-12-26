import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { bundleBoot } from './first-posts-plugin';
import { PAGE_CODE } from './page-list';
import { pictureIn, wordsIn } from './page-words';
import { listShapes } from '../data/list-bones';
import { PAGES_ALONE } from '../lib/home-code-route';
import type { BonesEntry, BonesLook } from '../data/page-bones-types';

const ALONE = new Set<string>(PAGES_ALONE);
const LOOKS = ['', 'scene-', 'immersive-'];

/**
 * One small file per page and screen size, `assets/page-<name>-<size>-<hash>.js`,
 * so a page weighs nothing on the others. It puts the page's shape on the
 * screen, asks for its first answers (src/boot/page-start.ts) and hands
 * index.html the list of its code (`__pageFiles`). A computer keeps its empty middle: its side panels are
 * drawn by the app. A page with none beside it (`wide`) is drawn there too.
 */
export interface PageStartFiles { hash: string; names: string[]; alone: string[]; files: Array<{ fileName: string; source: string }> }

/** `filesOf` gives what a page needs beyond the app (and its frame, unless the page stands alone), or null when the build has no code for it. */
export async function pageStartFiles(root: string, filesOf: (sources: string[], alone: boolean) => string[] | null, database: { url?: string; key?: string }): Promise<PageStartFiles> {
  const starts = new Map<string, string>();
  const startWith = async (fill = '') => {
    if (!starts.has(fill)) {
      const code = await bundleBoot(root, `import { startPage } from './src/boot/page-start';${fill && `import { ${fill} } from './src/boot/page-row';`} export const start = (page) => startPage(page${fill && `, ${fill}`});`, 'esm');
      const start = `(()=>{${code.replace(/export\s*\{\s*([\w$]+) as start\s*\};?\s*$/, 'window.__pageFiles=$1(')}`;
      if (!start.endsWith('(')) throw new Error('[page-code] src/boot/page-start.ts lost its export');
      starts.set(fill, start);
    }
    return starts.get(fill)!;
  };
  const shapes = new Map<string, Record<string, unknown>>();
  const shapesOf = (look: string) => {
    if (!shapes.has(look)) shapes.set(look, { ...JSON.parse(readFileSync(path.join(root, `src/data/page-bones/${look}.json`), 'utf8')), ...listShapes(look as BonesLook) });
    return shapes.get(look)!;
  };
  const sources: Array<[string, string]> = [];
  for (const [name, page] of Object.entries(PAGE_CODE)) {
    const alone = ALONE.has(name) || !!page.alone;
    const files = filesOf([page.code], alone);
    const more = page.opens ?? page.night;
    const full = more && filesOf([page.code, ...more.code], alone);
    if (!files || (more && !full)) throw new Error(`No code found for the page ${name} (${page.code})`);
    const bones = page.bones ?? name;
    const start = await startWith(page.fill);
    const opens = page.opens && { look: page.opens.look, files: full, fonts: page.opens.fonts, mine: `https://api.dehub.io/api/${page.opens.mine}` };
    const data = (page.data ?? []).filter((url) => !url.startsWith('rest/')).map((url) => `https://api.dehub.io/api/${url}`);
    const reads = !database.url || !database.key ? [] : (page.data ?? []).filter((url) => url.startsWith('rest/'))
      .map((url) => `${database.url}/${url}${url.endsWith('?') ? '' : '&'}apikey=${database.key}`);
    const row = page.row && database.url && database.key ? `${database.url}/rest/v1/${page.row}&apikey=${database.key}` : undefined;
    for (const size of ['phone', 'tablet', 'desktop']) {
      const sizes = size !== 'desktop' ? [size] : page.wide ? ['desktop', 'wide'] : [];
      const own = Object.fromEntries(sizes.flatMap((at) => LOOKS.map((look) => {
        const all = shapesOf(look + at);
        return [look + at, Object.fromEntries([bones, `${bones}@in`].filter((key) => all[key]).map((key) => [key, all[key]]))];
      })));
      const words = size === 'phone' && page.words ? Object.fromEntries(['', 'scene-'].map((look) => [look + size, wordsIn(shapesOf(look + size)[bones] as BonesEntry, page.words!)])) : undefined;
      const picture = size === 'phone' && page.picture ? Object.fromEntries(LOOKS.map((look) => [look + size, pictureIn(shapesOf(look + size)[bones] as BonesEntry, page.picture!)])) : undefined;
      sources.push([`${name}-${size}`, `${start}${JSON.stringify({ bones, size, shapes: own, data, reads, row, posts: page.posts, opens, words, picture, files,
        night: page.night && { files: full, pictures: size === 'phone' ? page.night.pictures : [] } })})})();`]);
    }
  }
  const hash = createHash('sha256').update(JSON.stringify(sources)).digest('hex').slice(0, 8);
  return {
    hash,
    names: Object.keys(PAGE_CODE),
    alone: Object.keys(PAGE_CODE).filter((name) => ALONE.has(name) || PAGE_CODE[name].alone),
    files: sources.map(([name, source]) => ({ fileName: `assets/page-${name}-${hash}.js`, source })),
  };
}
