// The loading screen is a snowflake rolling along a bar, growing as it goes. It fades into the start screen once the game is ready and running smoothly.
export function dawn(G, lo) {
  const bar = document.getElementById('br'), fill = bar.querySelector('#tk i'), roll = bar.querySelector('#rl'), flake = roll.firstElementChild, num = bar.querySelector('#pc span'); let top = 0, seen = 0, last = 0, run = 1;
  document.getElementById('sn').innerHTML = Array.from({ length: 26 }, () => { const z = .35 + Math.random() * .9, t = 14 / z; return `<i style="left:${(Math.random() * 100).toFixed(1)}%;width:${(3 * z).toFixed(1)}px;height:${(3 * z).toFixed(1)}px;opacity:${(.1 + .26 * z * z).toFixed(2)};animation-duration:${t.toFixed(1)}s;animation-delay:-${(Math.random() * t).toFixed(1)}s"></i>`; }).join('');
  // how much has really arrived. between two arrivals it creeps on a little, so it never looks stuck, and it only says 100 when the game is there
  const at = p => { top = Math.max(top, Math.min(1, p)); };
  const step = t => {
    if (!run) return; const dt = Math.min(.25, (t - last) / 1000 || 0); last = t; const to = top >= 1 ? 1 : Math.min(.99, top * .97 + .03);
    seen = Math.max(seen, seen + (to - seen) * (1 - Math.exp(-dt * (top >= 1 ? 9 : 3)))); if (top >= 1 && seen > .995) seen = 1; const k = (seen * 100).toFixed(1);
    fill.style.transform = `translateX(${k - 100}%)`; roll.style.transform = `translateX(${k}%)`; flake.style.transform = `scale(${(.7 + .65 * seen).toFixed(3)})`; const n = Math.floor(seen * 100); num.textContent = n; bar.setAttribute('aria-valuenow', n); setTimeout(() => requestAnimationFrame(step), 90);
  }; requestAnimationFrame(step);

  const up = () => {
    at(1); const t0 = performance.now(); let last = t0, calm = 0;
    // the first live frames are slow ones: wait for a few good ones behind the bar before showing them
    const wait = t => { calm = t - last < 90 ? calm + 1 : 0; last = t; if ((calm > 5 && t - t0 > 900) || t - t0 > 2600) reveal(); else requestAnimationFrame(wait); }; requestAnimationFrame(wait);
    const reveal = () => { G.gfx.fx.fade = 1; lo.style.pointerEvents = 'none'; lo.style.opacity = 0; document.body.className = ''; setTimeout(() => { run = 0; lo.remove(); }, 620); };
  };
  return { at, up };
}
