// The static site can be reconstructed without a second install and build.
// Run before carrying retired assets, which do not belong to this revision.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function writeSnapshot(root) {
  const { id } = JSON.parse(readFileSync(join(root, 'version.json'), 'utf8'));
  if (typeof id !== 'string' || !/^[a-f0-9]{8,40}$/.test(id)) throw Error('Invalid release id');
  if (existsSync(join(root, '.assetsignore'))) throw Error('Check asset exclusions first');
  const files = [];
  let htmlBytes = 0;
  function walk(dir) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = dir + entry.name;
      if (['_headers', '_redirects', 'deploy-assets.json', 'media/site-snapshot.json'].includes(path)) continue;
      if (entry.name.startsWith('.') && path !== '.well-known') throw Error('Unexpected hidden path');
      if (entry.isDirectory()) { walk(path + '/'); continue; }
      if (!entry.isFile() || /\.(?:map|pem|key)$/i.test(path) || path === '_worker.js')
        throw Error('Unexpected site output');
      const data = readFileSync(join(root, path));
      const digest = createHash('sha256').update(data).digest('hex');
      // Workers rewrite HTML and redirect .html URLs. Keep the public shells
      // verbatim so fallback routes can serve the original static document.
      const row = [path, data.length, digest];
      if (path.endsWith('.html')) {
        if (path !== 'index.html' && !existsSync(join('public', path))) throw Error('Unexpected HTML output');
        htmlBytes += data.length;
        if (htmlBytes > 12 * 1024 * 1024) throw Error('Too much HTML');
        row.push(data.toString('base64'));
      }
      files.push(row);
    }
  }
  walk('');
  if (!files.some(([path]) => path === 'index.html')) throw Error('Missing site shell');
  const payload = JSON.stringify({ format: 1, id, files });
  if (Buffer.byteLength(payload) > 20 * 1024 * 1024) throw Error('Snapshot too large');
  mkdirSync(join(root, 'media'), { recursive: true });
  writeFileSync(join(root, 'media/site-snapshot.json'), payload, { flag: 'wx' });
  return files.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log('[standby] files:', writeSnapshot(resolve('dist')));
  } catch (error) {
    // A missing snapshot must not interrupt delivery of the main site.
    console.warn('[standby] snapshot unavailable:', error.message);
  }
}
