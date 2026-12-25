/**
 * What HQ chat shows. Your own words appear the moment you send them and are
 * matched with the server's copy when it comes back, however late that is and
 * whichever way it comes: as the line itself, or in the recent lines a floor
 * sends when you walk (back) in.
 */
export type Said = {
  /** This page's own number, always growing, so newer is always higher. */
  id: number;
  /** The server's number. It starts again when the server does. */
  no?: number;
  from: string; name: string; text: string; did?: 'wave' | 'dance';
  /** Not on everyone's screen yet. */
  sending?: boolean;
};
export type Heard = { id: number; from: string; name: string; text: string };

export const KEEP = 60;
const next = (lines: Said[]) => lines.reduce((top, { id }) => Math.max(top, id), 0) + 1;

/** Lines from the server, added once each. `mine` is every id you have had on the floor. */
export function hear(lines: Said[], heard: Heard[], mine: ReadonlySet<string>): Said[] {
  const all = [...lines];
  for (const { id: no, from, name, text } of heard) {
    if (all.some(line => line.no === no && line.text === text)) continue;
    const own = mine.has(from) ? all.findIndex(line => line.no === undefined && !line.did && (!line.from || mine.has(line.from)) && line.text === text) : -1;
    if (own >= 0) all[own] = { ...all[own], no, sending: false };
    else all.push({ id: next(all), no, from, name, text });
  }
  return all.slice(-KEEP);
}

/** Your words, on screen before anyone else has them. */
export const write = (lines: Said[], from: string, text: string): Said[] =>
  [...lines, { id: next(lines), from, name: '', text, sending: true }].slice(-KEEP);

/** An answer from one of the team. Only you asked, so only you see it. */
export const note = (lines: Said[], name: string, text: string): Said[] =>
  [...lines, { id: next(lines), from: 'team ' + name, name, text }].slice(-KEEP);

/** The oldest line of yours saying `text` that is still on its way has arrived, or was turned down. */
export function settle(lines: Said[], text: string, arrived: boolean): Said[] {
  const at = lines.findIndex(line => line.sending && line.text === text);
  if (at < 0) return lines;
  return arrived ? lines.map((line, i) => i === at ? { ...line, sending: false } : line) : lines.filter((_, i) => i !== at);
}

/** A wave or a celebration. Doing it again moves the line, it does not fill the chat. */
export const act = (lines: Said[], from: string, name: string, did: 'wave' | 'dance'): Said[] =>
  [...lines.filter((line, i) => line.did !== did || line.from !== from || i < lines.length - 1), { id: next(lines), from, name, text: '', did }].slice(-KEEP);
