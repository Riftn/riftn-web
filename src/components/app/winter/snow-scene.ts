import { snowCount } from '@/lib/winterSky';

const BUCKET = 6;
const MAX_PILE = 26;
const PUSH_RADIUS = 90;
const WIPE_RADIUS = 55;

/** What the snow does: nothing, one still picture, or falling. */
export type SnowMode = 'stop' | 'still' | 'fall';

export interface SnowScene {
  size: (width: number, height: number, dpr: number) => void;
  mode: (mode: SnowMode) => void;
  /** Where the pointer is; no place means it left. */
  pointer: (at?: { x: number; y: number }) => void;
  /** Blows the drift on the ground away. */
  blow: () => void;
}

/** The same messages drive the scene in the page and in its worker. */
export type SnowMessage =
  | { type: 'canvas'; canvas: OffscreenCanvas }
  | { type: 'size'; width: number; height: number; dpr: number }
  | { type: 'mode'; mode: SnowMode }
  | { type: 'pointer'; at?: { x: number; y: number } }
  | { type: 'blow' };

export function tellSnow(scene: SnowScene, message: SnowMessage) {
  if (message.type === 'size') scene.size(message.width, message.height, message.dpr);
  else if (message.type === 'mode') scene.mode(message.mode);
  else if (message.type === 'pointer') scene.pointer(message.at);
  else if (message.type === 'blow') scene.blow();
}

