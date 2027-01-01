import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const read = (file: string) => readFileSync(resolve(process.cwd(), 'public/tv-play', file), 'utf8');
const player = read('play.js');
const shell = read('shell.js');
const origin = 'https://riftn.com';
const moving = [17033, -0.75, -1, 0.625, 0.5, 0.25, 0.875];
const neutral = [0, 0, 0, 0, 0, 0, 0];

function setup() {
  const announce = vi.fn();
  const native = { id: 'browser', connected: true };
  const phone = { id: 'phone', connected: true };
  const api = new Function('navigator', 'announce', 'phone', [
    player.slice(player.indexOf('  var A = 0'), player.indexOf('  /* ---', player.indexOf('  var BUTTONS'))),
    player.slice(player.indexOf('  function blank('), player.indexOf('  function phoneButton(')),
    'phones = [phone]; return { setControllers, everyone };',
  ].join('\n'))({ getGamepads: () => [native] }, announce, phone);
  return { ...api, native, phone, announce };
}

function bridge() {
  const parent = { postMessage: vi.fn() };
  const port = { postMessage: vi.fn(), close: vi.fn() };
  const controllers = vi.fn();
  const panel = { hidden: true };
  const game = { url: '/faultline-game/index.html', firstParty: false };
  const wire = new Function('window', 'location', 'game', 'panel', [
    'var inApp = true, single = "faultline", controllerPort = null, usingControllers = false, held = false, waitForRelease = false;',
    shell.slice(shell.indexOf('  function takeControllers('), shell.indexOf("  addEventListener('message', routeControllers)")),
    'return { takeControllers, routeControllers };',
  ].join('\n'))({ parent, RiftnPlay: { controllers } }, { origin, href: origin + '/tv-play/' }, game, panel);
  const connect = (from = 'null', version = 1) => wire.takeControllers({ data: { version }, ports: [port], origin: from });
  const packet = { source: parent, origin, data: { source: 'tv-host', type: 'controllers', pads: [moving] } };
  return { connect, send: wire.routeControllers, packet, parent, port, panel, controllers, game };
}

describe('TV controllers', () => {
  it('keeps analog triggers and both sticks, replaces browser duplicates and leaves phones in place', () => {
    const { everyone, setControllers, announce, native, phone } = setup();
    expect(everyone()).toEqual([native, phone]);
    setControllers([moving, neutral]);
    const [one, two, last] = everyone();
    expect(last).toBe(phone);
    expect(one.axes).toEqual(moving.slice(1, 5));
    for (const i of [0, 3, 7, 9, 14]) expect(one.buttons[i].pressed).toBe(true);
    expect(one.buttons[6]).toEqual({ value: 0.25, pressed: false, touched: true });
    expect(one.buttons[7].value).toBe(0.875);
    expect(two.index).toBe(1);
    expect(two.buttons[0].pressed).toBe(false);
    setControllers([neutral, moving]);
    expect(everyone()).toHaveLength(3);
    expect(announce).toHaveBeenCalledTimes(1);
    setControllers([]);
    expect(everyone()).toEqual([phone]);
    setControllers([neutral]);
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('ignores malformed snapshots as a whole', () => {
    const { everyone, setControllers, native, phone } = setup();
    for (const bad of [null, [null], [moving, []], Array(5).fill(neutral), [[65536, 0, 0, 0, 0, 0, 0]],
      [[1, NaN, 0, 0, 0, 0, 0]], [[0, 2, 0, 0, 0, 0, 0]], [[0, 0, 0, 0, 0, -1, 0]]]) {
      setControllers(bad);
      expect(everyone()).toEqual([native, phone]);
    }
  });

  it('waits for a supported game and accepts input only from its production TV parent', () => {
    const { send, packet, connect, parent, port, game } = bridge();
    send(packet);
    connect('null', 2);
    connect('https://example.com');
    game.url = 'https://example.com/play';
    connect();
    expect(parent.postMessage).not.toHaveBeenCalled();
    game.url = '/faultline-game/index.html';
    connect();
    expect(parent.postMessage).toHaveBeenCalledWith({ riftnTv: 'ready', controllers: 1 }, origin);
    send({ ...packet, source: {} });
    send({ ...packet, origin: 'https://example.com' });
    expect(port.postMessage).not.toHaveBeenCalled();
    send(packet);
    expect(port.postMessage).toHaveBeenCalledWith([moving]);
  });

  it('keeps controller input in the phone panel while it is open', () => {
    const { send, packet, connect, panel, port, game, controllers } = bridge();
    game.firstParty = true;
    connect(origin);
    panel.hidden = false;
    send(packet);
    expect(controllers).toHaveBeenLastCalledWith([moving]);
    expect(port.postMessage).not.toHaveBeenCalled();
    panel.hidden = true;
    send({ ...packet, data: { ...packet.data, pads: [] } });
    expect(port.postMessage).toHaveBeenCalledWith([]);
  });
});
