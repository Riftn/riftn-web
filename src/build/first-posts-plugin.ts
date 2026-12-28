import path from 'path';
import { build } from 'esbuild';
import { defaultCoverFiles, type BuiltFile } from './default-covers';
import { frontGuide, rewrittenGuides } from './rewritten-guides';

/** Where index.html wants the first posts code: right after #root. */
const MARKER = '<!-- first-posts -->';

/**
 * Puts src/boot/first-posts.ts into index.html as one small inline script.
 *
 * It is bundled on its own because it has to run before any file of the app is
 * there. It shares the app's picture addresses and shapes by importing the
 * same helpers; everything else those modules import is dropped unless used.
 * A post link's code files are asked for right after it, so they can wait
 * their turn behind the post.
 */
export function firstPostsPlugin(root: string, database: { url?: string; key?: string } = {}) {
  return [{
    name: 'first-posts',
    transformIndexHtml: {
      order: 'pre' as const,
      async handler(html: string) {
        if (!html.includes(MARKER)) throw new Error('[first-posts] index.html lost its marker');
        const code = (await bundleFirstPosts(root)).replace('%PUBLIC_DATABASE%', database.url && database.key ? `${database.url} ${database.key}` : '');
        console.log(`[first-posts] ${(code.length / 1024).toFixed(1)} KB inlined`);
        return html.replace(MARKER, () => `<script data-first-posts-code>try{${code}}catch(e){}window.__postCode&&__postCode()</script>`);
      },
    },
  }, {
    name: 'first-posts-covers',
    transformIndexHtml: {
      order: 'post' as const,
      handler: (html: string, { bundle }: { bundle?: Record<string, unknown> }) =>
        html.replace('%DEFAULT_COVERS%', bundle ? defaultCoverFiles(bundle as Record<string, BuiltFile>).join(' ') : ''),
    },
  }];
}

export const bundleFirstPosts = (root: string) =>
  bundleBoot(root, `import { startFirstPosts } from './src/boot/first-posts'; import { startFirstArticle } from './src/boot/first-article'; 'bootDocs' in document.documentElement.dataset ? startFirstArticle(${JSON.stringify(rewrittenGuides(root))}, ${JSON.stringify(frontGuide(root))}) : startFirstPosts();`, 'iife');

/** Bundles code that runs before any file of the app is there. */
export async function bundleBoot(root: string, contents: string, format: 'iife' | 'esm'): Promise<string> {
  const empty = Object.fromEntries(['.webp', '.png', '.jpg', '.svg', '.css', '.mp3', '.json'].map(type => [type, 'empty' as const]));
  const result = await build({
    absWorkingDir: root,
    stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true,
    minify: true,
    write: false,
    format,
    target: 'es2020',
    logLevel: 'silent',
    alias: { '@': path.join(root, 'src') },
    define: { 'import.meta.env': '{}' },
    loader: empty,
    plugins: [{
      // Unused helpers must not bring their own imports along.
      name: 'only-what-is-used',
      setup(b) {
        b.onResolve({ filter: /.*/ }, async args => {
          if (args.pluginData === 'resolved' || args.kind === 'entry-point') return;
          const found = await b.resolve(args.path, { resolveDir: args.resolveDir, kind: args.kind, importer: args.importer, pluginData: 'resolved' });
          return found.errors.length ? { path: args.path, external: true, sideEffects: false } : { ...found, sideEffects: args.importer === '<stdin>' };
        });
      },
    }],
  });
  const code = result.outputFiles[0].text.trim();
  if (/\brequire\(|import\.meta|<\/script/i.test(code)) throw new Error('[first-posts] an early script needs a file of the app');
  return code;
}
