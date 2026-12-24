import { useCallback, useEffect, useRef } from 'react';
import { posted } from './the-list';

/** A ready-made conversation between members of the team. Who speaks is on every line, since a third one can butt in. */
export type Chat = { id: string; mood: string; said: [number, string][] };

const FILE = 25, STORY = '1-2', HEARD = 'riftn.hqStory';
const heard = () => { try { return Number(localStorage.getItem(HEARD)) || 0; } catch { return 0; } };

/** The file a chat is in, or nothing when it is not a chat's name. */
export function placeOf(id: string) {
  const found = /^([0-4]-[0-4])-(\d{1,3})$/.exec(id);
  return found ? { pair: found[1], at: Number(found[2]) } : undefined;
}

/** Which chat comes next: Mira and Kai's story goes on where you left it, the others come out of a shuffled bag. */
export function nextChat(index: Record<string, number>, story: number, draw: (bag: string, size: number) => number, random = Math.random) {
  const pairs = Object.keys(index).filter(pair => index[pair] > 0);
  if (!pairs.length) return;
  const pair = index[STORY] > 0 && random() < 0.3 ? STORY : pairs[draw('pairs', pairs.length)] ?? pairs[0];
  const at = pair === STORY ? story % index[STORY] : draw('chat ' + pair, index[pair]);
  return pair + '-' + String(at).padStart(3, '0');
}

const recordings = new Map<string, Promise<{ id: string; said: string[] } | null>>();
/**
 * Where to hear a written line or a whole chat. The first time anyone wants it, it is read out on the spot and kept.
 * When that can't be done today you get another that is ready, so go by the `id` that comes back, or nothing.
 */
export function voiced(id: string, embedded: boolean) {
  const kept = recordings.get(id);
  if (kept) return kept;
  const coming = posted('voices', { id }, embedded).then(answer =>
    typeof answer?.id === 'string' && Array.isArray(answer.said) ? { id: answer.id, said: answer.said as string[] } : null);
  recordings.set(id, coming);
  // Only the thing itself is worth remembering. Anything else may be different in a while.
  void coming.then(found => { if (found?.id !== id) setTimeout(() => recordings.delete(id), 60000); });
  return coming;
}

/** The conversations, fetched a file at a time and only when one is about to be heard. */
export function useChats(on: boolean) {
  const index = useRef<Record<string, number>>({}), files = useRef(new Map<string, Promise<Chat[]>>());
  useEffect(() => {
    if (!on) return;
    let over = false;
    const timer = setTimeout(() => void fetch('/hq/chats/index.json').then(answer => (answer.ok ? answer.json() : {}) as Promise<Record<string, number>>).then(found => {
      if (!over && found && typeof found === 'object') index.current = found;
    }).catch(() => undefined), 3000);
    return () => { over = true; clearTimeout(timer); };
  }, [on]);
  const find = useCallback(async (id: string) => {
    const place = placeOf(id);
    if (!place) return;
    const file = place.pair + '-' + Math.floor(place.at / FILE);
    if (!files.current.has(file)) files.current.set(file, fetch('/hq/chats/' + file + '.json').then(answer => { if (!answer.ok) throw new Error('missing'); return answer.json(); }));
    const chats = await files.current.get(file)!.catch(() => { files.current.delete(file); return []; });
    return chats.find(chat => chat.id === id);
  }, []);
  const next = useCallback((draw: (bag: string, size: number) => number) => nextChat(index.current, heard(), draw), []);
  /** Remembers how far the story got, once a part of it has been told to the end. */
  const told = useCallback((id: string) => {
    const place = placeOf(id);
    if (place?.pair !== STORY || place.at !== heard() % index.current[STORY]) return;
    // After the last part it starts again, or goes on if new parts have come in.
    try { localStorage.setItem(HEARD, String(heard() + 1)); } catch { /* From the start next time. */ }
  }, []);
  return { find, next, told };
}
