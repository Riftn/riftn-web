import { useSyncExternalStore } from 'react';

// IDs are persisted independently of display order and the Stories / Live shelf.
export const todayBackgrounds = [
  { id: 'wave', label: 'Wave' },
  { id: 'clouds', label: 'Clouds' },
  { id: 'stardust', label: 'Stardust' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'blossom', label: 'Blossom' },
  { id: 'chrome', label: 'Chrome' },
  { id: 'galaxy', label: 'Galaxy' },
  { id: 'lava', label: 'Lava' },
  { id: 'lagoon', label: 'Lagoon' },
  { id: 'gold', label: 'Gold' },
  { id: 'neon-rain', label: 'Neon rain' },
  { id: 'blue-glass', label: 'Blue glass' },
  { id: 'eclipse', label: 'Eclipse' },
  { id: 'matrix', label: 'Matrix' },
  { id: 'snowfall', label: 'Snowfall' },
  { id: 'koi', label: 'Koi' },
  { id: 'equalizer', label: 'Equalizer' },
  { id: 'dunes', label: 'Dunes' },
  { id: 'fireflies', label: 'Fireflies' },
  { id: 'opal', label: 'Opal' },
  { id: 'outrun', label: 'Outrun' },
  { id: 'moonlight', label: 'Moonlight' },
] as const;

const key = 'riftn.todayBar.v1';
type TodayPreference = { hidden: boolean; index: number; createIndex: number };

function read(): TodayPreference {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    // Older builds also saved Wave when someone only toggled visibility.
    const background = saved?.background === 'wave' && !saved?.swiped ? null : saved?.background;
    return {
      hidden: saved?.hidden === true,
      createIndex: todayBackgrounds.findIndex(item => item.id === saved?.createBackground),
      index: todayBackgrounds.findIndex(item => item.id === background),
    };
  } catch {
    return { hidden: false, index: -1, createIndex: -1 };
  }
}

let current = read();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function save(next: TodayPreference) {
  if (current.index === next.index && current.createIndex === next.createIndex && current.hidden === next.hidden) return;
  current = next;
  try {
    localStorage.setItem(key, JSON.stringify({
      hidden: next.hidden,
      background: todayBackgrounds[next.index]?.id ?? null,
      swiped: next.index >= 0,
      createBackground: todayBackgrounds[next.createIndex]?.id ?? null,
    }));
  } catch { /* Keep the choice in memory when device storage is unavailable. */ }
  listeners.forEach(listener => listener());
}

export function useTodayBarHidden() {
  return useSyncExternalStore(subscribe, () => current.hidden, () => false);
}

export function useTodayBackground() {
  return useSyncExternalStore(subscribe, () => current.index, () => -1);
}

// The standalone Create key is opt-in independently of swiping the full bar.
export function useCreateBackground() {
  return useSyncExternalStore(subscribe, () => current.createIndex, () => -1);
}

export function selectCreateBackground(createIndex: number) {
  if (Number.isInteger(createIndex) && (createIndex === -1 || todayBackgrounds[createIndex])) {
    save({ ...current, createIndex });
  }
}

export function setTodayBarHidden(hidden: boolean) {
  save({ ...current, hidden });
}

export function selectTodayBackground(index: number) {
  if (Number.isInteger(index) && (index === -1 || todayBackgrounds[index])) save({ ...current, index });
}

export function stepTodayBackground(direction: 1 | -1) {
  // Original is the slot before the first theme, and swiping back restores it.
  const next = current.index + direction;
  if (next < -1) selectTodayBackground(todayBackgrounds.length - 1);
  else if (next >= todayBackgrounds.length) selectTodayBackground(-1);
  else selectTodayBackground(next);
}
