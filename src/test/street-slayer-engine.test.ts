/**
 * Street Slayer's own engine (packages/street-slayer): the street plays to the
 * end without a hitch, the gang is twice the size the original build sent,
 * and the files the arcade loads are the ones the build wrote.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { setAnims } from '../../packages/street-slayer/src/anim.js';
import { BTN, World } from '../../packages/street-slayer/src/world.js';
import { CLASSIC, DENSITY, gangSize } from '../../packages/street-slayer/src/tuning.js';
import { Mirror, adopt, encode } from '../../packages/street-slayer/src/snap.js';

const DIR = join(process.cwd(), 'public/street-slayer-game');
setAnims(JSON.parse(readFileSync(join(DIR, 'atlas.json'), 'utf8')).anims);

type P = { owner: string; x: number; y: number; face: number; life: number };
type E = { x: number; y: number; gone?: boolean; st: string };

/** A simple bot: walk to the nearest baddie and hit it. */
function play(players: number, seconds: number) {
  const w = new World({ seed: 7, players });
  w.addPlayer({ owner: 'a', c: 0, name: 'A' });
  if (players > 1) w.addPlayer({ owner: 'b', c: 2, name: 'B' });
  let maxOn = 0;
  let r = 1;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < seconds && w.phase === 'play'; t += 1 / 60) {
    const inputs: Record<string, { m: number; e: number }> = {};
    for (const me of w.players as P[]) {
      const foe = (w.enemies as E[])
        .filter((e) => !e.gone && e.st !== 'dying')
        .sort((x, y) => Math.abs(x.x - me.x) - Math.abs(y.x - me.x))[0];
      let m = 0;
      if (foe) {
        if (foe.x > me.x + 60) m |= BTN.R;
        else if (foe.x < me.x - 60) m |= BTN.L;
        if (foe.y > me.y + 6) m |= BTN.D;
        else if (foe.y < me.y - 6) m |= BTN.U;
        if (Math.abs(foe.x - me.x) < 90 && Math.abs(foe.y - me.y) < 14) {
          me.face = Math.sign(foe.x - me.x) || 1;
          m |= rnd() < 0.6 ? BTN.P : BTN.K;
        }
      } else m |= BTN.R;
      inputs[me.owner] = { m, e: 0 };
    }
    w.step(1 / 60, inputs);
    maxOn = Math.max(maxOn, w.living().length);
    w.events.length = 0;
  }
  return { w, maxOn };
}

describe('street slayer engine', () => {
  it('sends twice the gang the original build did, and more again for a pair', () => {
    expect(DENSITY).toBe(2);
    const solo = gangSize(1);
    expect(solo.onScreen).toBe(CLASSIC.onScreen * 2);
    expect(solo.perWave).toBe(CLASSIC.perWave * 2);
    expect(gangSize(2).onScreen).toBeGreaterThan(solo.onScreen);
  });

  it('plays a solo street for two minutes without a hitch and moves down it', () => {
    const { w, maxOn } = play(1, 120);
    expect(w.progress()).toBeGreaterThan(0);
    expect(maxOn).toBeGreaterThanOrEqual(4);
  });

  it('a pair faces a bigger gang', () => {
    expect(play(2, 90).maxOn).toBeGreaterThan(play(1, 90).maxOn);
  });

  it('a guest can rebuild the fight from the last picture when the host leaves', () => {
    const { w } = play(2, 30);
    const snap = encode(w, 1, []);
    const mirror = new Mirror();
    const view = mirror.push(snap, 0);
    expect(view.players).toHaveLength(2);
    const taken = adopt(snap, 9, 'b', 'B');
    expect(taken.players.map((p: P) => p.owner)).toEqual(['b']);
    expect(taken.camX).toBeCloseTo(w.camX, 0);
  });
});

describe('street slayer files', () => {
  it('play.html loads a bundle the build wrote, and reports runs to the arcade', () => {
    const html = readFileSync(join(DIR, 'play.html'), 'utf8');
    const bundle = html.match(/src="(slayer\.[0-9a-f]{10}\.js)"/)?.[1] ?? '';
    expect(readdirSync(DIR)).toContain(bundle);
    // The day-long cache on the folder keeps old pages around; a handful of old bundles stay for them.
    expect(readdirSync(DIR).filter((f) => /^slayer\.[0-9a-f]{10}\.js$/.test(f)).length).toBeLessThanOrEqual(3);
    const js = readFileSync(join(DIR, bundle), 'utf8');
    for (const s of ['run-start', 'run-progress', 'run-end', 'street-slayer-host']) expect(js).toContain(s);
  });
});
