// A single finger can steer through several jumps, dives and landings.
export function bindTouch(G, el) {
  const I = G.inp;
  let finger = null;
  const active = () => G.mode === 'play' && !G.paused;
  const axis = v => Math.abs(v) < 6.24 ? 0 : Math.max(-1, Math.min(1, -v / 52));

  function release(cancelled) {
    if (!finger) return;
    if (!cancelled && active() && !finger.moved && !G.air && performance.now() - finger.time < 230) {
      G.jumpKey(1);
    }
    G.jumpKey(0);
    if (finger.flying) I.ax = I.ay = 0;
    if (cancelled) {
      I.abs = null;
      I.buf = I.dk = 0;
    }
    finger = null;
  }

  function sync() {
    if (!finger) return;
    if (!active()) return release(true);
    if (finger.flying === G.air) {
      if (finger.swipe && G.pl.on && G.pl.duck <= 0 && I.dk <= 0 && I.buf <= 0) {
        finger.swipe = 0;
        finger.y = finger.lastY;
      }
      return;
    }
    // Keep the stick centred under the thumb when the feather starts or wears off.
    finger.flying = G.air;
    finger.x = finger.lastX;
    finger.y = finger.lastY;
    finger.lane = G.pl.x;
    finger.moved = true;
    finger.swipe = 0;
    finger.steering = false;
    I.abs = null;
    I.ax = I.ay = 0;
    G.jumpKey(0);
  }

  el.addEventListener('pointerdown', e => {
    if (finger || !active() || e.pointerType === 'mouse' || e.target.closest('button')) return;
    finger = {
      id: e.pointerId, time: performance.now(), flying: G.air, lane: G.pl.x,
      x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY,
      moved: false, steering: false, swipe: 0,
    };
  });

  function move(e) {
    sync();
    const f = finger;
    if (!f || e.pointerId !== f.id) return;
    f.lastX = e.clientX;
    f.lastY = e.clientY;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (f.flying) {
      const length = Math.hypot(dx, dy);
      if (length > 74) {
        f.x += dx * (1 - 74 / length);
        f.y += dy * (1 - 74 / length);
      }
      I.abs = null;
      I.ax = axis(e.clientX - f.x);
      I.ay = axis(e.clientY - f.y);
      f.moved = true;
      return;
    }

    if (Math.abs(dx) > 7) f.steering = true;
    if (f.steering) {
      const half = G.S.half(G.pl.s);
      const target = f.lane - dx / Math.min(innerWidth, 520) * half * 3.4 * (G.rev || 1);
      I.abs = Math.max(-half, Math.min(half, target));
      if (Math.abs(target) > half) {
        f.x = e.clientX;
        f.lane = I.abs;
      }
    }

    // Follow the furthest point of a swipe so reversing it can dive out of a glide.
    if (f.steering || Math.abs(dy) > 12) f.moved = true;
    if (f.swipe * dy > 0) {
      f.y = e.clientY;
    } else if (dy < -34 || dy > 40) {
      f.y = e.clientY;
      f.swipe = Math.sign(dy);
      G.jumpKey(0);
      if (dy < 0) G.jumpKey(1);
      else { G.duckKey(1); G.duckKey(0); }
    }
  }

  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', e => {
    if (e.pointerId !== finger?.id) return;
    if (e.clientX !== finger.lastX || e.clientY !== finger.lastY) move(e);
    release(false);
  });
  el.addEventListener('pointercancel', e => { if (e.pointerId === finger?.id) release(true); });
  window.addEventListener('blur', () => release(true));
  return sync;
}
