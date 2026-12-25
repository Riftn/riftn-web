import { useCallback, useSyncExternalStore } from 'react';
import { tipWeek, type TipPace } from './creator-tip';

/** How often a creator wants tips and the last one they closed, per account on this browser. */
export interface TipPrefs { pace: TipPace; closedWeek: number }

const DEFAULTS: TipPrefs = { pace: 'week', closedWeek: -1 };
const keyFor = (wallet: string) => `dehub_creator_tips:${wallet.toLowerCase()}`;
const listeners = new Set<() => void>();
const cache = new Map<string, TipPrefs>();

function read(wallet: string): TipPrefs {
  const cached = cache.get(wallet);
  if (cached) return cached;
  let prefs = DEFAULTS;
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(wallet)) ?? 'null') as Partial<TipPrefs> | null;
    prefs = {
      pace: saved?.pace === 'month' || saved?.pace === 'off' ? saved.pace : 'week',
      closedWeek: typeof saved?.closedWeek === 'number' ? saved.closedWeek : -1,
    };
  } catch { /* blocked or broken storage: weekly tips */ }
  cache.set(wallet, prefs);
  return prefs;
}

function write(wallet: string, prefs: TipPrefs) {
  cache.set(wallet, prefs);
  try { localStorage.setItem(keyFor(wallet), JSON.stringify(prefs)); } catch { /* lasts for this visit */ }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useCreatorTipPrefs(wallet: string | null | undefined) {
  const prefs = useSyncExternalStore(subscribe, () => (wallet ? read(wallet) : DEFAULTS), () => DEFAULTS);
  const close = useCallback(() => { if (wallet) write(wallet, { ...read(wallet), closedWeek: tipWeek(Date.now()) }); }, [wallet]);
  const setPace = useCallback((pace: TipPace) => { if (wallet) write(wallet, { ...read(wallet), pace }); }, [wallet]);
  return { prefs, close, setPace };
}
