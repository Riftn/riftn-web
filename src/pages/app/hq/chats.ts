import { useCallback, useEffect, useMemo, useRef } from 'react';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import { heardIt, heardOf, pickFrom, pickNew, wasHeard } from './bag';
import { posted } from './the-list';

/** A ready-made conversation between members of the team. Who speaks is on every line, since a third one can butt in. */
export type Chat = { id: string; mood: string; said: [number, string][] };

const FILE = 25, STORY = '1-2', PARTS = 100, HEARD = 'riftn.hqStory';
const heard = () => { try { return Number(localStorage.getItem(HEARD)) || 0; } catch { return 0; } };

/** Mira and Kai's first hundred are one story, told in order. What they have after that stands on its own. */
const from = (pair: string) => (pair === STORY ? PARTS : 0);
const partOf = (pair: string, at: number) => pair === STORY && at < PARTS;

/** The file a chat is in, or nothing when it is not a chat's name. */
export function placeOf(id: string) {
  const found = /^([0-4]-[0-4])-(\d{3})$/.exec(id);
  return found ? { pair: found[1], at: Number(found[2]) } : undefined;
}

/** Which chat comes next: Mira and Kai's story goes on where you left it, the others are ones you have not heard. */
export function nextChat(index: Record<string, number>, story: number, draw: (bag: string, size: number) => number, random = Math.random) {
  const pairs = Object.keys(index).filter(pair => index[pair] > 0);
  if (!pairs.length) return;
  const parts = Math.min(PARTS, index[STORY] || 0), alone = (pair: string) => index[pair] - (pair === STORY ? parts : 0);
  const others = pairs.filter(pair => alone(pair) > 0);
  if (parts && (!others.length || random() < 0.3)) return STORY + '-' + String(story % parts).padStart(3, '0');
  const pair = others[Math.floor(random() * others.length)], at = draw('chat ' + pair, alone(pair)) + from(pair);
  return pair + '-' + String(at).padStart(3, '0');
}

/** How much of the story there is without a gap. */
const partsIn = (ids: string[]) => { const there = new Set(ids); let parts = 0; while (parts < PARTS && there.has(STORY + '-' + String(parts).padStart(3, '0'))) parts++; return parts; };

/** The same, out of the chats that were read out already. */
export function nextReady(ids: string[], story: number, draw: (bag: string, choices: number[]) => number, random = Math.random) {
  const parts = partsIn(ids), alone = new Map<string, number[]>();
  for (const id of ids) {
    const place = placeOf(id);
    if (place && !partOf(place.pair, place.at)) alone.set(place.pair, [...(alone.get(place.pair) ?? []), place.at - from(place.pair)]);
  }
  if (parts && (!alone.size || random() < 0.15)) return STORY + '-' + String(story % parts).padStart(3, '0');
  if (!alone.size) return;
  const [pair, choices] = [...alone][Math.floor(random() * alone.size)];
  return pair + '-' + String(draw('chat ' + pair, choices) + from(pair)).padStart(3, '0');
}

/** As many as the server looks at. */
const KNOWN = 1500;
const recordings = new Map<string, Promise<{ id: string; said: string[] } | null>>();
/**
 * Where to hear a written line or a whole chat. The first time anyone wants it, it is read out on the spot and kept.
 * When that can't be done you get another that is ready and not one of `known`, so go by the `id` that comes back, or nothing.
 */
export function voiced(id: string, embedded: boolean, known: string[] = []) {
  const kept = recordings.get(id);
  if (kept) return kept;
  const coming = posted('voices', { id, heard: known.slice(-KNOWN) }, embedded).then(answer =>
    typeof answer?.id === 'string' && Array.isArray(answer.said) ? { id: answer.id, said: answer.said as string[] } : null);
  recordings.set(id, coming);
  // Only the thing itself is worth remembering. Anything else may be different in a while.
  void coming.then(found => { if (found?.id !== id) setTimeout(() => recordings.delete(id), 60000); });
  return coming;
}

/** The conversations, fetched a file at a time and only when one is about to be heard. */
export function useChats(on: boolean) {
  const index = useRef<Record<string, number>>({}), ready = useRef<string[]>([]), story = useRef(PARTS), files = useRef(new Map<string, Promise<Chat[]>>());
  useEffect(() => {
    if (!on) return;
    let over = false;
    const timer = setTimeout(() => void fetch('/hq/chats/index.json').then(answer => (answer.ok ? answer.json() : {}) as Promise<Record<string, number>>).then(found => {
      if (!over && found && typeof found === 'object') index.current = found;
    }).catch(() => undefined), 3000);
    void fetch(DEHUB_API_BASE + '/api/hq/voices').then(answer => (answer.ok ? answer.json() : {}) as Promise<{ whole?: string[] }>).then(({ whole }) => {
      if (!over && Array.isArray(whole)) ready.current = whole.filter(id => placeOf(id));
    }).catch(() => undefined);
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
  /** The next one, from the pairs that are both in. Out loud it is one that was read out before; to read there are thousands. */
  const next = useCallback((free: (pair: string) => boolean, loud: boolean) => {
    const parts = partsIn(ready.current), aloud = loud && ready.current.length > 0;
    story.current = aloud && parts ? parts : PARTS;
    return aloud ? nextReady(ready.current.filter(id => free(placeOf(id)!.pair)), heard(), pickFrom)
      : nextChat(Object.fromEntries(Object.entries(index.current).filter(([pair]) => free(pair))), heard(), pickNew);
  }, []);
  /** Whether you have had this one, or it is a part of the story whose turn it is not. */
  const known = useCallback((id: string) => {
    const place = placeOf(id);
    if (!place) return true;
    return partOf(place.pair, place.at) ? place.at !== heard() % story.current : wasHeard('chat ' + place.pair, place.at - from(place.pair));
  }, []);
  /** Every one you have had, so the server does not offer it again. */
  const past = useCallback(() => Object.entries(index.current).flatMap(([pair, size]) =>
    heardOf('chat ' + pair, size - from(pair)).map(at => pair + '-' + String(at + from(pair)).padStart(3, '0'))), []);
  const begun = useCallback((id: string) => {
    const place = placeOf(id);
    if (place && !partOf(place.pair, place.at)) heardIt('chat ' + place.pair, place.at - from(place.pair));
  }, []);
  /** Remembers how far the story got, once a part of it has been told to the end. */
  const told = useCallback((id: string) => {
    const place = placeOf(id);
    if (!place || !partOf(place.pair, place.at) || place.at !== heard() % story.current) return;
    // After the last part it starts again.
    try { localStorage.setItem(HEARD, String(heard() + 1)); } catch { /* From the start next time. */ }
  }, []);
  return useMemo(() => ({ find, next, known, past, begun, told }), [find, next, known, past, begun, told]);
}
