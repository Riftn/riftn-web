import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { gameVoice } from '@/lib/game-voice/game-voice';
import { desks } from './floor';
import { lines, talks, type Moment } from './lines';
import type { Reply } from './reply';
import type { enter } from './scene';
import type { useSound } from './sound';

const folder = '/sounds/hq/voices/';
const left = new Map<string, number[]>();

/** The next pick out of a shuffled bag, so nothing repeats until everything has had a turn. */
export function draw(bag: string, size: number, random = Math.random) {
  let rest = left.get(bag);
  if (!rest?.length) {
    rest = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    left.set(bag, rest);
  }
  return rest.pop()!;
}

type Team = {
  game: RefObject<ReturnType<typeof enter> | null>;
  sound: ReturnType<typeof useSound>;
  /** Whose desk you are at, or -1. */
  near: number;
  /** Whose desk is open, or -1. */
  desk: number;
  busy: boolean[];
};

/** The five of them talking: hellos, small talk while you walk around, and cheering a launch. */
export function useTeam({ game, sound, near, desk, busy }: Team) {
  const { say } = sound;
  const latest = useRef({ near, desk, busy }); latest.current = { near, desk, busy };
  const met = useRef<number[]>([]), spoke = useRef(0), turn = useRef(0);

  const speak = useCallback(async (who: number, from: string | ArrayBuffer | null, text: string) => {
    spoke.current = Date.now();
    const show = (seconds: number) => {
      // On a phone the open desk covers whoever is talking.
      if (latest.current.desk >= 0 && innerWidth < 700) return;
      game.current?.words(who, text, Math.max(1.8, seconds + 0.5));
    };
    let heard = false;
    const over = from && await say(who, typeof from === 'string' ? folder + from + '.mp3' : from, seconds => { heard = true; show(seconds); });
    // With the sound off they still talk, in bubbles.
    if (!heard) show(1.2 + text.length * 0.05);
    spoke.current = Date.now();
    return heard ? !!over : true;
  }, [game, say]);

  const tell = useCallback((who: number, moment: Moment, pick = draw(who + moment, lines[who][moment].length)) => {
    turn.current++;
    const choices = lines[who][moment];
    return speak(who, desks[who].name.toLowerCase() + '/' + moment + '-' + pick, choices[pick]);
  }, [speak]);

  /** Answers a visitor: saved lines while they wait, then the real answer. */
  const answer = useCallback(async (who: number, coming: Promise<Reply>) => {
    let here = false;
    void coming.then(() => { here = true; });
    let mine = 0;
    for (let i = 0; i < 4 && !here; i++) {
      const line = tell(who, 'wait'); mine = turn.current;
      await line;
      if (mine !== turn.current) return;
      await Promise.race([coming, new Promise(done => setTimeout(done, 2600))]);
    }
    const { text, audio, spent } = await coming;
    // Something else was asked or said meanwhile.
    if (mine && mine !== turn.current) return;
    if (!text || spent) {
      const line = tell(who, 'lost', spent ? 1 : 0); mine = turn.current;
      if (!(await line) || !text || mine !== turn.current) return;
    }
    turn.current++;
    await speak(who, audio ?? null, text);
  }, [speak, tell]);

  const chat = useCallback(async () => {
    const mine = ++turn.current, pick = draw('talk', talks.length);
    for (const [i, [who, text]] of talks[pick].entries()) {
      if (mine !== turn.current || !(await speak(who, 'talk-' + pick + '-' + i, text))) return;
    }
  }, [speak]);

  useEffect(() => {
    if (near < 0 || desk >= 0 || Date.now() - (met.current[near] ?? 0) < 90000) return;
    // Only someone you stop beside says hello, not everyone you walk past.
    const timer = setTimeout(() => { met.current[near] = Date.now(); void tell(near, 'hello'); }, 700);
    return () => clearTimeout(timer);
  }, [near, desk, tell]);

  useEffect(() => {
    if (desk < 0) return;
    met.current[desk] = Date.now();
    void tell(desk, 'tap');
  }, [desk, tell]);

  useEffect(() => {
    let wait = 20000;
    const timer = setInterval(() => {
      const { near, desk, busy } = latest.current;
      // Real people talking to each other come first.
      if (document.hidden || desk >= 0 || Date.now() - spoke.current < wait || gameVoice.getState().live) return;
      wait = 22000 + Math.random() * 20000;
      if (Math.random() < 0.4) { void chat(); return; }
      const who = near >= 0 ? near : Math.floor(Math.random() * desks.length);
      void tell(who, busy[who] && Math.random() < 0.6 ? 'work' : 'idle');
    }, 1000);
    return () => clearInterval(timer);
  }, [chat, tell]);

  /** Shouts over the music: what went live, then the dance. */
  const cheer = useCallback(async (channels: string[]) => {
    const mine = ++turn.current, order = desks.map((_, i) => i).sort(() => Math.random() - 0.5);
    // Mira speaks for the site, so phone updates are for the others to call.
    const caller = channels.length ? order.find(who => who !== 1 || channels.includes('site'))! : -1;
    const others = order.filter(who => who !== caller);
    const later = (ms: number) => new Promise(done => setTimeout(done, ms));
    await later(caller < 0 ? 900 : 1600);
    if (mine !== turn.current) return;
    if (!(await tell(caller < 0 ? others[0] : caller, caller < 0 ? 'party' : 'live'))) return;
    const now = turn.current;
    await later(2400);
    if (now === turn.current) void tell(others[1], 'party');
  }, [tell]);

  return useMemo(() => ({ tell, cheer, answer, speak }), [tell, cheer, answer, speak]);
}
