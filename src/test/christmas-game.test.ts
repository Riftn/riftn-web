import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { bindTouch } from '../../public/home-for-christmas-game/js/touch.js';
import {
  addTrail, collectAcorn, lightTrail, resetTrails,
} from '../../public/home-for-christmas-game/js/trails.js';

function setup() {
  const game = {
    mode: 'play', paused: false, air: false, phone: true, t: 1,
    pl: { x: 0, s: 0, on: true, duck: 0 },
    inp: { abs: null, ax: 0, ay: 0, buf: 0, dk: 0 },
    S: { half: () => 3, at: (s: number, x: number, h: number) => new Vector3(s, x, h) },
    puffs: { burst: vi.fn() }, glow: { add: vi.fn() },
    jumpKey: vi.fn(), duckKey: vi.fn(), nuts: vi.fn(), link: vi.fn(), sfx: vi.fn(),
  };
  resetTrails(game);
  return game;
}

function controls() {
  const game = setup();
  const el = document.createElement('div');
  const sync = bindTouch(game, el);
  function send(type: string, y: number, x = 160, id = 1) {
    const event = new MouseEvent('pointer' + type, { clientX: x, clientY: y });
    el.dispatchEvent(Object.assign(event, { pointerId: id, pointerType: 'touch' }));
  }
  send('down', 320);
  return { game, send, sync };
}

describe('Home for Christmas touch controls', () => {
  it('distinguishes a tap from a quick duck, even with no intermediate move event', () => {
    const tap = controls();
    tap.send('up', 320);
    expect(tap.game.jumpKey).toHaveBeenCalledWith(1);

    const { game, send } = controls();
    send('up', 380);
    expect(game.duckKey).toHaveBeenCalledWith(1);
    expect(game.jumpKey).not.toHaveBeenCalledWith(1);
  });

  it('can steer, glide and then deliberately dive without lifting', () => {
    const { game, send } = controls();
    send('move', 270, 210);
    send('move', 230, 215);
    expect(game.inp.abs).toBeLessThan(0);
    expect(game.jumpKey.mock.calls).toEqual([[0], [1]]);
    for (const y of [239, 249, 259, 271]) send('move', y, 215);
    expect(game.duckKey.mock.calls).toEqual([[1], [0]]);
    expect(game.jumpKey).toHaveBeenLastCalledWith(0);
  });

  it('keeps the first finger in control and never jumps on cancellation', () => {
    const { game, send } = controls();
    send('down', 310, 170, 2);
    send('up', 310, 170, 2);
    send('move', 320, 100);
    expect(game.inp.abs).toBeGreaterThan(0);
    send('cancel', 320, 100);
    expect(game.inp.abs).toBeNull();
    expect(game.jumpKey).not.toHaveBeenCalledWith(1);
  });

  it('recentres the thumb stick on both sides of flight and when paused', () => {
    const { game, send, sync } = controls();
    send('move', 320, 200);
    game.air = true;
    sync();
    send('move', 288, 200);
    expect(game.inp.ax).toBe(0);
    expect(game.inp.ay).toBeGreaterThan(0);
    game.air = false;
    sync();
    expect(game.inp.ay).toBe(0);
    game.paused = true;
    sync();
    send('up', 200, 200);
    expect(game.jumpKey).not.toHaveBeenCalledWith(1);
  });
});

type Acorn = { s: number, x: number, h: number, got: number, point?: Vector3 };
function route() {
  const pick: Acorn[] = [];
  addTrail(pick, 6, 18, 4, u => 2 * u, u => 1 + 2 * Math.sin(Math.PI * u));
  return pick;
}

describe('Home for Christmas acorn trails', () => {
  it('rewards a complete trail once, even if a magnet changes the order', () => {
    const game = setup(), pick = route();
    for (const i of [1, 0, 3, 3]) collectAcorn(game, pick[i]);
    expect(game.link).not.toHaveBeenCalled();
    collectAcorn(game, pick[2]);
    collectAcorn(game, pick[2]);
    expect(game.nuts).toHaveBeenCalledTimes(4);
    expect(game.link.mock.calls).toEqual([[1]]);
  });

  it('keeps separate routes, interrupted attempts and golden runs distinct', () => {
    const game = setup(), a = route(), b = route();
    collectAcorn(game, a[0]);
    resetTrails(game);
    collectAcorn(game, b[0]);
    for (const item of a.slice(1)) collectAcorn(game, item);
    collectAcorn(game, { gold: 1 });
    expect(game.nuts).toHaveBeenLastCalledWith(3);
    expect(game.link).not.toHaveBeenCalled();
    for (const item of b.slice(1)) collectAcorn(game, item);
    expect(game.link).toHaveBeenCalledTimes(1);
  });

  it('keeps lights bounded and removes the connection to a collected acorn', () => {
    const game = setup(), pick = route(), lights = [];
    for (const a of pick) {
      a.point = game.S.at(a.s, a.x, a.h);
      lightTrail(game, a, a.point, lights);
    }
    expect(lights).toHaveLength(3);
    expect(game.glow.add).toHaveBeenCalledTimes(9);
    pick[0].got = 1;
    game.glow.add.mockClear();
    lightTrail(game, pick[1], pick[1].point, lights);
    expect(game.glow.add).not.toHaveBeenCalled();
  });
});
