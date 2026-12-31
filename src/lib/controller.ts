/**
 * A plugged in controller in the Arcade: the street, the list, the games that are pages of their own,
 * the town hall square and the office. Games in a frame read it themselves (public/tv-play/play.js).
 *
 * The left stick or the d-pad moves between the buttons on the screen, A presses, B goes back. In a 3D
 * place the sticks walk and look, and Start hands the controller to the buttons and back.
 * Loaded by main.tsx once a controller is there.
 */

import { PAD_LOOK } from './pad-look';

const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, VIEW = 8, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
type Press = string | (() => boolean);
interface Stage {
  /** On the page while this place has the controller. */
  at: string;
  /** Keys the left stick holds: forward, back, left, right. */
  walk: [string, string, string, string];
  run?: string;
  /** What a button does: a key, or something that says whether it could. The first that works is it. */
  on: Partial<Record<number, Press[]>>;
}

const press = (selector: string) => () => {
  const button = document.querySelector<HTMLButtonElement>(selector);
  if (!button || button.disabled) return false;
  button.click();
  return true;
};
export const STAGES: Stage[] = [
  { at: '.santa-dash[open]', walk: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], on: { [A]: ['Enter'], [B]: ['Escape'], [START]: ['KeyP'] } },
  { at: '[data-arcade-street]', walk: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], run: 'ShiftLeft',
    on: { [A]: [press('[data-street-play]'), 'KeyE'], [B]: ['Escape'], [Y]: [press('[data-search]')], [LB]: ['PageUp'], [RB]: ['PageDown'], [LEFT]: ['PageUp'], [RIGHT]: ['PageDown'] } },
  { at: '.square-stick', walk: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], on: { [A]: [press('.square-offer')], [Y]: [press('.square-feel button')] } },
  { at: '.hq-stick', walk: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], run: 'ShiftLeft', on: { [A]: ['KeyE'], [X]: ['KeyT'], [Y]: ['KeyC'] } },
];
const NAMES: Record<string, string> = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyE: 'e', KeyC: 'c', KeyT: 't', KeyP: 'p', ShiftLeft: 'Shift' };

const CAN = 'button,a[href],input,select,textarea,summary,[role="button"],[role="option"],[role^="menuitem"],[role="switch"],[role="tab"],[tabindex="0"]';
const OVER = 'dialog[open],[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],.hq-world ~ section';
/** The one name for a page that belongs to the Arcade. */
export const inArcade = (path: string, search = '') => /^\/(arcade|square)(\/|$)|^\/app\/(arcade|playcoins)(\/|$)/.test(path) || (/^\/(app\/)?build(\/|$)/.test(path) && /[?&]hq=1/.test(search));

const shown = (el: Element) => {
  if (el.closest('[hidden],[inert],[aria-hidden="true"]') || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled')) return false;
  const box = el.getBoundingClientRect();
  return box.width > 3 && box.height > 3 && (el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true } as CheckVisibilityOptions) ?? true);
};
/** Something else lies over it. What is scrolled out of view can still be reached. */
const covered = (el: Element) => {
  const box = el.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
  const top = document.elementFromPoint?.(x, y);
  return Boolean(top) && !el.contains(top) && !top!.contains(el);
};
const types = (el: Element) => el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|number|button|submit|color|file)$/.test((el as HTMLInputElement).type));
const steps = (el: Element) => el.tagName === 'SELECT' || (el.tagName === 'INPUT' && /^(range|number)$/.test((el as HTMLInputElement).type));
const nameOf = (el: Element) => el.id || el.getAttribute('aria-label') || (el.textContent ?? '').trim().slice(0, 40);

/** The nearest one that way. Straight ahead beats close by. */
export function nearest(from: DOMRect, all: readonly { el: Element; box: DOMRect }[], dx: number, dy: number) {
  const x = from.left + from.width / 2, y = from.top + from.height / 2;
  let best: Element | null = null, low = Infinity;
  for (const { el, box } of all) {
    const awayX = box.left + box.width / 2 - x, awayY = box.top + box.height / 2 - y, ahead = dx ? awayX * dx : awayY * dy;
    if (ahead < 3) continue;
    const gap = dx ? Math.max(0, box.top - from.bottom + 2, from.top - box.bottom + 2) : Math.max(0, box.left - from.right + 2, from.left - box.right + 2);
    const edge = Math.max(0, dx > 0 ? box.left - from.right : dx < 0 ? from.left - box.right : dy > 0 ? box.top - from.bottom : from.top - box.bottom);
    const cost = edge + ahead * 0.35 + gap * 3 + Math.abs(dx ? awayY : awayX) * (gap ? 0.6 : 0.3) + (gap ? 60 : 0);
    if (cost < low) { low = cost; best = el; }
  }
  return best;
}

