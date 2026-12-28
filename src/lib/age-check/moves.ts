import type { AgeMove } from '@/lib/api/dehub/age-check';
import type { FaceLandmarks } from '@/lib/studio/face-tracker';

/**
 * Spots a move from the face points, so the check moves on by itself the
 * moment someone smiles. It only sets the pace: the server looks at the photos
 * and decides whether the move was made.
 */
export interface FaceShape {
  mouthOpen: number;
  mouthWide: number;
  eyesOpen: number;
  /** Where the nose tip sits between forehead (0) and chin (1). Drops when the head tips back. */
  noseHeight: number;
}

const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export function shapeOf(p: FaceLandmarks): FaceShape {
  const height = gap(p[10], p[152]) || 1;
  const width = gap(p[234], p[454]) || 1;
  const eye = (top: number, bottom: number, left: number, right: number) => gap(p[top], p[bottom]) / (gap(p[left], p[right]) || 1);
  return {
    mouthOpen: gap(p[13], p[14]) / height,
    mouthWide: gap(p[61], p[291]) / width,
    eyesOpen: (eye(159, 145, 33, 133) + eye(386, 374, 362, 263)) / 2,
    noseHeight: (p[1].y - p[10].y) / ((p[152].y - p[10].y) || 1),
  };
}

/** True while the move is being made, against the same face looking straight ahead. */
export function making(move: AgeMove, now: FaceShape, rest: FaceShape): boolean {
  switch (move) {
    case 'smile': return now.mouthWide > rest.mouthWide * 1.14;
    case 'open_mouth': return now.mouthOpen > rest.mouthOpen + 0.13;
    case 'close_eyes': return now.eyesOpen < rest.eyesOpen * 0.5;
    case 'look_up': return now.noseHeight < rest.noseHeight - 0.09;
    // Hands aren't tracked: that step runs on its own timer.
    case 'raise_hand': return false;
  }
}

export type Placing = 'none' | 'many' | 'far' | 'close' | 'side' | 'ok';

/** Where the face is in the picture, so the check can say what to change. */
export function placing(faces: FaceLandmarks[]): Placing {
  if (faces.length !== 1) return faces.length ? 'many' : 'none';
  const p = faces[0];
  const height = Math.abs(p[152].y - p[10].y);
  if (height <= 0.28) return 'far';
  if (height >= 0.85) return 'close';
  return Math.abs(p[1].x - 0.5) < 0.16 && Math.abs(p[1].y - 0.5) < 0.2 ? 'ok' : 'side';
}

/**
 * True when the whole picture is too dark to read. It looks at the room, never
 * at the face alone: a darker face in a lit room is not a dark picture.
 */
export function tooDark(pixels: Uint8ClampedArray): boolean {
  let bright = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2] > 50) bright++;
  }
  return bright < pixels.length / 4 * 0.12;
}
