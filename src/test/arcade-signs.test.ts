import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { arcadePictures } from '@/build/arcade-pictures';
import { fresh } from '@/components/app/arcade/arcade-view';
import { readSign } from '@/components/app/arcade/street/signs';
import { GAME_FACTS } from '@/config/arcade-finder';

const FOLDER = 'public/arcade/signs', drawings = readdirSync(FOLDER);

it('has a lit sign for every game', () => {
  expect(Object.keys(GAME_FACTS).filter((id) => !drawings.includes(`${id}.svg`))).toEqual([]);
});

it.each(drawings)('reads every part of %s', (name) => {
  const svg = readFileSync(`${FOLDER}/${name}`, 'utf8'), sign = readSign(svg)!;
  expect(sign.parts).toHaveLength(svg.split('<path').length - 1);
  expect(sign.parts.some(({ lamp }) => lamp > 0)).toBe(true);
  for (const { rings, top, foot, ...rest } of sign.parts) expect([...top, ...foot, ...Object.values(rest), ...rings.flat(2)].every(Number.isFinite)).toBe(true);
  // Small enough for a phone to draw twice, once in the puddles.
  expect(sign.parts.flatMap(({ rings }) => rings.flat()).length).toBeLessThan(4000);
});

it('leaves a page that is not a sign alone', () => {
  expect(readSign('<!doctype html><title>Riftn</title>')).toBeNull();
});

it('puts the real Smashed logo on its sign, not a redrawn one', () => {
  const { picture, width, height } = readSign(readFileSync(`${FOLDER}/smashed.svg`, 'utf8'))!;
  expect(picture!.src).toMatch(/^data:image\/webp;base64,/);
  // The logo is 1200 by 303. It fills the plate and is not stretched.
  expect(picture!.width / picture!.height).toBeCloseTo(1200 / 303, 2);
  expect(picture!.width / width).toBeGreaterThan(0.95);
  expect(picture!.height / height).toBeGreaterThan(0.9);
});

it('gives a changed sign a new address, so nobody keeps the old one', () => {
  const marks = arcadePictures('public/arcade');
  for (const name of drawings) expect(marks[`/arcade/signs/${name}`], name).toMatch(/^[0-9a-f]{8}$/);
  vi.stubGlobal('__ARCADE_PICTURES__', marks);
  expect(fresh('/arcade/signs/smashed.svg')).toBe(`/arcade/signs/smashed.svg?v=${marks['/arcade/signs/smashed.svg']}`);
  expect(fresh('/arcade/signs/made-by-somebody.svg')).toBe('/arcade/signs/made-by-somebody.svg');
  vi.unstubAllGlobals();

  const folder = mkdtempSync(join(tmpdir(), 'signs-'));
  mkdirSync(join(folder, 'signs'));
  for (const name of ['street-wide.webp', 'street-tall.webp', 'signs/one.svg']) writeFileSync(join(folder, name), 'before');
  const before = arcadePictures(folder)['/arcade/signs/one.svg'];
  writeFileSync(join(folder, 'signs/one.svg'), 'after');
  expect(arcadePictures(folder)['/arcade/signs/one.svg']).not.toBe(before);
  rmSync(folder, { recursive: true });

  // Pictures under a fixed address may not be kept for good either.
  expect(readFileSync('public/_headers', 'utf8').split('\n/arcade/*\n')[1].split('\n')[0]).not.toContain('immutable');
});

it('puts the real Last Chad Standing logo on its sign', () => {
  const { picture, width } = readSign(readFileSync(`${FOLDER}/last-chad-standing.svg`, 'utf8'))!;
  expect(picture!.width / picture!.height).toBeCloseTo(1400 / 276, 2);
  expect(picture!.width / width).toBeGreaterThan(0.95);
});

it('puts the real Chartopia logo on its sign', () => {
  const { picture, width } = readSign(readFileSync(`${FOLDER}/trenchstar.svg`, 'utf8'))!;
  expect(picture!.width / picture!.height).toBeCloseTo(1400 / 280, 2);
  expect(picture!.width / width).toBeGreaterThan(0.95);
});

it('carries nothing but the picture inside a sign', () => {
  for (const file of readdirSync(FOLDER).filter((name) => name.endsWith('.svg'))) {
    const src = readSign(readFileSync(`${FOLDER}/${file}`, 'utf8'))?.picture?.src;
    if (src?.startsWith('data:image/webp')) expect(atob(src.split(',')[1]), file).not.toMatch(/C2PA|EXIF|XMP /);
  }
});
