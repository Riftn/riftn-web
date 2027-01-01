/**
 * A theme switch happens behind a black screen with the Riftn preloader on it:
 * the new look repaints every surface and may fetch its own stylesheet, and
 * doing that in view showed the page half in one theme and half in the other.
 *
 * Plain DOM on <body>, outside React, so the switch re-rendering the whole app
 * can neither delay it nor take it down.
 */
const FADE_MS = 140;
/** Long enough to read as a loading screen, not a flicker. */
const MIN_MS = 650;
/** A stylesheet or a backdrop that never arrives must not keep the screen black. */
const CAP_MS = 4000;

let curtain: HTMLElement | null = null;
let latest = 0;
let shownAt = 0;

/** A switch is on its way: another pick, even back to the current look, has to join it. */
export const isSwitchingTheme = () => curtain !== null;

const wait = (ms: number) => new Promise<void>((done) => { window.setTimeout(done, ms); });
/** Two frames: the first runs before the paint, the second after it. A hidden tab has no frames. */
const painted = () => Promise.race([
  new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); }),
  wait(250),
]);
const quiet = () => new Promise<void>((done) => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => done(), { timeout: 900 });
  else window.setTimeout(done, 120);
});

function show(label: string): HTMLElement {
  if (curtain) {
    curtain.style.opacity = '1';
    return curtain;
  }
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', label);
  el.setAttribute('data-theme-curtain', '');
  // Inline and !important: theme sheets repaint black fills, and this one stays black in all of them.
  for (const [name, value] of Object.entries({
    position: 'fixed', inset: '0', 'z-index': '2147483647', display: 'flex', 'align-items': 'center',
    'justify-content': 'center', background: '#000', 'pointer-events': 'auto',
  })) el.style.setProperty(name, value, 'important');
  el.style.opacity = '0';
  el.style.transition = `opacity ${FADE_MS}ms ease-out`;
  const mark = document.createElement('img');
  mark.src = '/dehub-loader-240.webp';
  mark.alt = '';
  mark.width = 72;
  mark.height = 72;
  for (const [name, value] of Object.entries({ width: '72px', height: '72px', filter: 'none', opacity: '1' })) mark.style.setProperty(name, value, 'important');
  el.append(mark);
  document.body.append(el);
  void el.offsetWidth; // start the fade from clear
  el.style.opacity = '1';
  curtain = el;
  shownAt = performance.now();
  return el;
}

/**
 * Covers the screen, waits for `ready` (the theme's stylesheet), runs `change`
 * and lifts once the new look has painted. A second pick while covered keeps
 * the cover up and only the last one is applied.
 */
export async function switchBehindCurtain(label: string, ready: () => Promise<unknown> | null, change: () => void): Promise<void> {
  const turn = ++latest;
  const el = show(label);
  await Promise.all([wait(FADE_MS), painted(), Promise.race([ready() ?? Promise.resolve(), wait(CAP_MS)])]);
  if (turn !== latest) return;
  change();
  await painted();
  await quiet();
  await wait(Math.max(0, MIN_MS - (performance.now() - shownAt)));
  if (turn !== latest) return;
  el.style.opacity = '0';
  el.style.setProperty('pointer-events', 'none', 'important');
  await wait(FADE_MS + 20);
  if (turn !== latest) {
    el.style.setProperty('pointer-events', 'auto', 'important');
    return;
  }
  el.remove();
  curtain = null;
}
