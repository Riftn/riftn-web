import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { API_ORIGIN } from '@/lib/api/api-origin';
import { DEHUB_API_BASE, getAuthToken } from '@/lib/api/dehub/core';
import { gameVoice, type VoiceRoster, type VoiceVolumes } from '@/lib/game-voice/game-voice';
import { signIn } from '../app/hq/useTogether';
import type { Pass } from './air';
import { myLook } from './look';
import { KEEP, added, emotes, far, near, recalled, type Card, type Corner, type Earlier, type Hall, type Line, type Look } from './wire';
import type { Walk } from './walk';

export type Refusal = 'signin' | 'slow' | 'refused' | 'banned' | 'away' | 'empty' | 'taken' | 'full' | /** They have left. */ 'gone' | /** They take no private messages from you. */ 'closed' | 'asked' | 'member' | 'crowded' | 'reported';
/** The people you talk with in private, you as well, and who of them is in the square now. */
export type Group = { people: { name: string; here: boolean }[] };
export type Invited = { id: string; n: number; name: string; size: number; /** When it came, on this page's own clock. */ at: number };
/** Somebody in the square, by the number they have for now and the name that goes with it. */
export type Someone = { n: number; name: string };
/** How long an invitation can be answered. */
const ASKED_MS = 115_000;
/** What the hats of the street performers take, or nothing while tips are off. */
export type Tips = { to: string[]; amounts: number[]; /** The smallest amount somebody can type, or nothing where only the quick picks will do. */ least?: number };
export type TipTrouble = 'signin' | 'kids' | 'short' | 'slow' | 'refused' | 'away';
/** The corners out in the square come first, and then the stage inside the Town Hall. */
export const INSIDE = 8;
type Entry = { tips?: Tips;  ok?: true; error?: Refusal; you: number; name: string; code: string; signedIn: boolean; insideHost?: boolean; staff: boolean; corners: (Corner & { hall: Hall | null })[]; /** The stage inside the Town Hall, from a server that knows of it. */ inside?: Corner & { hall: Hall | null }; people: Card[]; hall?: Pass };

export const stillUrl = (id: string) => `${API_ORIGIN}/api/square/still/${id}.jpg`;

