/**
 * Read + edit one surface's nav order, with the account push.
 *
 * `save` takes the new on-screen order. Ids that weren't on screen (filtered
 * out, or only on the other platform) keep their place via mergeNavOrder.
 *
 * @module hooks/use-nav-order
 */

import { useCallback } from 'react';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import {
  NAV_ORDER_PREF_KEYS,
  mergeMenuOrder,
  mergeNavOrder,
  readNavOrder,
  useNavOrder,
  writeNavOrder,
  type NavOrderSurface,
} from '@/lib/nav-order';

export function useNavOrderEditor(surface: NavOrderSurface, defaultIds: string[]) {
  const order = useNavOrder(surface);
  // setPref rather than useSyncedPreference: ViewingPreferencesSync owns the
  // inbound half, and a second registration would race it.
  const prefs = useUserPreferences();

  const save = useCallback((visible: string[]) => {
    const saved = readNavOrder(surface);
    const merge = surface === 'menu' ? mergeMenuOrder : mergeNavOrder;
    const next = merge(saved.length ? saved : defaultIds, visible);
    writeNavOrder(surface, next);
    prefs?.setPref(NAV_ORDER_PREF_KEYS[surface], next);
  }, [surface, defaultIds, prefs]);

  const reset = useCallback(() => {
    writeNavOrder(surface, []);
    prefs?.setPref(NAV_ORDER_PREF_KEYS[surface], []);
  }, [surface, prefs]);

  return { order, customised: order.length > 0, save, reset };
}

/** Home pins are a subset of menu ids. Unlike a reordering, removal must stick. */
export function useHomeShortcuts() {
  const pins = useNavOrder('home');
  const prefs = useUserPreferences();
  const toggle = useCallback((id: string) => {
    const previous = readNavOrder('home');
    const next = previous.includes(id) ? previous.filter(pin => pin !== id) : [...previous, id];
    writeNavOrder('home', next);
    prefs?.setPref(NAV_ORDER_PREF_KEYS.home, next);
  }, [prefs]);
  return { pins, toggle };
}

/**
 * Desktop rail rows hidden under More (Edit menu tick boxes). `setHidden`
 * saves the whole list; `reset` brings every row back.
 */
export function useRailHidden() {
  const [hidden, setHidden] = useSavedIds('railHidden');
  const reset = useCallback(() => setHidden([]), [setHidden]);
  return { hidden, setHidden, reset };
}

/** One of the rail's saved lists, with the account push. */
export function useSavedIds(surface: 'railHidden' | 'railTop' | 'railFolded') {
  const ids = useNavOrder(surface);
  const prefs = useUserPreferences();
  const save = useCallback((next: string[]) => {
    writeNavOrder(surface, next);
    prefs?.setPref(NAV_ORDER_PREF_KEYS[surface], next);
  }, [surface, prefs]);
  return [ids, save] as const;
}
