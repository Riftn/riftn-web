const waiting = new Set<() => void>();
let working = false;

const whenIdle = (run: () => void) => typeof requestIdleCallback === 'function'
  ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 50);

function tellOne() {
  const [tell] = waiting;
  working = !!tell;
  if (!tell) return;
  waiting.delete(tell);
  tell();
  whenIdle(tellOne);
}

/** Runs `tell` after `ms`, one card per pause of the phone. Returns how to call it off. */
export function tellCardLater(tell: () => void, ms: number): () => void {
  const timer = setTimeout(() => {
    waiting.add(tell);
    if (!working) { working = true; whenIdle(tellOne); }
  }, ms);
  return () => { clearTimeout(timer); waiting.delete(tell); };
}
