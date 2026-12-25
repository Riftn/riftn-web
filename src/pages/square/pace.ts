/** One way of drawing the square: how sharp, with the wet reflections or without, with the glow or without. */
export type Way = { ratio: number; mirror: boolean; glow: boolean; limit: number };

/** Every way there is, best first. Sharpness goes before reflections and glow, which make the place what it is. limit: the longest a picture may take before the next one down is tried. */
export function looks(sharpest: number, finger: boolean): Way[] {
  const soft = finger ? 27 : 20.5, last = finger ? 27 : 29, sharp = (finger ? [1.25] : [1, 0.85]).filter(ratio => ratio < sharpest - 0.05), all: Way[] = [sharpest, ...sharp].map(ratio => ({ ratio, mirror: true, glow: true, limit: soft }));
  let ratio = all[all.length - 1].ratio; all[all.length - 1].limit = last;
  all.push({ ratio, mirror: false, glow: true, limit: last }, { ratio, mirror: false, glow: false, limit: last });
  while (ratio > 0.7) { ratio *= 0.85; all.push({ ratio, mirror: false, glow: false, limit: last }); }
  return all;
}

/**
 * Keeps the square smooth. Give it how long each picture took. When they take too
 * long it steps down, but only for as long as that helps: a computer that is busy
 * with something else gets its good picture back. When all is calm it climbs again.
 */
export function pace(all: Way[], start: number, show: (way: Way) => void, finger = false) {
  const LOOK = 1.6, tries = finger ? 1 : 2;
  let at = start, sum = 0, n = 0, skip = 0, calm = 0, wait = 6, rest = 0, patience = 40, from = -1, before = 0, climbed = false;
  const go = (to: number) => { at = to; sum = n = 0; skip = 0.7; calm = 0; show(all[at]); };
  return (ms: number) => {
    const s = ms / 1000;
    if (skip > 0) { skip -= s; return; } // the first moments after a change say nothing
    sum += Math.min(ms, 100); n++; if (rest > 0) rest -= s;
    if (sum < LOOK * 1000 || n < 20) return;
    const took = sum / n, slow = took > all[at].limit; sum = n = 0;
    // A better picture that did not work out is tried again, but every time after a three times longer wait: nobody should see the reflections come and go.
    if (climbed) { climbed = false; if (slow) { wait = Math.min(wait * 3, 600); go(at + 1); return; } wait = 6; }
    if (from >= 0 && at - from >= (took > 45 && at < all.length - 1 ? 9 : tries) && took > before * 0.92) { rest = patience; patience = Math.min(patience * 2, 300); go(from); from = -1; return; } // Giving up more buys nothing.
    if (slow) { calm = 0; if (rest <= 0 && at < all.length - 1) { if (from < 0) { from = at; before = took; } go(at + 1); } return; }
    from = -1; calm = took < 18.5 || (finger && took < 21) ? calm + LOOK : 0;
    if (at > 0 && calm >= wait) { climbed = true; go(at - 1); }
  };
}
