import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Socket } from 'socket.io-client';
import { DEHUB_API_BASE, getAuthToken, isTokenExpired, refreshTokenShared } from '@/lib/api/dehub/core';
import { gameVoice, type VoiceRoster, type VoiceVolumes } from '@/lib/game-voice/game-voice';
import type { enter } from './scene';
import type { Spot, Visitor } from './visitors';
import { act, hear, note, settle, write, type Heard, type Said } from './chat-log';

export type { Said };

export type Refusal = 'signin' | 'slow' | 'refused' | 'banned' | 'away' | 'empty';
type Bridge = { postMessage: (message: string) => void };
type Snapshot = [id: string, ...pose: Spot][];

/** What the team talks about next: which of the saved conversations, and the work it is about. */
export type Cue = { kind: 'news' | 'talk'; pick: number; about?: string };

/** How long to wait before asking for a place, or sending your words, once more. */
const AGAIN_MS = 3000;
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

/** The account's sign-in. Inside the app the page has none of its own, so it asks the app. */
export function signIn(embedded: boolean, signal: AbortSignal): Promise<string> {
  const bridge = (window as Window & { ReactNativeWebView?: Bridge }).ReactNativeWebView;
  if (!embedded || !bridge) {
    // HQ stays open for hours, longer than a sign-in lasts, so renew one that has run out.
    const renewed = getAuthToken() && isTokenExpired() ? refreshTokenShared().catch(() => null) : Promise.resolve(null);
    return renewed.then(() => getAuthToken() ?? '');
  }
  return new Promise(resolve => {
    let asked = 0;
    const done = (token: string) => { clearInterval(timer); resolve(token); };
    // A phone that is still waking up can miss the first question.
    const ask = () => { if (asked++ < 5) bridge.postMessage('hq:token'); else done(''); };
    const timer = setInterval(ask, 2000);
    const receive = (event: Event) => {
      const { origin, data } = event as MessageEvent;
      if ((origin && origin !== location.origin && origin !== 'null') || typeof data !== 'string' || data.length > 5000) return;
      try {
        const message = JSON.parse(data);
        if (message?.type === 'hq:auth' && typeof message.token === 'string') {
          // HQ is for people with an account, so the app opens its own sign-in.
          if (!message.token) bridge.postMessage('hq:signin');
          done(message.token);
        }
      } catch { return; }
    };
    document.addEventListener('message', receive, { signal });
    window.addEventListener('message', receive, { signal });
    ask();
  });
}

/** Something one of the team says, made just now, with its recording when there is one. */
export type Turn = { who: number; text: string; audio?: string | null };

