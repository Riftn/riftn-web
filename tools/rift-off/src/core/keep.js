/**
 * What the player keeps between visits: settings and best runs. Inside the
 * arcade the frame has no storage of its own, so the page around it holds the
 * same text (`save` and `load` messages). Everywhere else localStorage does.
 */
const KEY = 'riftoff';
let all = {};
const waiting = new Set();
const embedded = window.parent !== window;

function merge(text) {
  try {
    const got = JSON.parse(text ?? '{}');
    if (got && typeof got === 'object') all = { ...got, ...all };
  } catch {
    /* not ours */
  }
}

try {
  merge(localStorage.getItem(KEY));
} catch {
  /* closed */
}

const post = (m) => {
  try {
    window.parent.postMessage({ source: 'war-game', ...m }, '*');
  } catch {
    /* nobody there */
  }
};

if (embedded) {
  addEventListener('message', (e) => {
    if (e.source !== window.parent || e.data?.source !== 'arcade-save' || typeof e.data.data !== 'string') return;
    merge(e.data.data);
    for (const fn of waiting) fn();
    waiting.clear();
  });
  post({ type: 'load' });
}

export const keep = {
  get: (name) => all[name],
  set(name, value) {
    all[name] = value;
    const text = JSON.stringify(all);
    if (embedded) post({ type: 'save', data: text });
    try {
      localStorage.setItem(KEY, text);
    } catch {
      /* closed */
    }
  },
  /** Runs once if the page hands something over after the game has started. */
  onLoad: (fn) => waiting.add(fn),
};
