// The Arcade frames this page without storage, so leaving and the best distance both go through the page around it.
export const framed = window.parent !== window;
const app = new URLSearchParams(location.search).has('app');
export const hosted = framed || app;
if (app || (framed && matchMedia('(pointer: coarse)').matches)) document.documentElement.classList.add('host');
const tell = (message) => { if (framed) window.parent.postMessage({ source: 'home-for-christmas-game', ...message }, '*'); };
export const leave = framed ? '<button class="go sec leave">Leave game</button>' : '';
export const bindLeave = (menu) => { const b = menu.querySelector('.leave'); if (b) b.onclick = () => tell({ type: 'exit' }); };
export const keepBest = (metres) => tell({ type: 'save', data: String(Math.round(metres)) });
export const askBest = (use) => {
  addEventListener('message', (e) => { if (e.source !== window.parent || e.data?.source !== 'arcade-save') return; const best = Number(e.data.data); if (best > 0) use(best); });
  tell({ type: 'load' });
};
