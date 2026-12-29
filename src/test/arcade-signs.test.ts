import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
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