/** The falling snow and the drift it leaves. Knows nothing of the page, so it can run beside it. */
export function snowScene(canvas: HTMLCanvasElement | OffscreenCanvas): SnowScene | null {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) return null;

  const flakes: Array<{ x: number; y: number; r: number; vy: number; vx: number; o: number; phase: number }> = [];
  const blown: Array<{ x: number; y: number; vx: number; vy: number; r: number; o: number }> = [];
  let heights = new Float32Array(1);
  let width = 0;
  let height = 0;
  let cols = 1;
  let mode: SnowMode = 'stop';
  let elapsed = 0;
  const mouse = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, lastMove: 0 };

  const spawn = (initial: boolean) => {
    // Sparse large flakes fall fastest. A stable phase keeps their sway
    // continuous when another flake lands and leaves the array.
    const depth = Math.random() ** 2;
    flakes.push({
      x: Math.random() * width,
      y: initial ? Math.random() * height : -5,
      r: .75 + depth * 2.15,
      vy: .2 + depth * .5,
      vx: 0,
      o: .38 + depth * .5,
      phase: Math.random() * Math.PI * 2,
    });
  };

  const size = (nextWidth: number, nextHeight: number, dpr: number) => {
    const oldWidth = width;
    const oldHeight = height;
    width = nextWidth;
    height = nextHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (oldWidth && oldHeight) {
      for (const flake of flakes) {
        flake.x *= width / oldWidth;
        flake.y *= height / oldHeight;
      }
    }
    const count = snowCount(width, height);
    if (flakes.length > count) flakes.length = count;
    while (flakes.length < count) spawn(true);
    cols = Math.max(1, Math.ceil(width / BUCKET));
    const prev = heights;
    heights = new Float32Array(cols);
    for (let i = 0; i < cols; i++) heights[i] = prev[Math.floor(i * prev.length / cols)];
    // The new size wiped the picture: draw it again before it is seen.
    if (oldWidth) paint(0);
  };

  const pointer = (at?: { x: number; y: number }) => {
    mouse.vx = at && mouse.active ? at.x - mouse.x : 0;
    mouse.vy = at && mouse.active ? at.y - mouse.y : 0;
    mouse.x = at?.x ?? -9999;
    mouse.y = at?.y ?? -9999;
    mouse.active = !!at;
    if (at) mouse.lastMove = performance.now();
  };

  // On navigation: blow the built-up ground drift away in style. Falling flakes keep falling.
  const blow = () => {
    const dir = Math.random() < 0.5 ? -1 : 1;
    for (let c = 0; c < heights.length; c++) {
      const pile = heights[c];
      if (pile < 0.5) continue;
      const ratio = Math.min(1, pile / MAX_PILE);
      const count = Math.floor(ratio * 2 + Math.random() * (ratio + 0.3));
      for (let k = 0; k < count; k++) {
        blown.push({
          x: (c + Math.random()) * BUCKET,
          y: height - Math.random() * pile,
          vx: dir * (1.2 + Math.random() * 3 * (0.4 + ratio)),
          vy: -0.4 - Math.random() * (0.8 + ratio * 1.6),
          r: 1 + Math.random() * (1 + ratio * 1.2),
          o: 0.55 + Math.random() * 0.35,
        });
      }
    }
    heights.fill(0);
  };

  const paint = (dt: number) => {
    const step = dt * .06;
    elapsed += dt;
    ctx.clearRect(0, 0, width, height);

    if (performance.now() - mouse.lastMove > 60) {
      mouse.vx *= 0.6 ** step;
      mouse.vy *= 0.6 ** step;
    }
    const speed = Math.hypot(mouse.vx, mouse.vy);

    const wind = Math.sin(elapsed * .00041) * .18;
    const drag = .94 ** step;
    const settle = .96 ** step;
    const targetCount = snowCount(width, height);
    while (flakes.length < targetCount) spawn(false);
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];

      if (mouse.active) {
        const dx = f.x - mouse.x;
        const dy = f.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < PUSH_RADIUS * PUSH_RADIUS) {
          const d = Math.sqrt(d2) || 1;
          const falloff = 1 - d / PUSH_RADIUS;
          const force = (0.6 + Math.min(speed, 65) * 0.08) * step;
          f.vx += (dx / d) * falloff * force;
          const vertical = (dy / d) * falloff * force * 0.4;
          if (vertical > 0) f.vy += vertical;
        }
      }
      f.vx *= drag;
      if (f.vy > 1.6) f.vy *= settle;
      const minFall = .2 + (f.r - .75) * .23;
      if (f.vy < minFall) f.vy = minFall;

      f.y += f.vy * step;
      f.x += (f.vx + wind + Math.sin(f.phase + elapsed * .00055) * .2) * step;
      if (f.x < -10) f.x = width + 10;
      if (f.x > width + 10) f.x = -10;

      const col = Math.max(0, Math.min(cols - 1, Math.floor(f.x / BUCKET)));
      const ground = height - heights[col];
      if (step && f.y + f.r >= ground) {
        const add = .7 + f.r * .6;
        heights[col] = Math.min(MAX_PILE, heights[col] + add);
        if (col > 0) heights[col - 1] = Math.min(MAX_PILE, heights[col - 1] + add * 0.5);
        if (col < cols - 1)
          heights[col + 1] = Math.min(MAX_PILE, heights[col + 1] + add * 0.5);
        flakes.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = f.o;
      ctx.fillStyle = '#e1f5ff';
      if (f.r > 2.4) {
        // A few close, six-armed crystals in front of the soft powder.
        const angle = f.phase + elapsed * .00035;
        ctx.beginPath();
        for (let arm = 0; arm < 3; arm++) {
          const a = angle + arm * Math.PI / 3;
          const dx = Math.cos(a) * f.r * 1.65;
          const dy = Math.sin(a) * f.r * 1.65;
          ctx.moveTo(f.x - dx, f.y - dy);
          ctx.lineTo(f.x + dx, f.y + dy);
        }
        ctx.strokeStyle = '#dcf5ff';
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Wipe ground pile when pointer rubs through it.
    if (mouse.active && speed > 0.5) {
      const radiusCols = Math.ceil(WIPE_RADIUS / BUCKET);
      const centerCol = Math.floor(mouse.x / BUCKET);
      const wipeStrength = Math.min(8, 0.6 + speed * 0.25) * step;
      for (let i = -radiusCols; i <= radiusCols; i++) {
        const c = centerCol + i;
        if (c < 0 || c >= cols) continue;
        const colX = c * BUCKET + BUCKET / 2;
        const surfaceY = height - heights[c];
        if (mouse.y < surfaceY - 12) continue;
        const dx = colX - mouse.x;
        const falloff = Math.max(0, 1 - Math.abs(dx) / WIPE_RADIUS);
        heights[c] = Math.max(0, heights[c] - wipeStrength * falloff);
      }
    }

    // Smooth ground pile.
    if (step && cols > 2) {
      let prev = heights[0];
      for (let i = 1; i < cols - 1; i++) {
        const cur = heights[i];
        const next = heights[i + 1];
        heights[i] = cur * 0.7 + (prev + next) * 0.15;
        prev = cur;
      }
    }

    // Blown particles.
    for (let i = blown.length - 1; i >= 0; i--) {
      const b = blown[i];
      b.vy += 0.08 * step;
      b.vx *= 0.99 ** step;
      b.x += b.vx * step;
      b.y += b.vy * step;
      b.o *= 0.985 ** step;
      if (b.y + b.r >= height - heights[Math.max(0, Math.min(cols - 1, Math.floor(b.x / BUCKET)))]) {
        const col = Math.max(0, Math.min(cols - 1, Math.floor(b.x / BUCKET)));
        const add = (0.8 + b.r * 0.4) * 1.2;
        heights[col] = Math.min(MAX_PILE, heights[col] + add);
        blown.splice(i, 1);
        continue;
      }
      if (b.o < 0.04 || b.x < -20 || b.x > width + 20 || b.y > height + 20) {
        blown.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${b.o})`;
      ctx.fill();
    }

    // Draw ground drift.
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height - heights[0]);
    for (let i = 0; i < cols - 1; i++) {
      const x1 = i * BUCKET + BUCKET / 2;
      const x2 = (i + 1) * BUCKET + BUCKET / 2;
      const y1 = height - heights[i];
      const y2 = height - heights[i + 1];
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      ctx.quadraticCurveTo(x1, y1, cx, cy);
    }
    ctx.lineTo(width, height - heights[cols - 1]);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = 'rgba(159,207,240,.24)';
    ctx.fill();
  };

  let lastNow = 0;
  // A screen offers 60 or 120 frames a second and the snow takes 30. Asking
  // for the ones in between makes everything go through its work for each,
  // so the snow sleeps through them.
  let rest: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  const tick = (now: number) => {
    // Ambient snow needs only 30 paints per second. Measure elapsed time
    // separately so 60, 90 and 120 Hz screens have the same weather.
    if (lastNow && now - lastNow < 1000 / 30 - 1) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const dt = lastNow ? Math.min(100, Math.max(0, now - lastNow)) : 0;
    lastNow = now;
    paint(dt);
    if (mode === 'fall') rest = setTimeout(() => { frame = requestAnimationFrame(tick); }, 20);
  };

  const set = (next: SnowMode) => {
    clearTimeout(rest);
    cancelAnimationFrame(frame);
    mode = next;
    lastNow = 0;
    if (mode === 'stop') pointer();
    if (mode !== 'stop') frame = requestAnimationFrame(tick);
  };

  return { size, mode: set, pointer, blow };
}
