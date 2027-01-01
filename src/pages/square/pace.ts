/** What there is to see beside the sharpness: 0 with wet reflections and glow, 1 without the reflections, 2 without the glow too. */
export type Light = 0 | 1 | 2;
/** How sharp the square is drawn. limit: the longest a picture may take before the next one down is tried. */
export type Way = { ratio: number; limit: number };

/** Every sharpness there is, best first. */
export function looks(sharpest: number, finger: boolean): Way[] {
  // A phone that shows some pictures for one beat and some for two looks shakier than one that is a little less sharp.
  const soft = finger ? 21 : 20.5, last = finger ? 27 : 29, all = [sharpest, ...[1.25, 1, 0.85, 0.72, 0.6].filter(ratio => ratio < sharpest - 0.05)];
  return all.map((ratio, i) => ({ ratio, limit: i < all.length - 1 ? soft : last }));
}

/** How many seconds the light may still change in. After that it stays as it is until you leave: a floor that shines and then does not is the one thing everybody sees. */
const SETTLE = 14;

/**
 * Keeps the square smooth. Give it how long each picture took. When they take too
 * long it draws less sharply, but only for as long as that helps: a computer that
 * is busy with something else gets its good picture back. When all is calm it
 * climbs again. The light is settled in the first moments. learn hears what
 * would suit this device better the next time.
 */
export function pace(all: Way[], light: Light, show: (ratio: number, light: Light) => void, learn: (light: Light) => void, finger = false) {
  const LOOK = 1.6, tries = finger ? 1 : 2, enough = Math.max(0, all.findIndex(({ ratio }) => ratio <= (finger ? 1.25 : 0.85)));
  let at = 0, sum = 0, n = 0, skip = 0, calm = 0, wait = 6, rest = 0, patience = 40, from = -1, before = 0, climbed = false, seen = 0, bad = 0, told = false;
  const go = (to: number) => { at = to; sum = n = 0; skip = 0.7; calm = 0; show(all[at].ratio, light); };
  return (ms: number) => {
    const s = ms / 1000; seen += s;
    if (skip > 0) { skip -= s; return; } // the first moments after a change say nothing
    sum += Math.min(ms, 100); n++; if (rest > 0) rest -= s;
    if (sum < LOOK * 1000 || n < 20) return;
    const took = sum / n, slow = took > all[at].limit; sum = n = 0;
    // As soft as it gets and still slow, for a while: next time it starts lighter.
    bad = slow && at === all.length - 1 ? bad + 1 : 0; if (bad > 4 && light < 2 && !told) { told = true; learn((light + 1) as Light); }
    // A better picture that did not work out is tried again, but every time after a three times longer wait.
    if (climbed) { climbed = false; if (slow) { wait = Math.min(wait * 3, 600); go(at + 1); return; } wait = 6; }
    if (from >= 0 && at - from >= (took > 45 && at < all.length - 1 ? 9 : tries) && took > before * 0.92) { rest = patience; patience = Math.min(patience * 2, 300); go(from); from = -1; return; } // Giving up more buys nothing.
    if (slow) {
      calm = 0; if (rest > 0) return;
      if (at >= enough && seen < SETTLE && light < 2) { light = (light + 1) as Light; learn(light); from = -1; go(at); return; }
      if (at < all.length - 1) { if (from < 0) { from = at; before = took; } go(at + 1); }
      return;
    }
    from = -1; calm = took < 18.5 ? calm + LOOK : 0;
    if (at > 0 && calm >= wait) { climbed = true; go(at - 1); }
  };
}

const KEPT = 'riftn.square.light', WEEK = 7 * 86_400_000;
/** The light that suited this device the last time, or a guess: graphics that live in an Intel processor start without the reflections. */
export function suits(card: string): Light {
  try { const [light, when] = (localStorage.getItem(KEPT) ?? '').split(' ').map(Number); if ((light === 1 || light === 2) && Date.now() - when < WEEK) return light; } catch { /* a private window */ }
  return /intel/i.test(card) && !/\barc\b/i.test(card) ? 1 : 0;
}
export const remember = (light: Light) => { try { localStorage.setItem(KEPT, `${light} ${Date.now()}`); } catch { /* a private window forgets it */ } };