function key(type: 'keydown' | 'keyup', code: string, target: EventTarget = document.body) {
  return target.dispatchEvent(new KeyboardEvent(type, { code, key: NAMES[code] ?? code, bubbles: true, cancelable: true }));
}
const tap = (code: string, target?: EventTarget) => { const free = key('keydown', code, target); key('keyup', code, target); return free; };

/** Enter first, as from a keyboard: menus and the tap games answer to that. A button that leaves it gets a click. Nothing outside the page hears it. */
export function choose(el: HTMLElement) {
  if (types(el)) { el.focus(); return; }
  const root = document.documentElement, quiet = (event: Event) => event.stopPropagation();
  root.addEventListener('keydown', quiet, { once: true });
  root.addEventListener('keyup', quiet, { once: true });
  const free = tap('Enter', el);
  root.removeEventListener('keydown', quiet);
  root.removeEventListener('keyup', quiet);
  if (free) el.click();
}

function nudge(el: HTMLInputElement | HTMLSelectElement, by: number) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  let value: string;
  if (el instanceof HTMLSelectElement) value = el.options[Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + by))]?.value ?? el.value;
  else { const copy = el.cloneNode() as HTMLInputElement; copy.value = el.value; if (by > 0) copy.stepUp(); else copy.stepDown(); value = copy.value; }
  // React only hears about a value that was set past it.
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }));
}

export const pads = () => {
  try { return Array.from(navigator.getGamepads?.() ?? []).filter((pad): pad is Gamepad => Boolean(pad?.connected && pad.buttons.length > 9 && pad.axes.length > 1)); } catch { return []; }
};

/** What has the controller right now: something that lies over the page, a 3D place, the page itself, or a game in a frame. */
export function holder(byHand: boolean): { root: Element | null; stage: Stage | null; over: boolean } {
  const none = { root: null, stage: null, over: false };
  if (document.hidden) return none;
  const stage = STAGES.find(({ at }) => document.querySelector(at)) ?? null;
  if (!stage && !inArcade(location.pathname, location.search) && !document.querySelector('.hq-world')) return none;
  const over = [...document.querySelectorAll(OVER)].filter((el) => !el.matches('.santa-dash') && el.getAttribute('data-state') !== 'closed' && shown(el) && el.querySelector(CAN)).at(-1);
  const game = [...document.querySelectorAll('iframe')].some((el) => { const box = el.getBoundingClientRect(); return shown(el) && box.width * box.height > innerWidth * innerHeight / 2; });
  if (over && (!game || over.matches('dialog,[data-state="open"]'))) return { root: over, stage: null, over: true };
  if (game) return none;
  if (stage && !byHand) return { root: null, stage, over: false };
  return { root: (stage && document.querySelector(stage.at)?.closest('.santa-dash,[data-arcade-street]')) || document.body, stage: null, over: false };
}

