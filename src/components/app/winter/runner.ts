import { advance, directions, orient, steer, swipe, takeOff, type Point } from './flight';
import { createPainter } from './sleigh';

type Phase = 'ready' | 'countdown' | 'flying' | 'paused' | 'crash' | 'over' | 'won';
export type Display = {
  phase: Phase;
  score: number;
  shield: boolean;
  seconds: number;
  muted: boolean;
  saved: boolean;
};

const keys: Record<string, Point> = {
  arrowleft: directions.left, a: directions.left, arrowright: directions.right, d: directions.right,
  arrowup: directions.up, w: directions.up, arrowdown: directions.down, s: directions.down,
};

export function createRunner(
  canvas: HTMLCanvasElement,
  initial: string | undefined,
  notify: (display: Display) => void,
  finish: (score: number) => void,
  exit: () => void,
) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const painter = createPainter(canvas, paint);
  let wide = painter.resize();
  let flight = takeOff(wide);
  let phase: Phase = 'ready';
  let remaining = 0, elapsed = 0, acc = 0, last = 0, savedUntil = 0;
  let frame = 0;
  let drag: { id: number; x: number; y: number } | null = null;
  let muted = false;
  try { muted = localStorage.getItem('santa-dash-muted') === '1'; } catch { /* Storage is optional. */ }

  let audio: AudioContext | undefined;
  let music: HTMLAudioElement | undefined;
  function sound() {
    if (muted || (phase !== 'countdown' && phase !== 'flying')) {
      music?.pause();
      return;
    }
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch { /* The music can still play without chimes. */ }
    if (!music) {
      music = new Audio('/santa-mix.mp3');
      music.loop = true;
      music.volume = .32;
    }
    void music.play().catch(() => {});
  }

  function chime(...notes: number[]) {
    const ac = audio;
    if (!ac || muted || ac.state !== 'running') return;
    notes.forEach((freq, i) => {
      const t = ac.currentTime + i * .075;
      const note = ac.createOscillator();
      const amp = ac.createGain();
      note.frequency.value = freq;
      amp.gain.setValueAtTime(.001, t);
      amp.gain.exponentialRampToValueAtTime(.105, t + .009);
      amp.gain.exponentialRampToValueAtTime(.001, t + .25);
      note.connect(amp).connect(ac.destination);
      note.start(t);
      note.stop(t + .26);
    });
  }

  function publish() {
    notify({ phase, score: flight.score, shield: flight.shield, muted,
      seconds: Math.ceil(remaining / 700), saved: savedUntil > elapsed });
  }

  function paint() {
    painter.paint(flight, Math.min(1, acc / flight.interval), elapsed, motion.matches);
  }

  function requestFrame() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frame = 0;
    const dt = last ? Math.min(100, Math.max(0, now - last)) : 0;
    last = now;
    elapsed += dt;
    if (savedUntil && elapsed >= savedUntil) {
      savedUntil = 0;
      publish();
    }
    if (phase === 'countdown') {
      const before = Math.ceil(remaining / 700);
      remaining = Math.max(0, remaining - dt);
      if (!remaining) {
        phase = 'flying';
        chime(1047, 1568);
        publish();
      } else if (before !== Math.ceil(remaining / 700)) {
        chime(784);
        publish();
      }
    } else if (phase === 'flying') {
      acc += dt;
      if (acc >= flight.interval) {
        acc -= flight.interval;
        const event = advance(flight);
        if (event === 'crash' || event === 'win') {
          acc = flight.interval;
          phase = event === 'win' ? 'won' : 'crash';
          remaining = motion.matches ? 0 : 540;
          music?.pause();
          if (event === 'crash') chime(523, 392, 330, 196);
          else chime(784, 988, 1175, 1568, 1976);
          painter.burst(flight.body[0], elapsed, event === 'win' ? '#ffec8b' : '#ff9379');
          finish(flight.score);
          publish();
        } else if (event !== 'move') {
          if (event === 'save') {
            savedUntil = elapsed + 1500;
            chime(1568, 1047, 1568);
          } else if (event === 'star') chime(784, 988, 1175, 1568);
          else chime(660 + flight.score % 5 * 55, 988 + flight.score % 5 * 55);
          painter.burst(flight.body[0], elapsed, event === 'save' ? '#7bf8ff' : '#ffdd69');
          publish();
        }
      }
    } else if (phase === 'crash') {
      remaining -= dt;
      if (remaining <= 0) {
        phase = 'over';
        publish();
      }
    }
    paint();
    if (phase === 'flying' || phase === 'countdown' || phase === 'crash') requestFrame();
  }

  function play(direction = directions.right) {
    if (phase !== 'paused') {
      if (phase !== 'ready' && phase !== 'over' && phase !== 'won') return;
      flight = takeOff(wide, direction);
      elapsed = acc = savedUntil = 0;
      if (music) music.currentTime = 0;
    }
    phase = 'countdown';
    remaining = 2100;
    last = 0;
    sound();
    chime(784);
    publish();
    requestFrame();
  }

  function pause() {
    if (phase !== 'flying' && phase !== 'countdown') return;
    cancelAnimationFrame(frame);
    frame = 0;
    phase = 'paused';
    drag = null;
    music?.pause();
    publish();
  }

  function mute() {
    muted = !muted;
    try { localStorage.setItem('santa-dash-muted', muted ? '1' : '0'); } catch { /* Session only. */ }
    sound();
    publish();
  }

  function turn(dir: Point) {
    if (phase === 'flying' || phase === 'countdown') steer(flight, dir);
  }
  function keydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'escape') {
      e.preventDefault();
      if (!e.repeat) exit();
      return;
    }
    if (e.target instanceof HTMLButtonElement && (key === 'enter' || key === ' ')) return;
    if (!Object.prototype.hasOwnProperty.call(keys, key) && ![' ', 'enter', 'p', 'm'].includes(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (key === 'm') mute();
    else if (keys[key]) {
      if (phase === 'ready' || phase === 'over' || phase === 'won') play(keys[key]);
      else turn(keys[key]);
    } else if (phase === 'paused' || phase === 'ready' || phase === 'over' || phase === 'won') play();
    else if (key !== 'enter') pause();
  }

  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  function move(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return;
    const dir = swipe(e.clientX - drag.x, e.clientY - drag.y);
    if (!dir) return;
    turn(dir);
    drag.x = e.clientX;
    drag.y = e.clientY;
  }
  function end(e: PointerEvent) {
    if (e.pointerId === drag?.id) drag = null;
  }

  const resize = new ResizeObserver(() => {
    wide = painter.resize();
    if (orient(flight, wide)) pause();
    paint();
  });
  resize.observe(canvas);
  const hide = () => { if (document.hidden) pause(); };
  window.addEventListener('blur', pause);
  window.addEventListener('santa:pause', pause);
  document.addEventListener('visibilitychange', hide);
  window.addEventListener('keydown', keydown);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('lostpointercapture', end);
  if (initial && keys[initial.toLowerCase()]) play(keys[initial.toLowerCase()]);
  else publish();

  return {
    play, pause, mute,
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('blur', pause);
      window.removeEventListener('santa:pause', pause);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', keydown);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('lostpointercapture', end);
      painter.dispose();
      if (music) {
        music.pause();
        music.removeAttribute('src');
        music.load();
      }
      if (audio) void audio.close().catch(() => {});
    },
  };
}
