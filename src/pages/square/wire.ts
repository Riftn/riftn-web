/** What the square's server sends (riftn-backend src/square/square.engine.ts packs it). */

export type Look = number[];
/** x, z, facing in radians, and 0 still, 1 walking, 2 running, 3 on a scooter. */
export type Pose = [x: number, z: number, face: number, move: number];
export type Card = [n: number, name: string, look: Look, pose: Pose];
export type Hall = { host: number; name: string; title: string; since: number; here: number; still: string | null };
export type Corner = { x: number; z: number; s: number; tint: string; /** Which way it faces, where that is not the middle of the square. */ face?: number };
/** One line of chat. An earlier one also has the time it was written, and says whether it was yours: numbers of people are used again. */
export type Line = { id: number; n: number; name: string; text: string; at?: number; sentAt?: number; own?: boolean; face?: { address: string; avatar: string | null }; /** Written to one person only. */ to?: { n: number; name: string }; /** Written to the people in your group. */ group?: true };
export type Earlier = Omit<Line, 'n'>;
export type Step = { n: number; pose: Pose; emote: number };

const ORIGIN = 64;
export const emotes = ['wave', 'clap', 'heart', 'laugh', 'fire', 'dance'] as const;
/** The same, as people see them. */
export const reactions = [['wave', '👋'], ['clap', '👏'], ['heart', '❤️'], ['laugh', '😂'], ['fire', '🔥'], ['dance', '💃']] as const;

/** A week of reading back is kept up to here, so that the page stays light. */
export const KEEP = 1000;
/** The newest line under what is there. */
export function added(lines: Line[], said: Line): Line[] {
  if (lines.some(line => line.id === said.id)) return lines;
  const next = [...lines, said];
  if (next.length > 1 && next[next.length - 2].id > said.id) next.sort((a, b) => a.id - b.id);
  return next.slice(-KEEP);
}
/** Not for everyone: a whisper, or words to your group. */
export const isPrivate = ({ to, group }: Line) => !!to || !!group;
/** A live event's timestamp is separate from the history marker used by the world. */
export function messageTime(line: Line): number | undefined {
  const at = line.at ?? line.sentAt ?? (line.id >= 1e12 ? line.id : undefined);
  return at !== undefined && Number.isFinite(at) && at >= 0 && at <= 8.64e15 ? at : undefined;
}
export function lineIsMine(line: Line, n: number): boolean {
  return line.own ?? (line.at === undefined && n > 0 && line.n === n);
}
export function latestLiveLine(lines: Line[]): number {
  return lines.reduce((last, line) => line.at !== undefined ? last : Math.max(last, line.id), 0);
}
const CHAT_NAME_COLORS = ['#96E6FF', '#FFD3A6', '#9EF4CE', '#E1C5FF', '#FFBBD5', '#FFEB96'];
/** The palette used over Riftn live streams. */
export function chatNameColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return CHAT_NAME_COLORS[hash % CHAT_NAME_COLORS.length];
}
/** What was written before you came goes in among what you heard yourself, each line once and in order. */
export function recalled(lines: Line[], past: Earlier[]): Line[] {
  const known = new Set(lines.map(({ id }) => id));
  return [...past.filter(({ id }) => !known.has(id)).map(line => ({ ...line, n: 0 })), ...lines].sort((a, b) => a.id - b.id).slice(-KEEP);
}

const bytes = (packed: string) => {
  const raw = Uint8Array.from(atob(packed), letter => letter.charCodeAt(0));
  return new DataView(raw.buffer);
};

/** People moving nearby: number, place, facing, how they move, and an emote (its place in the list, from one). */
export function near(packed: string): Step[] {
  const data = bytes(packed);
  return Array.from({ length: Math.floor(data.byteLength / 8) }, (_, i) => ({
    n: data.getUint16(i * 8, true),
    pose: [
      data.getUint16(i * 8 + 2, true) / 50 - ORIGIN, data.getUint16(i * 8 + 4, true) / 50 - ORIGIN,
      data.getUint8(i * 8 + 6) / 255 * Math.PI * 2, data.getUint8(i * 8 + 7) & 3,
    ],
    emote: data.getUint8(i * 8 + 7) >> 2,
  }));
}

/** Everyone who moved lately, to half a metre. */
export function far(packed: string): { n: number; x: number; z: number }[] {
  const data = bytes(packed);
  return Array.from({ length: Math.floor(data.byteLength / 4) }, (_, i) => ({
    n: data.getUint16(i * 4, true), x: data.getUint8(i * 4 + 2) / 2 - ORIGIN, z: data.getUint8(i * 4 + 3) / 2 - ORIGIN,
  }));
}
