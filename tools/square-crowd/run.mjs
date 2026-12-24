// Makes public/square/crowd.bin.gz and faces.webp from the arcade avatars. See README.md.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const swap = (code, from, to) => { if (!code.includes(from)) throw new Error(`avatar2.js changed: ${from}`); return code.replace(from, to); };
const bundle = await build({
  entryPoints: [path.join(here, 'bake.ts')], bundle: true, write: false, format: 'esm', logLevel: 'error',
  plugins: [{
    name: 'arcade', setup(it) {
      it.onResolve({ filter: /\.js\?v=/ }, args => ({ path: path.resolve(args.resolveDir, args.path.split('?')[0]) }));
      // The bake needs to know which part is which, and the clips themselves.
      it.onLoad({ filter: /avatar2\.js$/ }, args => {
        let code = fs.readFileSync(args.path, 'utf8');
        code = swap(code, "|| 'top';\n", "|| 'top';\n      o.userData = { ...o.userData, slot };\n");
        return { contents: swap(code, 'st.model = model;\n', 'st.model = model;\n    api.clips = kit.clips;\n'), loader: 'js' };
      });
    },
  }],
});
const server = http.createServer((request, reply) => {
  if (request.url === '/') { reply.setHeader('content-type', 'text/html'); reply.end('<script type=module src="/bake.js"></script>'); return; }
  if (request.url === '/bake.js') { reply.setHeader('content-type', 'text/javascript'); reply.end(bundle.outputFiles[0].contents); return; }
  const file = path.join(root, 'public/trenchstar-game', path.normalize(request.url.split('?')[0]));
  fs.readFile(file, (error, data) => { reply.statusCode = error ? 404 : 200; reply.end(data); });
}).listen(0);
const browser = await chromium.launch(), page = await browser.newPage();
page.on('pageerror', error => { console.error(error); process.exitCode = 1; });
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction('window.bake');
const made = await page.evaluate(detail => window.bake(detail), [0.42, 0.13, 0.028]);
const out = path.join(root, process.argv[2] ?? 'public/square');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'crowd.bin.gz'), gzipSync(Buffer.from(made.bin, 'base64'), { level: 9 }));
fs.writeFileSync(path.join(out, 'faces.webp'), Buffer.from(made.face.split(',')[1], 'base64'));
console.log(`${made.count.length} bodies, triangles at each detail:`, JSON.stringify(made.count));
await browser.close(); server.close();
