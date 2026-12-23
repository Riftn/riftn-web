import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { gameVoice } from '@/lib/game-voice/game-voice';
import { desks } from './floor';
import { lines, news, talks, type About, type Moment } from './lines';
import { isOpen, newest, type Work } from './live';
import { bytes, type Reply } from './reply';
import type { enter } from './scene';
import type { useSound } from './sound';
import type { Turn } from './useTogether';

const folder = '/sounds/hq/voices/';
const CHOICE = 'riftn.hqChatter';
/** Fresh news is only news for a while. */
const FRESH_MS = 90000;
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

/** Real work the team can point at, by what it is about. */
export type Facts = Record<About, Pick<Work, 'title' | 'stage'>[]>;

export function facts(work: Work[], [asked, queued, shipped]: string[][]): Facts {
  const named = work.filter(({ title }) => title).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const requests = (titles: string[] = []) => titles.map(title => ({ title, stage: 'review' as const }));
  const latest = newest(named);
  return {
    web: named.filter(({ app }) => app === 'web'), mobile: named.filter(({ app }) => app === 'mobile'),
    tv: named.filter(({ app }) => app === 'tv' || app === 'xbox'), newest: latest ? [latest] : [],
    asked: requests(asked), queued: requests(queued), shipped: requests(shipped),
  };
}

/** The next piece of news that is true right now, about whatever has gone longest without a mention. */
export function nextNews(known: Facts, told: Map<string, number>, random = Math.random) {
  for (let tries = 0; tries < news.length; tries++) {
    const pick = draw('news', news.length, random), { about, far } = news[pick];
    const [fact] = known[about].slice(0, 8)
      .filter(item => !far || (far === 'open' ? isOpen(item as Work) : far === 'done' ? !isOpen(item as Work) : item.stage === far))
      .sort((a, b) => (told.get(a.title!) ?? 0) - (told.get(b.title!) ?? 0));
    if (fact) { told.set(fact.title!, told.size + 1); return { pick, title: fact.title! }; }
  }
}

type Team = {
  game: RefObject<ReturnType<typeof enter> | null>;
  sound: ReturnType<typeof useSound>;
  /** Whose desk you are at, or -1. */
  near: number;
  /** Whose desk is open, or -1. */
  desk: number;
  busy: boolean[];
  known: Facts;
};

/** The five of them talking: hellos, small talk while you walk around, and cheering a launch. */
export function useTeam({ game, sound, near, desk, busy, known }: Team) {
  const { say } = sound;
  const latest = useRef({ near, desk, busy, known }); latest.current = { near, desk, busy, known };
  const [chatty, setChatty] = useState(() => { try { return localStorage.getItem(CHOICE) !== 'off'; } catch { return true; } });
  const fresh = useRef<{ turns: Turn[]; at: number } | null>(null), told = useRef(new Map<string, number>()), talking = useRef(0);
  const met = useRef<number[]>([]), spoke = useRef(0), turn = useRef(0);

  const speak = useCallback(async (who: number, from: string | ArrayBuffer | null, text: string, about?: string) => {
    spoke.current = Date.now();
    const show = (seconds: number) => {
      // On a phone the open desk covers whoever is talking.
      if (latest.current.desk >= 0 && innerWidth < 700) return;
      game.current?.words(who, text, Math.max(1.8, seconds + 0.5), about);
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

  /** Two of them talk, until someone interrupts. */
  const converse = useCallback(async (said: { who: number; text: string; from: string | ArrayBuffer | null; about?: string }[]) => {
    const mine = talking.current = ++turn.current;
    for (const { who, text, from, about } of said) {
      const began = Date.now();
      if (mine !== turn.current || !(await speak(who, from, text, about))) return;
      // Said in a bubble only: leave time to read it.
      await new Promise(done => setTimeout(done, Date.now() - began < 700 ? 1500 + text.length * 45 : 250));
    }
  }, [speak]);
  const chat = useCallback(() => {
    const pick = draw('talk', talks.length);
    return converse(talks[pick].map(([who, text], i) => ({ who, text, from: 'talk-' + pick + '-' + i })));
  }, [converse]);
  /** They catch each other up on something real from the board. */
  const catchUp = useCallback(() => {
    const found = nextNews(latest.current.known, told.current);
    if (!found) return chat();
    return converse(news[found.pick].said.map(([who, text], i) => ({ who, text, from: 'news-' + found.pick + '-' + i, about: i ? undefined : found.title })));
  }, [chat, converse]);
  /** News made just now, said as soon as they have a moment. */
  const hear = useCallback((turns: Turn[]) => {
    if (Array.isArray(turns) && turns.every(({ who, text }) => desks[who] && typeof text === 'string')) fresh.current = { turns, at: Date.now() };
  }, []);
  const toggle = useCallback(() => {
    const next = !chatty;
    setChatty(next);
    try { localStorage.setItem(CHOICE, next ? 'on' : 'off'); } catch { /* This visit only. */ }
    // Off means now, but an answer someone asked for is not chatter.
    if (!next && talking.current === turn.current) { turn.current++; sound.hush(); }
  }, [chatty, sound]);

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
    if (!chatty) return;
    let wait = 6000;
    spoke.current = Math.max(spoke.current, Date.now());
    const timer = setInterval(() => {
      const { near, desk, busy } = latest.current;
      // Real people talking to each other come first.
      if (document.hidden || desk >= 0 || Date.now() - spoke.current < wait || gameVoice.getState().live) return;
      wait = 3500 + Math.random() * 5000;
      const news = fresh.current; fresh.current = null;
      if (news && Date.now() - news.at < FRESH_MS) {
        void converse(news.turns.map(({ who, text, audio }) => ({ who, text, from: audio ? bytes(audio) : null })));
        return;
      }
      const mood = Math.random();
      if (mood < 0.6) { void catchUp(); return; }
      if (mood < 0.8) { void chat(); return; }
      const who = near >= 0 ? near : Math.floor(Math.random() * desks.length);
      void tell(who, busy[who] && Math.random() < 0.6 ? 'work' : 'idle');
    }, 1000);
    return () => clearInterval(timer);
  }, [catchUp, chat, chatty, converse, tell]);

  /** Everyone shouts over the music in turn: what went live first, then the dance. */
  const cheer = useCallback(async (channels: string[]) => {
    let mine = ++turn.current;
    const order = desks.map((_, i) => i).sort(() => Math.random() - 0.5);
    // Mira speaks for the site, so phone updates are for the others to call.
    if (channels.length && order[0] === 1 && !channels.includes('site')) order.push(order.shift()!);
    for (const [i, who] of order.entries()) {
      await new Promise(done => setTimeout(done, i ? 350 : channels.length ? 1100 : 700));
      if (mine !== turn.current) return;
      const line = tell(who, channels.length && !i ? 'live' : 'party'); mine = turn.current;
      if (!(await line)) return;
    }
  }, [tell]);

  return useMemo(() => ({ tell, cheer, answer, speak, hear, chatty, toggle }), [tell, cheer, answer, speak, hear, chatty, toggle]);
}