export function startController() {
  let here: HTMLElement | null = null, box: DOMRect | null = null, name = '', root: Element | null = null, stage: Stage | null = null;
  let was: boolean[] = [], way = '0,0', next = 0, quiet = false, used = false, editing = false, byHand = false, looks = false, checked = 0;
  let now = holder(false);
  const held = new Set<string>();
  const style = document.createElement('style');
  style.textContent = 'html .pad-here.pad-here.pad-here{box-shadow:0 0 0 3px #0b0b0d,0 0 0 6px #fff,0 0 0 9px rgba(0,0,0,.45)!important}';
  document.head.append(style);

  const hold = (code: string | undefined, down: boolean) => {
    if (!code || held.has(code) === down) return;
    if (down) held.add(code); else held.delete(code);
    key(down ? 'keydown' : 'keyup', code);
  };
  const look = (x: number, y: number) => {
    if (!x && !y && !looks) return;
    looks = Boolean(x || y);
    window.dispatchEvent(new CustomEvent(PAD_LOOK, { detail: { x, y } }));
  };
  const rest = () => { for (const code of [...held]) hold(code, false); look(0, 0); };
  const leave = () => { here?.classList.remove('pad-here'); here = null; box = null; name = ''; editing = false; };
  const stops = () => root ? [...root.querySelectorAll<HTMLElement>(CAN)].filter((el) => shown(el) && !covered(el)) : [];
  const land = (el: HTMLElement) => {
    here?.classList.remove('pad-here');
    here = el; editing = false;
    el.classList.add('pad-here');
    if (!types(el)) el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    box = el.getBoundingClientRect(); name = nameOf(el);
  };
  /** Pages redraw themselves all the time: find the same button again, or the closest to where it was. */
  const stay = () => {
    if (here?.isConnected && root?.contains(here) && shown(here)) { here.classList.add('pad-here'); return; }
    const all = stops(), same = name ? all.filter((el) => nameOf(el) === name) : [], from = box;
    if (!all.length) { here = null; return; }
    const far = (el: Element) => { const at = el.getBoundingClientRect(); return from ? Math.hypot(at.left - from.left, at.top - from.top) : 0; };
    land(from ? (same.length ? same : all).reduce((a, b) => far(b) < far(a) ? b : a) : all.find((el) => el === document.activeElement || el.matches('[data-street-play],[data-autofocus]')) ?? all[0]);
  };
  const move = (dx: number, dy: number) => {
    if (!here) return;
    if (steps(here) && (editing || (dx && (here as HTMLInputElement).type === 'range'))) { nudge(here as HTMLInputElement, dx || -dy); return; }
    const from = here, all = stops().filter((el) => el !== from && !el.contains(from) && !from.contains(el)).map((el) => ({ el, box: el.getBoundingClientRect() }));
    const to = nearest(from.getBoundingClientRect(), all, dx, dy);
    if (to) { land(to as HTMLElement); return; }
    // Nothing further that way: let the words be read.
    if (dy) for (let part: Element | null = from; part; part = part.parentElement) if (part.scrollHeight > part.clientHeight + 2 && (part === document.documentElement || /auto|scroll/.test(getComputedStyle(part).overflowY))) { part.scrollBy({ top: dy * 160 }); return; }
  };
  const back = () => {
    if (editing) { editing = false; return; }
    if (byHand && !now.over) { byHand = false; return; }
    if (!root) return;
    if (now.over) {
      const line = root.querySelector<HTMLElement>(':scope > .hq-line button');
      if (line) line.click();
      else if (root instanceof HTMLDialogElement) { if (root.dispatchEvent(new Event('cancel', { cancelable: true }))) root.close(); } else tap('Escape', root.contains(document.activeElement) ? document.activeElement! : root);
    } else if ((history.state as { idx?: number } | null)?.idx) history.back();
  };
  const act = (what: Press[] | undefined) => { what?.some((one) => typeof one === 'string' ? (tap(one), true) : one()); };

  const frame = (time: number) => {
    requestAnimationFrame(frame);
    const down: boolean[] = [], axes = [0, 0, 0, 0];
    for (const pad of pads()) {
      pad.buttons.forEach((button, i) => { if (button.pressed || button.value > 0.5) down[i] = true; });
      axes.forEach((most, i) => { if (Math.abs(pad.axes[i] ?? 0) > Math.abs(most)) axes[i] = pad.axes[i]; });
    }
    const [x, y, lookX, lookY] = axes, busy = down.some(Boolean) || Math.hypot(x, y) > 0.35 || Math.hypot(lookX, lookY) > 0.2, before = was;
    was = down;
    // Looking through the page costs time, so an idle controller does it four times a second.
    if (!busy && !before.some(Boolean) && time - checked < 250 && !held.size && !looks) return;
    if (busy) used = true;
    checked = time;
    now = holder(byHand);
    if (now.over || (!now.stage && !now.root)) byHand = false;
    if (now.root !== root || now.stage !== stage) {
      // A press that opened or closed something is not a press in the next one.
      rest(); leave(); root = now.root; stage = now.stage; quiet = true;
      return;
    }
    const fresh = (i: number) => down[i] && !before[i];
    if (stage) {
      const [ahead, astern, left, right] = stage.walk, size = Math.hypot(x, y), cross = (i: number) => Boolean(down[i]) && !stage!.on[i];
      if (quiet) { quiet = busy; return; }
      hold(ahead, y < -0.38 || cross(UP)); hold(astern, y > 0.38 || cross(DOWN));
      hold(left, x < -0.38 || cross(LEFT)); hold(right, x > 0.38 || cross(RIGHT));
      hold(stage.run, size > 0.93);
      const ease = (value: number) => Math.abs(value) < 0.16 ? 0 : Math.sign(value) * ((Math.abs(value) - 0.16) / 0.84) ** 1.5;
      look(ease(lookX), ease(lookY));
      for (let i = 0; i < 16; i++) if (fresh(i)) {
        if (i === VIEW || (i === START && !stage.on[START])) { byHand = true; return; }
        act(stage.on[i]);
      }
      return;
    }
    if (!root || !used) return;
    stay();
    let dx = Number(down[RIGHT] || x > 0.55) - Number(down[LEFT] || x < -0.55), dy = Number(down[DOWN] || y > 0.55) - Number(down[UP] || y < -0.55);
    if (dx && dy) { if (Math.abs(x) > Math.abs(y)) dy = 0; else dx = 0; }
    const to = `${dx},${dy}`;
    if (to === '0,0') { quiet = false; way = to; } else if (!quiet && (to !== way || time > next)) { next = time + (to !== way ? 380 : 105); way = to; move(dx, dy); }
    if (fresh(A) && here) { if (steps(here) && (here as HTMLInputElement).type !== 'range') editing = !editing; else choose(here); } else if (fresh(B)) back(); else if (byHand && (fresh(START) || fresh(VIEW))) byHand = false;
  };
  window.addEventListener('blur', rest);
  document.documentElement.dataset.pad = '';
  requestAnimationFrame(frame);
}

let going = false;
/** Once a page. */
export function wakeController() {
  if (going) return;
  going = true;
  startController();
}
