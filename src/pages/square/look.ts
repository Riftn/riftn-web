import type { Look } from './wire';

/**
 * What someone wears: a body, a face, then a colour for skin, hair, top, trim,
 * trousers, shoes and hat. Eleven numbers, the last two kept for later.
 */
export const BODIES = 12, FACES = 16;
const skin = [0xffe0c8, 0xf6c9a4, 0xe8b087, 0xc98a5e, 0xa66b43, 0x7c4a2d, 0x54301e];
const hair = [0x17131a, 0x241a18, 0x3a2519, 0x54331f, 0x7a4f2c, 0xb98a52, 0xd9c7a4, 0x8b8d99, 0x6f5bd0, 0xd06a8c];
const cloth = [0x20242f, 0x343b4d, 0x59606f, 0xc9ccd2, 0x8a7560, 0x3d4a3e, 0x5b2f35, 0x27364f, 0xa89a88, 0x6d5a78, 0x3f6f8f, 0xb0593f, 0xc99a3c, 0x4b8a6b];
const KEY = 'riftn.square.look';

const pick = (from: number[], roll: () => number) => from[Math.floor(roll() * from.length)];

export function randomLook(roll: () => number = Math.random): Look {
  return [
    Math.floor(roll() * BODIES), Math.floor(roll() * FACES), pick(skin, roll), pick(hair, roll),
    pick(cloth, roll), pick(cloth, roll), pick(cloth.slice(0, 10), roll), pick(cloth, roll), pick(cloth, roll), 0, 0,
  ];
}

export function myLook(): Look {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (Array.isArray(saved) && saved.length === 11 && saved.every(Number.isInteger)) return saved;
  } catch { /* nothing saved yet */ }
  return wear(randomLook());
}

export function wear(look: Look): Look {
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* private window: it lasts this visit */ }
  return look;
}
