// The Arcade frames this page without storage, so leaving and the best distance both go through the page around it.
export const framed = window.parent !== window;
const app = new URLSearchParams(location.search).has('app');
export const hosted = framed || app;
if (app || (framed && matchMedia('(pointer: coarse)').matches)) document.documentElement.classList.add('host');
const tell = (message) => { if (framed) window.parent.postMessage({ source: 'home-for-christmas-game', ...message }, '*'); };
export const leave = framed ? '<button class="go sec leave">Leave game</button>' : '';
export const bindLeave = (menu) => { const b = menu.querySelector('.leave'); if (b) b.onclick = () => tell({ type: 'exit' }); };
// what is kept: 'run <best metres in one run>;was <whatever was kept before>'. an older plain number was added up over several goes, so it is kept but not counted
let was = '', taught = false;
const put = (best) => { const t = `run ${Math.round(best)};was ${was}`; tell({ type: 'save', data: t }); try { localStorage.setItem('hfc.run', t); } catch { /* no storage here */ } };
const take = (t) => { const m = /^run (\d+);was (\d*)/.exec(t || ''); if (!m) { was = String(parseInt(t, 10) || ''); return 0; } was = m[2]; taught = true; return +m[1]; };
export const keepBest = put;
// anyone with a run behind them, or who has been through the moves, has been taught
export const known = () => taught;
export const keepKnown = (best) => { taught = true; put(best); };
const HERE = 'home-for-christmas-game';
// The leaderboard on the end screen: the page around the game saves the run and sends the rows back (../../arcade/after-run.js).
export const showBoard = (dist, best, slot) => window.arcadeBoard?.over(HERE, [Math.round(dist), Math.round(best)], slot);
export const askBest = (kept) => {
  const use = (best) => { if (best > 0) window.arcadeBoard?.best(HERE, best); kept(best); };
  if (!framed) { try { use(take(localStorage.getItem('hfc.run') || localStorage.getItem('hfc.best'))); } catch { /* no storage here */ } return; }
  addEventListener('message', (e) => { if (e.source !== window.parent || e.data?.source !== 'arcade-save') return; const best = take(e.data.data); if (best > 0) use(best); });
  tell({ type: 'load' });
};