/** Shares HQ with everyone else who has it open: where they stand, what they say, and their voices. */
export function useTogether({ game, on, embedded, account, onTalk, onParty, onCue, onSaid }: {
  game: RefObject<ReturnType<typeof enter> | null>; on: boolean; embedded: boolean; account: string;
  /** The team has fresh news for everyone in HQ. */
  onTalk: (turns: Turn[]) => void;
  /** Someone else started a celebration. */
  onParty: (who: string) => void;
  /** The conversation everyone in the room is about to hear. */
  onCue: (cue: Cue) => void;
  /** Somebody typed something just now, you included. `key` is the same on every screen. */
  onSaid: (text: string, key: string, own: boolean) => void;
}) {
    const [state, setState] = useState<'joining' | 'in' | 'moved'>('joining');
  const [guest, setGuest] = useState(true);
  const [me, setMe] = useState('');
  const [people, setPeople] = useState<Visitor[]>([]);
  const [lines, setLines] = useState<Said[]>([]);
  const [waves, setWaves] = useState(0);
  const told = useRef({ onTalk, onParty, onCue, onSaid, lines }); told.current = { onTalk, onParty, onCue, onSaid, lines };
  const line = useRef<Socket | null>(null);
  /** Every id you have had here: coming back after a dropped connection gives you a new one. */
  const mineIds = useRef(new Set<string>());
  /** Your words that are not out yet, oldest first. They go one at a time, and wait while the line is down. */
  const outbox = useRef<{ text: string; done: (trouble?: Refusal) => void }[]>([]);
  const flush = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!on) return;
    const life = new AbortController();
    let socket: Socket | undefined, timer: ReturnType<typeof setInterval> | undefined, mine = '', sent = '', token = '';
    let here: Visitor[] = [];
    const show = (next: Visitor[]) => { here = next; setPeople(next); game.current?.others.all(next); };
    const add = (heard: Heard[]) => setLines(old => hear(old, heard, mineIds.current));
    let seated = false, sending = false;
    const take = () => socket!.timeout(5000).emitWithAck('quick', { pose: game.current?.where() }).catch(() => undefined) as Promise<{ ok?: boolean; error?: string } | undefined>;
    flush.current = async () => {
      if (sending) return;
      sending = true;
      while (seated && socket?.connected && outbox.current.length) {
        const [{ text, done }] = outbox.current;
        const { error }: { error?: Refusal } = await socket.timeout(8000).emitWithAck('chat', { text }).catch(() => ({ error: 'away' }));
        if (life.signal.aborted) return;
        if (error === 'slow') { await wait(1200); continue; }
        if (error === 'away') {
          // Maybe it arrived and only the answer was lost. Walking in again brings the latest lines, which settles it.
          seated = false;
          if (socket.connected) void enter();
          break;
        }
        // The latest lines may have settled this one while its answer was on the way.
        if (outbox.current[0]?.done !== done) continue;
        outbox.current.shift();
        setLines(old => settle(old, text, !error)); done(error);
      }
      sending = false;
    };
    const enter = async () => {
      const at = socket!;
      while (!seated && at.connected && !life.signal.aborted) {
        const seat = await take();
        if (seat?.error === 'signin') { setGuest(true); return; }
        if (seat?.ok) return;
        await wait(AGAIN_MS);
      }
    };
    setState('joining');
    void Promise.all([import('socket.io-client'), signIn(embedded, life.signal)]).then(([{ io }, account]) => {
      if (life.signal.aborted) return;
      token = account; setGuest(!token);
      if (!token) return;
      socket = line.current = io(DEHUB_API_BASE + '/hq', {
        // Read again at every handshake, since sign-ins are renewed.
        auth: give => give({ token: embedded ? token : getAuthToken() || token }),
        transports: ['websocket', 'polling'],
      });
      socket.on('connect', async () => {
        const line = socket!, pose = game.current?.where();
        // Someone's activity leads to the floor they are on. Full or closed, or no floor asked for: the busiest one.
        const floor = new URLSearchParams(location.search).get('floor');
        const seat: { ok?: boolean; error?: string } = floor ? await line.timeout(5000).emitWithAck('join', { code: floor, pose }).catch(() => ({})) : {};
        if (seat.error === 'signin') setGuest(true);
        else if (!seat.ok) void enter();
      });
      socket.on('disconnect', () => { seated = false; setState(now => now === 'moved' ? now : 'joining'); show([]); });
      socket.on('lobby', ({ you, players }: { you: string; players: Visitor[] }) => {
        mine = you; sent = ''; mineIds.current.add(you); setMe(you); setState('in');
        show(players.filter(({ id }) => id !== you));
      });
      socket.on('joined', (visitor: Visitor) => { show([...here.filter(({ id }) => id !== visitor.id), visitor]); game.current?.joined(); });
      socket.on('left', ({ id }: { id: string }) => show(here.filter(visitor => visitor.id !== id)));
      socket.on('snap', (rows: Snapshot) => { for (const [id, ...pose] of rows) if (id !== mine) game.current?.others.move(id, pose); });
      socket.on('emote', ({ id, e: did }: { id: string; e: string }) => {
        const e: Said['did'] = did === 'wave' || did === 'dance' ? did : undefined;
        if (!e) return;
        if (id !== mine) { game.current?.did(id, e); if (e === 'dance') told.current.onParty(id); }
        // Your own wave comes back once everyone has it, so what you see is what they saw.
        if (id === mine && e === 'wave') { game.current?.wavedAt(); setWaves(n => n + 1); }
        const name = here.find(visitor => visitor.id === id)?.name ?? '';
        setLines(old => act(old, id, name, e));
      });
      socket.on('talk', ({ turns }: { turns: Turn[] }) => told.current.onTalk(turns));
      socket.on('cue', (cue: Cue) => told.current.onCue(cue));
      // Comes with your place on the floor, so from here your words can go out.
      socket.on('past', (heard: Heard[]) => {
        add(heard);
        const known = new Set(told.current.lines.map(({ no }) => no));
        for (const { id, from, text } of heard) {
          const at = known.has(id) || !mineIds.current.has(from) ? -1 : outbox.current.findIndex(entry => entry.text === text);
          if (at >= 0) outbox.current.splice(at, 1)[0].done();
        }
        seated = true; flush.current();
      });
      socket.on('chat', (said: Heard) => { add([said]); if (said.from !== mine) game.current?.others.say(said.from, said.text); told.current.onSaid(said.text, said.id + said.text, said.from === mine); });
      // The same account opened HQ somewhere else, and the newest one stays.
      socket.on('closed', () => { setState('moved'); show([]); socket?.disconnect(); gameVoice.roster(null); });
      if (embedded) gameVoice.lend(token);
      socket.on('voice', (roster: VoiceRoster) => gameVoice.roster(roster));
      socket.on('vol', (volumes: VoiceVolumes) => gameVoice.volumes(volumes));
      timer = setInterval(() => {
        const pose = game.current?.where().map(value => Math.round(value * 100) / 100), next = String(pose);
        if (!pose || !socket?.connected || next === sent) return;
        sent = next; socket.volatile.emit('s', pose);
      }, 100);
    }).catch(() => undefined);
    const floor = game;
    return () => {
      life.abort(); clearInterval(timer);
      socket?.disconnect(); line.current = null;
      floor.current?.others.all([]); gameVoice.roster(null);
    };
  }, [on, embedded, account, game]);

  /** Puts your words in the chat at once and sends them. Settles when they are out, or with why they can't be. */
  const say = useCallback((text: string) => new Promise<Refusal | undefined>(done => {
    setLines(old => write(old, '', text));
    outbox.current.push({ text, done });
    flush.current();
  }), []);
  const emote = useCallback((e: 'wave' | 'dance') => { line.current?.emit('emote', { e }); }, []);
  const cue = useCallback((next: Cue) => { line.current?.emit('cue', next); }, []);
  /** Whether a line in chat is your own, from before a reconnect too. */
  const own = useCallback(({ from }: Said) => !from || mineIds.current.has(from), []);
  const answered = useCallback((name: string, text: string) => setLines(old => note(old, name, text)), []);
  return { state, guest, me, own, answered, people, lines, waves, say, emote, cue };
}
