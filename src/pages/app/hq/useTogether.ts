import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Socket } from 'socket.io-client';
import { DEHUB_API_BASE, getAuthToken, isTokenExpired, refreshTokenShared } from '@/lib/api/dehub/core';
import { gameVoice, type VoiceRoster, type VoiceVolumes } from '@/lib/game-voice/game-voice';
import type { enter } from './scene';
import type { Spot, Visitor } from './visitors';

/** A line in chat. A wave or a celebration is a line with no words. */
export type Said = { id: number; from: string; name: string; text: string; did?: 'wave' | 'dance' };
export type Refusal = 'signin' | 'slow' | 'refused' | 'banned' | 'away' | 'empty';
type Bridge = { postMessage: (message: string) => void };
type Snapshot = [id: string, ...pose: Spot][];

/** What the team talks about next: which of the saved conversations, and the work it is about. */
export type Cue = { kind: 'news' | 'talk'; pick: number; about?: string };

const KEEP = 60;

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
export function useTogether({ game, on, embedded, account, onTalk, onParty, onCue }: {
  game: RefObject<ReturnType<typeof enter> | null>; on: boolean; embedded: boolean; account: string;
  /** The team has fresh news for everyone in HQ. */
  onTalk: (turns: Turn[]) => void;
  /** Someone else started a celebration. */
  onParty: (who: string) => void;
  /** The conversation everyone in the room is about to hear. */
  onCue: (cue: Cue) => void;
}) {
  const told = useRef({ onTalk, onParty, onCue }); told.current = { onTalk, onParty, onCue };
  const [state, setState] = useState<'joining' | 'in' | 'moved'>('joining');
  const [guest, setGuest] = useState(true);
  const [me, setMe] = useState('');
  const [people, setPeople] = useState<Visitor[]>([]);
  const [lines, setLines] = useState<Said[]>([]);
  const [waves, setWaves] = useState(0);
  const line = useRef<Socket | null>(null);

  useEffect(() => {
    if (!on) return;
    const life = new AbortController();
    let socket: Socket | undefined, timer: ReturnType<typeof setInterval> | undefined, mine = '', sent = '', token = '';
    let here: Visitor[] = [];
    const show = (next: Visitor[]) => { here = next; setPeople(next); game.current?.others.all(next); };
    const hear = (said: Said[]) => setLines(old => [...old.filter(({ id }) => !said.some(line => line.id === id)), ...said].slice(-KEEP));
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
        if (seat.ok || !line.connected) return;
        const any: { error?: string } | undefined = seat.error === 'signin' ? seat : await line.timeout(5000).emitWithAck('quick', { pose }).catch(() => undefined);
        if (any?.error === 'signin') setGuest(true);
      });
      socket.on('disconnect', () => { setState(now => now === 'moved' ? now : 'joining'); show([]); });
      socket.on('lobby', ({ you, players }: { you: string; players: Visitor[] }) => {
        mine = you; sent = ''; setMe(you); setState('in');
        show(players.filter(({ id }) => id !== you));
      });
      socket.on('joined', (visitor: Visitor) => show([...here.filter(({ id }) => id !== visitor.id), visitor]));
      socket.on('left', ({ id }: { id: string }) => show(here.filter(visitor => visitor.id !== id)));
      socket.on('snap', (rows: Snapshot) => { for (const [id, ...pose] of rows) if (id !== mine) game.current?.others.move(id, pose); });
      socket.on('emote', ({ id, e: did }: { id: string; e: string }) => {
        const e: Said['did'] = did === 'wave' || did === 'dance' ? did : undefined;
        if (!e) return;
        if (id !== mine) { game.current?.did(id, e); if (e === 'dance') told.current.onParty(id); }
        // Your own wave comes back once everyone has it, so what you see is what they saw.
        if (id === mine && e === 'wave') { game.current?.wavedAt(); setWaves(n => n + 1); }
        const name = here.find(visitor => visitor.id === id)?.name ?? '';
        setLines(old => {
          // Doing it again moves the line, it does not fill the chat. Just after the last id, so the next words still follow it.
          const rest = old.filter((line, i) => line.did !== e || line.from !== id || i < old.length - 1);
          return [...rest, { id: (old[old.length - 1]?.id ?? 0) + 0.001, from: id, name, text: '', did: e }].slice(-KEEP);
        });
      });
      socket.on('talk', ({ turns }: { turns: Turn[] }) => told.current.onTalk(turns));
      socket.on('cue', (cue: Cue) => told.current.onCue(cue));
      socket.on('past', hear);
      socket.on('chat', (said: Said) => { hear([said]); if (said.from !== mine) game.current?.others.say(said.from, said.text); });
      // The same account opened HQ somewhere else, and the newest one stays.
      socket.on('closed', () => { setState('moved'); show([]); socket?.disconnect(); });
      if (!embedded) {
        socket.on('voice', (roster: VoiceRoster) => gameVoice.roster(roster));
        socket.on('vol', (volumes: VoiceVolumes) => gameVoice.volumes(volumes));
      }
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

  const say = useCallback(async (text: string): Promise<Refusal | undefined> => {
    if (!line.current?.connected) return 'away';
    const reply: { error?: Refusal } = await line.current.timeout(8000).emitWithAck('chat', { text }).catch(() => ({ error: 'away' }));
    return reply.error;
  }, []);
  const emote = useCallback((e: 'wave' | 'dance') => { line.current?.emit('emote', { e }); }, []);
  const cue = useCallback((next: Cue) => { line.current?.emit('cue', next); }, []);
  return { state, guest, me, people, lines, waves, say, emote, cue };
}
