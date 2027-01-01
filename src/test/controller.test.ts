import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, holder, inArcade, nearest, startController } from '@/lib/controller';
import { PAD_LOOK } from '@/lib/pad-look';
import { ARCADE_GAMES } from '@/config/arcade-games';

const box = (left: number, top: number, width = 100, height = 40) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
const place = (el: Element, at: DOMRect) => { el.getBoundingClientRect = () => at; };
let frames: FrameRequestCallback[] = [], clock = 0;
const pad = { connected: true, index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
const run = (times = 3) => { for (let i = 0; i < times; i++) { clock += 300; const now = frames; frames = []; now.forEach((one) => one(clock)); } };
const tap = (i: number) => { pad.buttons[i] = { pressed: true, value: 1 }; run(1); pad.buttons[i] = { pressed: false, value: 0 }; run(1); };
const add = (html: string) => { document.body.innerHTML = html; return document.body; };

beforeEach(() => {
  frames = []; pad.axes = [0, 0, 0, 0];
  vi.stubGlobal('requestAnimationFrame', (one: FrameRequestCallback) => frames.push(one));
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  HTMLElement.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, '', '/arcade');
});
afterEach(() => { frames = []; vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('a controller in the Arcade', () => {
  it('wakes in the Arcade and nowhere else', () => {
    for (const path of ['/arcade', '/arcade/okey', '/square', '/app/playcoins']) expect(inArcade(path)).toBe(true);
    for (const path of ['/', '/app', '/arcadeish', '/app/wallet', '/build']) expect(inArcade(path)).toBe(false);
    expect(inArcade('/build', '?hq=1')).toBe(true);
    add('<button>Send</button>');
    window.history.replaceState(null, '', '/app/wallet');
    expect(holder(false).root).toBeNull();
  });

  it('goes to the button straight ahead before one that is only near', () => {
    const all = [{ el: document.createElement('a'), box: box(110, 60) }, { el: document.createElement('b'), box: box(220, 0) }];
    expect(nearest(box(0, 0), all, 1, 0)).toBe(all[1].el);
    expect(nearest(box(0, 0), all, 0, 1)).toBe(all[0].el);
    expect(nearest(box(0, 0), all, -1, 0)).toBeNull();
  });

  it('moves between buttons, presses once, and tells nothing outside the page', () => {
    add('<button id="one">One</button><button id="two">Two</button>');
    const [one, two] = document.querySelectorAll('button'), clicked = vi.fn(), heard = vi.fn();
    place(one, box(0, 0)); place(two, box(200, 0));
    two.onclick = clicked; window.addEventListener('keydown', heard);
    startController(); run();
    tap(15); expect(document.activeElement).toBe(one);
    tap(15); expect(document.activeElement).toBe(two);
    tap(0);
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(heard).not.toHaveBeenCalled();
    window.removeEventListener('keydown', heard);
  });

  it('presses a button that answers to Enter only once', () => {
    add('<button>Tap</button>');
    const button = document.querySelector('button')!, clicked = vi.fn(), entered = vi.fn((event: KeyboardEvent) => event.preventDefault());
    button.onclick = clicked; button.onkeydown = entered;
    choose(button);
    expect(entered).toHaveBeenCalledTimes(1);
    expect(clicked).not.toHaveBeenCalled();
  });

  it('walks and looks in the street, and Start gives it to the buttons', () => {
    add('<section data-arcade-street><button data-search>Find</button></section>');
    place(document.querySelector('button')!, box(0, 0));
    const down: string[] = [], up: string[] = [], look = vi.fn();
    const press = (event: KeyboardEvent) => down.push(event.code), lift = (event: KeyboardEvent) => up.push(event.code);
    window.addEventListener('keydown', press); window.addEventListener('keyup', lift); window.addEventListener(PAD_LOOK, look);
    startController(); run();
    pad.axes = [0, -1, 0.8, 0]; run();
    expect(down).toEqual(['KeyW', 'ShiftLeft']);
    expect(look).toHaveBeenCalled();
    pad.axes = [0, 0, 0, 0]; run();
    expect(up.sort()).toEqual(['KeyW', 'ShiftLeft'].sort());
    tap(5); expect(down.at(-1)).toBe('PageDown');
    tap(0); expect(down.at(-1)).toBe('KeyE');
    tap(9); run(1); tap(13);
    expect(document.activeElement?.textContent).toBe('Find');
    window.removeEventListener('keydown', press); window.removeEventListener('keyup', lift); window.removeEventListener(PAD_LOOK, look);
  });

  it('leaves a game in a frame alone, but not a dialog over it', () => {
    const body = add('<iframe></iframe><button>Under</button>');
    place(body.querySelector('iframe')!, box(0, 0, innerWidth, innerHeight));
    expect(holder(false).root).toBeNull();
    body.insertAdjacentHTML('beforeend', '<div role="dialog" data-state="open"><button>Buy</button></div>');
    const dialog = body.querySelector('[role=dialog]')!;
    place(dialog, box(0, 0, 300, 300)); 
    expect(holder(false).root).toBe(dialog);
  });

  it('is let into every game, and not fetched before one is plugged in', () => {
    for (const game of ARCADE_GAMES) expect(game.allow, game.slug).toContain('gamepad');
    const main = readFileSync('src/main.tsx', 'utf8');
    expect(main).toContain("import('./lib/controller')");
    expect(main).not.toMatch(/from ['"].*lib\/controller['"]/);
  });
});
