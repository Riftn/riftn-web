import type { CSSProperties } from 'react';

/**
 * Each voice room's own colour pair, used by the Colourful theme
 * (styles/colourful.css) to paint its card, glow and Join key. Picked from the
 * room id so a room keeps the same colour everywhere it shows (live list, past
 * rooms, the room itself) and on web and app alike (riftn-mobile
 * libs/stageRoomColour.ts holds the same list and hash). Other themes ignore it.
 */
export const STAGE_ROOM_COLOURS: readonly (readonly [string, string])[] = [
  ['#7b4dff', '#ff4fa3'],
  ['#ff7a2f', '#ffc83d'],
  ['#1fa8ff', '#2ee6b0'],
  ['#ff3d6e', '#a44dff'],
  ['#2fd06f', '#1fb6ff'],
  ['#ff4fa3', '#ff9a3c'],
];

export function stageRoomColours(id: string | number | null | undefined): readonly [string, string] {
  const key = String(id ?? '');
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return STAGE_ROOM_COLOURS[h % STAGE_ROOM_COLOURS.length];
}

/** Inline CSS variables for a room's card: --room-a / --room-b. */
export function stageRoomStyle(id: string | number | null | undefined): CSSProperties {
  const [a, b] = stageRoomColours(id);
  return { ['--room-a' as string]: a, ['--room-b' as string]: b } as CSSProperties;
}
