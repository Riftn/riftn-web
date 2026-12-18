import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeSnapshot } from './site-snapshot.mjs';

test('snapshot contains the original shell and a checksum for each static file', t => {
  const root = mkdtempSync(join(tmpdir(), 'site-snapshot-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = (name, value) => writeFileSync(join(root, name), value);
  file('version.json', '{"id":"deadbeef"}');
  file('index.html', '<html>');
  file('app.js', 'abc');
  file('_headers', 'control');
  assert.equal(writeSnapshot(root), 3);
  const { files, id } = JSON.parse(readFileSync(join(root, 'media/site-snapshot.json')));
  assert.equal(id, 'deadbeef');
  assert.deepEqual(files.find(row => row[0] === 'app.js'), ['app.js', 3,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad']);
  assert.equal(Buffer.from(files.find(row => row[0] === 'index.html')[3], 'base64').toString(), '<html>');
  symlinkSync('app.js', join(root, 'linked'));
  assert.throws(() => writeSnapshot(root), /Unexpected site output/);
  file('.assetsignore', 'app.js');
  assert.throws(() => writeSnapshot(root), /exclusions/);
});
