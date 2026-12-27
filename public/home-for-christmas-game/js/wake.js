// The loading screen is the start screen asleep: a/wake.webp is a picture of the first moment of the title, eyes shut.
// The moonlight comes up as the game loads, the live scene takes the picture's place, and then they open their eyes.
// If the title's camera, mum, babies or first stretch of forest change, the two pictures have to be drawn again.
const STEPS = 24, STEP = 1 / 30;      // how far into the title the picture was taken

export function dawn(G, lo) {
  const id = n => document.getElementById(n), bar = id('br'), fill = id('lb'), dark = id('dk'), pic = id('wk');
  const show = () => { pic.style.opacity = 1; }; if (pic.complete && pic.naturalWidth) show(); else pic.addEventListener('load', show);
  let top = 0;
  const at = p => { top = Math.max(top, Math.min(1, p)); fill.style.transform = `scaleX(${top})`; dark.style.opacity = .8 * (1 - top); bar.setAttribute('aria-valuenow', Math.round(top * 100)); };

  // the same few steps the picture took, unseen, so the live scene starts exactly where the picture is
  const settle = () => { const g = G.gfx, draw = g.render; g.render = () => {}; try { for (let i = 0; i < STEPS; i++) G.frame(STEP); } finally { g.render = draw; } g.fx.fade = 1; };

  const up = () => {
    at(1); const all = [G.mum, ...G.kids.map(k => k.a)]; all.forEach(a => { a.shut = 1; }); settle();
    const t0 = performance.now(); let last = t0, calm = 0;
    // the first live frames are slow ones: wait for a few good ones behind the picture before showing them
    const wait = t => { calm = t - last < 90 ? calm + 1 : 0; last = t; if ((calm > 5 && t - t0 > 900) || t - t0 > 2600) reveal(); else requestAnimationFrame(wait); }; requestAnimationFrame(wait);
    const reveal = () => {
      const a = lo.querySelector('h1'), b = document.querySelector('#ui .menu.title h1'); if (b) { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); a.style.transition = 'transform .6s ease-in-out'; a.style.transform = `translate(${q.left - p.left}px,${q.top - p.top}px)`; }
      id('bed').style.opacity = 0; bar.style.opacity = 0; setTimeout(open, 620);
    };
    const open = () => {
      lo.style.pointerEvents = 'none'; document.body.className = ''; lo.remove();
      const t1 = performance.now(), lids = t => { let shut = 0; all.forEach((a, i) => { const u = Math.max(0, Math.min(1, (t - t1) / 520 - i * .32)); a.shut = 1 - u * u * (3 - 2 * u); a.nextBlink = Math.max(a.nextBlink, 1.2); shut = Math.max(shut, a.shut); }); if (shut > 0) requestAnimationFrame(lids); }; requestAnimationFrame(lids);
    };
  };
  return { at, up };
}
