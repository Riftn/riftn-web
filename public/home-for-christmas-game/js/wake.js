// The loading screen is a snowflake turning in the dark. It fades into the start screen once the game is ready and running smoothly.
export function dawn(G, lo) {
  const bar = document.getElementById('br'); let top = 0;
  const at = p => { top = Math.max(top, Math.min(1, p)); bar.setAttribute('aria-valuenow', Math.round(top * 100)); };

  const up = () => {
    at(1); const t0 = performance.now(); let last = t0, calm = 0;
    // the first live frames are slow ones: wait for a few good ones behind the snowflake before showing them
    const wait = t => { calm = t - last < 90 ? calm + 1 : 0; last = t; if ((calm > 5 && t - t0 > 900) || t - t0 > 2600) reveal(); else requestAnimationFrame(wait); }; requestAnimationFrame(wait);
    const reveal = () => { G.gfx.fx.fade = 1; lo.style.pointerEvents = 'none'; lo.style.opacity = 0; document.body.className = ''; setTimeout(() => lo.remove(), 620); };
  };
  return { at, up };
}
