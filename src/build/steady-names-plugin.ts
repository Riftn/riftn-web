import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { bundleBoot } from './first-posts-plugin';
import { phoneMixerAsset } from './phone-mixer-asset';
import { hashOf, listScript, nameByText, REFERENCE, shortNames, type Chunk } from './steady-names';

/** Files a page starts with (src/build/page-code.ts). They carry one name part together. */
const PAGE_FILE = /^(page-.*)-([0-9a-f]{8})\.js$/;

/** Renames the written files (steady-names.ts says why) and puts their list in index.html. Goes last. */
export function steadyNamesPlugin(root: string): Plugin {
  let short = new Map<string, string>();
  let libraries = new Set<string>();
  return {
    name: 'steady-names',
    apply: 'build',
    enforce: 'post',
    // The app opens its own document without the site's list of chunk names.
    async buildStart() {
      this.emitFile(await phoneMixerAsset(root));
    },
    // The bundler's own helper asks for a page's files before the page needs
    // them, by link, and a link does not go through the browser's list.
    transform(code, id) {
      if (!id.endsWith('vite/preload-helper.js')) return;
      const address = 'return "/"+dep';
      if (!code.includes(address)) throw new Error('[steady-names] the preload helper changed');
      return { code: code.replace(address, 'return window.__codeUrl?window.__codeUrl(dep):"/"+dep'), map: null };
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        short = shortNames(bundle as unknown as Record<string, Chunk>, root);
        libraries = new Set(Object.values(bundle).filter(file => file.type === 'chunk' &&
          file.moduleIds.every(id => id.includes('/node_modules/') || id.startsWith('\0'))).map(file => path.posix.basename(file.fileName)));
      },
    },
    writeBundle: {
      order: 'post',
      sequential: true,
      async handler({ dir }) {
        const assets = path.join(dir!, 'assets');
        const page = path.join(dir!, 'index.html');
        const read = (file: string) => readFileSync(path.join(assets, file), 'utf8');
        const { files, list } = nameByText(new Map([...short.keys()].map(file => [file, read(file)])), short, file => libraries.has(file));
        for (const [file, { name, text }] of files) {
          unlinkSync(path.join(assets, file));
          writeFileSync(path.join(assets, name), text);
        }
        const withNames = (text: string) => text.replace(REFERENCE, (all, start, name) => start + (files.get(name)?.name ?? name));

        const starts = readdirSync(assets).filter(file => PAGE_FILE.test(file)).map(file => ({ file, text: withNames(read(file)) }));
        const before = starts[0]?.file.match(PAGE_FILE)![2];
        const after = createHash('sha256').update(JSON.stringify(starts)).digest('hex').slice(0, 8);
        for (const { file, text } of starts) {
          unlinkSync(path.join(assets, file));
          writeFileSync(path.join(assets, file.replace(PAGE_FILE, `$1-${after}.js`)), text);
        }

        const names = JSON.stringify(Object.fromEntries([...list].sort()));
        const id = hashOf(names);
        writeFileSync(path.join(assets, `names-${id}.json`), names);
        const waits = await bundleBoot(root, "import { waitForNames } from './src/boot/code-names'; waitForNames(window);", 'iife');
        const put = (html: string, at: string, script: (found: string) => string) => {
          if (html.split(at).length !== 2) throw new Error(`[steady-names] index.html needs exactly one ${at}`);
          return html.replace(at, script);
        };
        let html = withNames(readFileSync(page, 'utf8'));
        if (before) html = put(html, `{"h":"${before}"`, () => `{"h":"${after}"`);
        html = put(html, '<!-- code-names -->', () => listScript(list, id));
        html = html.replace('<script', () => `<script>${waits}</script>\n    <script`);
        writeFileSync(page, html);
        console.log(`[steady-names] ${files.size} files named after their text, ${list.size} in the page's list`);
      },
    },
  };
}
