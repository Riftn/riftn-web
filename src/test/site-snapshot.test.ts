import { test, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { writeSnapshot } from '../build/site-snapshot.mjs';

test('standby copy includes the original shell and checksums for all static files', () => {
  const root = mkdtempSync(join(tmpdir(), 'site-snapshot-'));
  try {
    const file = (name: string, value: string) => writeFileSync(join(root, name), value);
    file('version.json', '{"id":"deadbeef"}');
    file('index.html', '<html>');
    mkdirSync(join(root, 'assets'));
    file('assets/app.js', 'abc');
    mkdirSync(join(root, '.well-known'));
    file('.well-known/apple-app-site-association', '{"applinks":{}}');
    file('_headers', 'control');
    expect(writeSnapshot(root)).toBe(4);
    const { files, id, packs } = JSON.parse(readFileSync(join(root, 'media/site-snapshot.json'), 'utf8'));
    expect(packs).toHaveLength(1);
    const [digest, length, indices] = packs[0];
    const packed = readFileSync(join(root, 'media/standby-packs', digest + '.bin'));
    expect(packed.length).toBe(length);
    expect(createHash('sha256').update(packed).digest('hex')).toBe(digest);
    expect(indices.map((i: number) => files[i][0])).toContain('.well-known/apple-app-site-association');
    expect(gunzipSync(packed)).toEqual(Buffer.concat(indices.map((i: number) => readFileSync(join(root, files[i][0])))));
    expect(id).toBe('deadbeef');
    expect(files).toContainEqual(['assets/app.js', 3,
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad']);
    const shell = files.find(([name]: [string]) => name === 'index.html');
    expect(Buffer.from(shell[3], 'base64').toString()).toBe('<html>');
    symlinkSync('assets/app.js', join(root, 'linked'));
    expect(() => writeSnapshot(root)).toThrow('Unexpected site output');
    file('.assetsignore', 'assets/app.js');
    expect(() => writeSnapshot(root)).toThrow('exclusions');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