/** Your line to everyone else in the square. */
export function useSquare({ on, embedded, account, code, build }: {
  on: boolean; embedded: boolean; account: string; code: string | null;
  /** Makes the world, once the server has said where the corners are. */
  build: (corners: Corner[]) => Promise<Walk>;
}) {
  const [state, setState] = useState<'out' | 'joining' | 'in' | 'moved' | 'full'>('out');
  const [me, setMe] = useState({ n: 0, name: '', code: '', signedIn: false, insideHost: false, staff: false });
  const [halls, setHalls] = useState<(Hall | null)[]>([]);
  const [corners, setCorners] = useState<Corner[]>([]);
  const [count, setCount] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  /** The line that older ones can still be fetched before, or null at the first there is. */
  const [before, setBefore] = useState<number | null>(null);
  const [pass, setPass] = useState<Pass | null>(null);
  const [tips, setTips] = useState<Tips | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [invited, setInvited] = useState<Invited[]>([]);
  const [failed, setFailed] = useState(false);
  const socket = useRef<Socket | null>(null), walk = useRef<Walk | null>(null), names = useRef(new Map<number, string>());
  const maker = useRef(build); maker.current = build;

  useEffect(() => {
    if (!on) return;
    const life = new AbortController(), known = names.current;
    let line: Socket | undefined, timer: ReturnType<typeof setInterval> | undefined, sent = '', token = '', mine = 0, room = code, latest: (Hall | null)[] = [];
    setState('joining');
    const enter = () => line!.emit('enter', { look: myLook(), code: room, pose: walk.current?.where() }, async (entry: Entry) => {
      if (life.signal.aborted) return;
      if (!entry.ok) { if (entry.error === 'full') { setState('full'); line!.disconnect(); } return; }
      const all = entry.inside ? [...entry.corners, entry.inside] : entry.corners;
      if (!walk.current) {
        const made = await maker.current(all).catch(() => null);
        if (life.signal.aborted || !made) { made?.dispose(); if (!life.signal.aborted) setFailed(true); return; }
        walk.current = made;
        const x = Math.random() * 6 - 1.5, z = 8.5 + Math.random() * 3;
        made.start(x, z);
      }
      mine = entry.you; sent = ''; room = entry.code;
      known.clear(); for (const [n, name] of entry.people) known.set(n, name);
      walk.current.arrive(mine, myLook(), entry.people);
      // People who came or left while the world was being made.
      for (const { event, data } of waiting.splice(0)) hear[event](data as never);
      const now = all.map(({ hall }) => hall); latest = now;
      setCorners(all); setHalls(now); walk.current.halls(now);
      setMe({ n: mine, name: entry.name, code: entry.code, signedIn: entry.signedIn, insideHost: entry.insideHost === true, staff: entry.staff });
      setTips(entry.tips ?? null); setPass(entry.hall ?? null); setCount(known.size + 1); setState('in');
    });
    const hear = {
      in: (cards: Card[]) => {
        const fresh = cards.filter(([n]) => n !== mine);
        for (const [n, name] of fresh) known.set(n, name);
        walk.current?.joined(fresh); setCount(known.size + 1);
      },
      out: (gone: number[]) => { gone.forEach(n => known.delete(n)); walk.current?.left(gone); setCount(known.size + 1); },
    };
    const waiting: { event: keyof typeof hear; data: unknown }[] = [];
    void Promise.all([import('socket.io-client'), signIn(embedded, life.signal)]).then(([{ io }, account]) => {
      if (life.signal.aborted) return;
      token = account;
      line = socket.current = io(DEHUB_API_BASE + '/square', {
        // Read again at every handshake, since sign-ins are renewed.
        auth: give => give({ token: embedded ? token : getAuthToken() || token }),
        transports: ['websocket', 'polling'],
      });
      line.on('connect', enter);
      line.on('disconnect', () => { mine = 0; setGroup(null); setState(now => now === 'in' ? 'joining' : now); });
      for (const event of ['in', 'out'] as const) line.on(event, (data: never) => { if (mine) hear[event](data); else waiting.push({ event, data }); });
      line.on('m', (packed: string) => walk.current?.near(near(packed)));
      line.on('f', (packed: string) => walk.current?.far(far(packed)));
      const held = (next: (Hall | null)[]) => { latest = next; setHalls(next); walk.current?.halls(next); };
      line.on('halls', (next: (Hall | null)[]) => held([...next, ...latest.slice(next.length)]));
      line.on('inside', (next: Hall | null) => { if (latest.length > INSIDE) held([...latest.slice(0, INSIDE), next]); });
      line.on('chat', (said: Line) => {
        const incoming = mine ? { ...said, own: said.n === mine } : said;
        setLines(old => added(old, incoming));
      });
      // Only the people it is for get these.
      line.on('private', (said: Line) => setLines(old => added(old, { ...said, own: said.n === mine })));
      line.on('group', (now: Group | null) => setGroup(now));
      line.on('invited', (one: Omit<Invited, 'at'>) => setInvited(old => [...old.filter(({ name }) => name !== one.name), { ...one, at: performance.now() }].slice(-3)));
      line.on('past', (past: Earlier[], next?: number | null) => { setLines(old => recalled(old, past)); setBefore(next ?? null); });
      line.on('tipped', ({ n, to, amount }: { n: number; to: string; amount: number }) => walk.current?.tipped(n, to, amount));
      line.on('ended', () => setPass(null));
      if (embedded) gameVoice.lend(token);
      line.on('voice', (roster: VoiceRoster) => gameVoice.roster(roster));
      line.on('vol', (volumes: VoiceVolumes) => gameVoice.volumes(volumes));
      // The same account walked in somewhere else, and the newest one stays.
      line.on('closed', () => { setState('moved'); line?.disconnect(); gameVoice.roster(null); });
      timer = setInterval(() => {
        const pose = walk.current?.where().map(value => Math.round(value * 100) / 100), next = String(pose);
        if (!mine || !pose || !line?.connected || next === sent) return;
        sent = next; line.volatile.emit('s', pose);
      }, 200);
    }).catch(() => setFailed(true));
    return () => {
      life.abort(); clearInterval(timer); line?.disconnect(); socket.current = null; gameVoice.roster(null);
      walk.current?.dispose(); walk.current = null; known.clear();
      setState('out'); setLines([]); setBefore(null); setPass(null); setGroup(null); setInvited([]);
    };
  }, [on, embedded, account, code]);

  const ask = useCallback(async <R extends { error?: string }>(event: string, body: object): Promise<R | { error: Refusal }> => {
    if (!socket.current?.connected) return { error: 'away' };
    return socket.current.timeout(8000).emitWithAck(event, body).catch(() => ({ error: 'away' }));
  }, []);
  const host = useCallback(async (corner: number, title: string): Promise<{ pass?: Pass; error?: Refusal }> => {
    const reply = await ask<{ hall?: Pass; error?: Refusal }>('host', { corner, title });
    if ('hall' in reply && reply.hall) { setPass(reply.hall); return { pass: reply.hall }; }
    return { error: reply.error as Refusal };
  }, [ask]);
  useEffect(() => {
    if (!invited.length) return;
    const timer = setTimeout(() => setInvited(old => old.slice(1)), Math.max(0, invited[0].at + ASKED_MS - performance.now()));
    return () => clearTimeout(timer);
  }, [invited]);
  const answer = useCallback(async (id: string, yes: boolean) => {
    const { error } = await ask<{ error?: Refusal }>('answer', { id, yes });
    if (error !== 'away') setInvited(old => old.filter(one => one.id !== id));
    return error as Refusal | undefined;
  }, [ask]);
  const reading = useRef(false), full = lines.length >= KEEP;
  /** Fetches the lines before the oldest, one page at a time. */
  const earlier = useCallback(async () => {
    if (!before || full || reading.current) return;
    reading.current = true;
    // The server answers one page every fifth of a second.
    const [reply] = await Promise.all([ask<{ past?: Earlier[]; next?: number | null; error?: string }>('earlier', { before }), new Promise(done => setTimeout(done, 250))]);
    reading.current = false;
    if (!('past' in reply) || !reply.past) return;
    const { past, next } = reply; setLines(old => recalled(old, past)); setBefore(next ?? null);
  }, [ask, before, full]);
  return {
    earlier, hasEarlier: before !== null && !full, state, failed, tips, me, halls, corners, count, lines, pass, walk, names,
    host, group, invited, answer,
    /** Words for one person, or for your group. */
    whisper: useCallback(async ({ n, name }: Someone, text: string) => (await ask<{ error?: Refusal }>('whisper', { n, name, text })).error as Refusal | undefined, [ask]),
    sayGroup: useCallback(async (text: string) => (await ask<{ error?: Refusal }>('group', { text })).error as Refusal | undefined, [ask]),
    invite: useCallback(async ({ n, name }: Someone) => (await ask<{ error?: Refusal }>('invite', { n, name })).error as Refusal | undefined, [ask]),
    /** No more private words from them today. */
    hush: useCallback(async ({ n, name }: Someone) => (await ask<{ error?: Refusal }>('hush', { n, name })).error as Refusal | undefined, [ask]),
    /** Blocks whoever wrote a private line, everywhere on Riftn. */
    block: useCallback(async ({ id }: Line) => (await ask<{ error?: Refusal }>('block', { id })).error as Refusal | undefined, [ask]),
    /** Reports them. Private words are kept nowhere, so the line goes along from here. */
    report: useCallback(async ({ id, text }: Line, reason: string, note: string) => (await ask<{ error?: Refusal }>('report', { id, text, reason, note })).error as Refusal | undefined, [ask]),
    ungroup: useCallback(async () => (await ask<{ error?: Refusal }>('ungroup', {})).error as Refusal | undefined, [ask]),
    /** Walks in again, after another screen took over or the square was full. */
    again: useCallback(() => { setState('joining'); socket.current?.connect(); }, []),
    say: useCallback(async (text: string) => (await ask<{ error?: Refusal }>('chat', { text })).error, [ask]),
    end: useCallback((corner: number) => ask('end', { corner }), [ask]),
    watch: useCallback((corner: number) => ask<{ path?: string; picture?: boolean; error?: string }>('watch', { corner }), [ask]),
    /** How many tokens you have, and putting some of them into a hat. */
    purse: useCallback(() => ask<{ balance?: number; error?: TipTrouble }>('purse', {}) as Promise<{ balance?: number; error?: TipTrouble }>, [ask]),
    tip: useCallback((body: { to: string; amount: number; key: string }) => ask<{ balance?: number; error?: TipTrouble }>('tip', body) as Promise<{ balance?: number; error?: TipTrouble }>, [ask]),
    unwatch: useCallback(() => { socket.current?.emit('unwatch'); }, []),
    still: useCallback((jpeg: ArrayBuffer) => { socket.current?.emit('still', jpeg); }, []),
    dress: useCallback((look: Look) => { walk.current?.dress(look); socket.current?.emit('look', look); }, []),
    emote: useCallback((e: (typeof emotes)[number]) => { walk.current?.emote(emotes.indexOf(e) + 1); socket.current?.emit('emote', { e }); }, []),
  };
}
export type SquareLine = ReturnType<typeof useSquare>;
