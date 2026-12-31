import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { gameVoice } from '@/lib/game-voice/game-voice';
import { away } from './away';
import { heardIt, heardOf, pickFrom, pickNew, wasHeard } from './bag';
import { desks, LEGAL } from './floor';
import { useChats, voiced } from './chats';
import { lines, news, talks, type About, type Moment } from './lines';
import { allNews, fetchMore, linesOf, waysOf } from './more';
import { gestures, moodOf, type Mood } from './reactions';
import { isOpen, newest, type Work } from './live';
import { levelOf } from './gauge';
import { bytes, type Reply } from './reply';
import type { enter } from './scene';
import type { useSound } from './sound';
import { luck } from './luck';
import type { Cue, Turn } from './useTogether';
import { counts, voice, wishes } from './new-year';

const folder = '/sounds/hq/voices/';
const CHOICE = 'riftn.hqChatter';
/** Fresh news is only news for a while. */
const FRESH_MS = 90000;
/** After someone else's page has led a conversation, this one leaves the talking to it. */
const LED_MS = 120000;
/** Whoever you are talking with stays with you this long after the last word. */
const WITH_MS = 60000;
/** Small talk is the odd moment, not the background: this long after anyone last spoke, and up to as long again. */
const QUIET_MS = 25000;
/** A hello is for someone who stops and stays, and only once in a good while. */
const HELLO = { after: 2500, apart: 90000, again: 10 * 60000 };
/** Whispers are there to be found: lean in and stay. One line, then that one keeps quiet for minutes. */
const WHISPER = { after: 5000, odds: 0.5, again: 6 * 60000 };
/** Small talk that is one of the long chats: older pages don't know this number and stay quiet. */
const LONG = 999;

/** Real work the team can point at, by what it is about. */
export type Facts = Record<About, Pick<Work, 'id' | 'title' | 'stage'>[]>;

/** Kai wants the television on. `on` is the line Atlas presses the button with. */
type TvScene = { id: string; said: [number, string][]; on: number };
const KAI = 2, ATLAS = 4;

type Asked = { id: string; title: string };
export function facts(work: Work[], [asked, queued, shipped]: Asked[][]): Facts {
  const named = work.filter(({ title }) => title).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const requests = (rows: Asked[] = []) => rows.map(({ id, title }) => ({ id, title, stage: 'review' as const }));
  const latest = newest(named);
  return {
    web: named.filter(({ app }) => app === 'web'), mobile: named.filter(({ app }) => app === 'mobile'),
    tv: named.filter(({ app }) => app === 'tv' || app === 'xbox'), newest: latest ? [latest] : [],
    asked: requests(asked), queued: requests(queued), shipped: requests(shipped),
  };
}

/** The next piece of news that is true right now, about whatever has gone longest without a mention. */
export function nextNews(known: Facts, told: Map<string, number>, random = Math.random, all = allNews(), free = (_who: number) => true) {
  const facts = (at: number) => known[all[at].about].slice(0, 8)
    .filter(item => { const { far } = all[at]; return !far || (far === 'open' ? isOpen(item as Work) : far === 'done' ? !isOpen(item as Work) : item.stage === far); });
  const ready = all.flatMap(({ said }, at) => (said.every(([who]) => free(who)) && facts(at).length ? [at] : []));
  if (!ready.length) return;
  const pick = pickFrom('news', ready, random), [fact] = facts(pick).sort((a, b) => (told.get(a.title!) ?? 0) - (told.get(b.title!) ?? 0));
  heardIt('news', pick);
  told.set(fact.title!, told.size + 1);
  return { pick, id: fact.id, title: fact.title! };
}

type Team = {
  game: RefObject<ReturnType<typeof enter> | null>;
  sound: ReturnType<typeof useSound>;
  /** Whose desk you are at, or -1. */
  near: number;
  /** Whose desk is open, or -1. */
  desk: number;
  /** Whose face you are in, or -1. */
  close: number;
  busy: boolean[];
  known: Facts;
  /** Something is down, and nobody has time for small talk. */
  alarm: boolean;
  /** How full the server is, in percent, once it is known. */
  space?: number;
  /** Other people are in the room. */
  crowd: boolean;
  /** How many. */
  people: number;
  embedded: boolean;
  /** Who is at lunch, and who is having a smoke. */
  plan: { lunch: boolean; smoke: boolean }[];
  tv: { on: boolean; start: () => void } | null;
  /** You are in HQ on another screen too, and that is the one that talks. */
  elsewhere: boolean;
  /** Tells everyone in the room what the team is about to say. */
  lead: (cue: Cue) => void;
};

/** How many of someone's lines come with the page as recordings. */
const onPage = (who: number, moment: Moment) => lines[who][moment].length;

/** The team talking: hellos, small talk while you walk around, and cheering a launch. */
export function useTeam({ game, sound, near, desk, close, busy, known, alarm, space, crowd, people, embedded, elsewhere, plan, tv, lead }: Team) {
  const { say } = sound;
  const latest = useRef({ near, desk, close, busy, known, alarm, space, crowd, people, plan, tv, lead, loud: sound.on }); latest.current = { near, desk, close, busy, known, alarm, space, crowd, people, plan, tv, lead, loud: sound.on };
  const [chatty, setChatty] = useState(() => { try { return localStorage.getItem(CHOICE) !== 'off'; } catch { return true; } });
  const calls = useRef(chatty); calls.current = chatty && !elsewhere;
  const fresh = useRef<{ turns: Turn[]; at: number } | null>(null), told = useRef(new Map<string, number>()), talking = useRef(0), led = useRef(0);
  const met = useRef<number[]>([]), greeted = useRef(0), spoke = useRef(0), leaned = useRef<number[]>([]);
  /** The latest line of each of them, and who is in the middle of one. They can all talk at once, but nobody over themselves. */
  const latestLine = useRef(desks.map(() => 0)), mouths = useRef(new Set<number>()), partying = useRef(0), reaction = useRef(0);
  const company = useRef({ who: -1, until: 0 }), reacted = useRef(0);
  const engaged = useCallback((who: number) => company.current.who === who && Date.now() < company.current.until, []);
  /** Someone is talking with you, so nobody starts anything new. What was already going on goes on around you. */
  const withYou = useCallback(() => latest.current.desk >= 0 || Date.now() < company.current.until, []);
  const chats = useChats(chatty);

  /** One line, over whoever is talking, so ask first if that matters. True once it was heard to the end, or read in a bubble with the sound off. With the sound on there is never a bubble without a voice. */
  const speak = useCallback(async (who: number, from: string | ArrayBuffer | null, text: string, about?: string, quiet?: boolean) => {
    const mine = ++latestLine.current[who];
    mouths.current.add(who); spoke.current = Date.now();
    const show = (seconds: number) => {
      // On a phone the open desk covers whoever is talking.
      if (latest.current.desk >= 0 && innerWidth < 700) return;
      game.current?.words(who, text, Math.max(1.8, seconds + 0.5), about, quiet);
    };
    let heard = false;
    let over = !!from && await say(who, typeof from === 'string' && !from.startsWith('http') ? folder + from + '.mp3' : from, seconds => { heard = true; show(seconds); });
    if (!heard && !latest.current.loud) {
      const seconds = 1.5 + text.length * 0.05;
      show(seconds);
      await new Promise(done => setTimeout(done, seconds * 1000));
      over = true;
    }
    if (latestLine.current[who] !== mine) return false;
    // Cut short, by the sound going off or someone starting to dictate.
    if (heard && !over) game.current?.words(who, '', 0);
    mouths.current.delete(who); spoke.current = Date.now();
    return over;
  }, [game, say]);

  /** Lines fetched ahead, so nobody waits for one at the moment it is wanted. */
  const ahead = useRef(new Map<string, { pick: number; from: string | null } | Promise<void>>());
  const prepare = useCallback((who: number, moment: Moment) => {
    const bag = who + moment, there = ahead.current.get(bag);
    if (there) return there instanceof Promise ? there : Promise.resolve();
    const all = linesOf(who, moment), own = onPage(who, moment), name = (at: number) => ['r', who, moment, at].join('-');
    const pick = pickNew(bag, all.length);
    const work = (async () => {
      const found = pick < own ? null : latest.current.loud ? await voiced(name(pick), embedded, heardOf(bag, all.length).map(name)) : { id: name(pick), said: [] };
      const at = found ? Number(found.id.split('-')[3]) : pick;
      // The ones that come with the page are better than one you know.
      if (all[at] && (found ? at === pick || !wasHeard(bag, at) : pick < own)) ahead.current.set(bag, { pick: at, from: found?.said[0] ?? null }); else ahead.current.delete(bag);
    })();
    ahead.current.set(bag, work);
    return work;
  }, [embedded]);
  const tell = useCallback((who: number, moment: Moment, fixed?: number) => {
    const bag = who + moment, own = onPage(who, moment), ready = ahead.current.get(bag);
    // One that was fetched with the sound off has no voice yet.
    const next = fixed === undefined && ready && !(ready instanceof Promise) && (ready.from || ready.pick < own || !latest.current.loud) ? ready : undefined;
    const pick = fixed ?? next?.pick ?? pickNew(bag, own || linesOf(who, moment).length);
    if (fixed === undefined) { heardIt(bag, pick); if (!(ready instanceof Promise)) ahead.current.delete(bag); }
    return speak(who, next?.from ?? (pick < own ? desks[who].name.toLowerCase() + '/' + moment + '-' + pick : null), linesOf(who, moment)[pick], undefined, moment === 'close');
  }, [speak]);

  /** Down, and somebody wants something: they snap first, and then say what is going on. */
  const snap = useCallback(async (who: number) => {
    if (await tell(who, 'snap') && latest.current.alarm) await tell(who, 'sorting');
  }, [tell]);

  /** Which of the many ways one of them takes something, or -1 when there is none to be heard right now. */
  const way = useCallback(async (who: number, mood: Mood, random = Math.random) => {
    const size = waysOf(who, mood).length, bag = 'r' + who + mood, name = (at: number) => ['r', who, mood, at].join('-');
    // With company everyone has to hear the same one, so what you have heard before can't count.
    const pick = random === Math.random || !latest.current.people ? pickNew(bag, size) : Math.floor(random() * size);
    const found = latest.current.loud ? await voiced(name(pick), embedded, heardOf(bag, size).map(name)) : { id: name(pick) };
    if (!found) return -1;
    const at = Number(found.id.split('-')[3]);
    heardIt(bag, at);
    return at;
  }, [embedded]);
  /** They take it that way, with a gesture to go with it. */
  const feel = useCallback(async (who: number, mood: Mood, pick: number, random = Math.random) => {
    const moves = gestures[mood];
    game.current?.gesture(who, moves[Math.floor(random() * moves.length)]);
    if (pick < 0) return false;
    const found = latest.current.loud ? await voiced(['r', who, mood, pick].join('-'), embedded) : null;
    return speak(who, found?.said[0] ?? null, waysOf(who, mood)[pick]);
  }, [embedded, game, speak]);

  /** Sorry, on a break: who to talk to instead, or Kai with something between his lips. */
  const off = useCallback(async (who: number, why: 'lunch' | 'smoke') => {
    met.current[who] = spoke.current = Date.now();
    const pick = await way(who, why);
    if (pick >= 0) await feel(who, why, pick);
  }, [feel, way]);

  /** Somebody typed something in the room: one of them takes it, and now and then a second one joins in. The same `key` gives every screen the same. */
  const react = useCallback(async (text: string, key: string, own: boolean) => {
    const { alarm, desk, people } = latest.current, felt = moodOf(text), mood = felt ?? 'other';
    if (alarm || desk >= 0 || away() || Date.now() - reacted.current < 2500) return;
    const named = desks.findIndex(({ name }) => new RegExp('\\b' + name + '\\b', 'i').test(text)), next = luck(key);
    // With more people around, words that are not about anything may well be for each other.
    if (!felt && named < 0 && people > 0 && next() < 0.55) return;
    reacted.current = Date.now();
    const mine = ++reaction.current, who = named >= 0 ? named : Math.floor(next() * LEGAL), other = (who + 1 + Math.floor(next() * 4)) % LEGAL, joins = next() < 0.45;
    met.current[who] = Date.now();
    if (own && named >= 0) company.current = { who, until: Date.now() + WITH_MS };
    if (latest.current.plan[who].lunch) { if (named >= 0) await off(who, 'lunch'); return; }
    const pick = await way(who, mood, next);
    if (mine !== reaction.current) return;
    // Two who are chatting finish the line they are on and listen.
    talking.current++;
    if (await feel(who, mood, pick, next) && joins && mine === reaction.current && !mouths.current.size) await feel(other, mood, await way(other, mood, next), next);
  }, [feel, off, way]);

  /** Answers a visitor: saved lines while they wait, then the real answer. */
  const answer = useCallback(async (who: number, coming: Promise<Reply>) => {
    company.current = { who, until: Date.now() + WITH_MS * 2 };
    game.current?.gesture(who, 'think');
    let here = false;
    void coming.then(() => { here = true; });
    let mine = 0;
    for (let i = 0; i < 4 && !here; i++) {
      const line = tell(who, 'wait'); mine = latestLine.current[who];
      await line;
      if (mine !== latestLine.current[who]) return;
      await Promise.race([coming, new Promise(done => setTimeout(done, 2600))]);
    }
    const { text, audio, spent, mood, pick } = await coming;
    company.current = { who, until: Date.now() + WITH_MS };
    // Something else was asked or said meanwhile.
    if (mine && mine !== latestLine.current[who]) return;
    if (mood) { await feel(who, mood, pick ?? await way(who, mood)); return; }
    if (!text || spent) {
      const line = tell(who, 'lost', spent ? 1 : 0); mine = latestLine.current[who];
      await line;
      if (!text || mine !== latestLine.current[who]) return;
    }
    game.current?.gesture(who, (['nod', 'point', 'tilt', 'shrug'] as const)[Math.floor(Math.random() * 4)], 4);
    await speak(who, audio ?? null, text);
  }, [feel, game, speak, tell, way]);

  /** Two of them talk, one conversation in the room at a time, until someone wants one of them for something else. */
  const converse = useCallback(async (said: { who: number; text: string; from: string | ArrayBuffer | null; about?: string }[], begin?: (turn: number) => void) => {
    // Nobody talks work with their mouth full.
    if (withYou() || mouths.current.size || said.some(({ who }) => latest.current.plan[who].lunch) || said.some(({ from }) => !from && latest.current.loud)) return false;
    const mine = ++talking.current;
    for (const [turn, { who, text, from, about }] of said.entries()) {
      if (mine !== talking.current || engaged(who)) return false;
      begin?.(turn);
      if (!(await speak(who, from, text, about))) return false;
      await new Promise(done => setTimeout(done, 250));
    }
    return mine === talking.current;
  }, [engaged, speak, withYou]);
  const small = useCallback((pick: number) => {
    heardIt('talk', pick);
    return converse(talks[pick].map(([who, text], i) => ({ who, text, from: 'talk-' + pick + '-' + i })));
  }, [converse]);
  const report = useCallback(async (pick: number, title?: string) => {
    let { said } = allNews()[pick], from = said.map((_, i): string | null => 'news-' + pick + '-' + i);
    if (pick >= news.length) {
      const found = latest.current.loud ? await voiced('news-' + String(pick).padStart(3, '0'), embedded) : null;
      if (found) from = found.said;
      // Not to be heard today: the same kind of news in words that are.
      else if (latest.current.loud) {
        const { about, far } = allNews()[pick], alike = news.flatMap((item, i) => (item.about === about && item.far === far ? [i] : []));
        const other = alike[pick % alike.length];
        ({ said } = news[other]); from = said.map((_, i) => 'news-' + other + '-' + i);
      }
    }
    return converse(said.map(([who, text], i) => ({ who, text, from: from[i] ?? null, about: i ? undefined : title })));
  }, [converse, embedded]);
  /** One of the long ones, or whichever can be heard instead of it. `lead` hears which one just before it starts. */
  const long = useCallback(async (id: string, lead?: (id: string) => void) => {
    const before = talking.current, heard = latest.current.loud ? await voiced(id, embedded, lead ? chats.past() : []) : { id, said: [] };
    // Nothing new can be read out right now, and an old one is no treat.
    if (heard && heard.id !== id && chats.known(heard.id)) return false;
    const found = heard && await chats.find(heard.id);
    if (!found || before !== talking.current || (heard.said.length && heard.said.length !== found.said.length)) return false;
    lead?.(found.id); chats.begun(found.id);
    if (await converse(found.said.map(([who, text], i) => ({ who, text, from: heard.said[i] ?? null })))) chats.told(found.id);
    return true;
  }, [chats, converse, embedded]);
  /** They catch each other up on something real from the board, if there is anything for those who are in. */
  const catchUp = useCallback(() => {
    const found = nextNews(latest.current.known, told.current, Math.random, allNews(), who => !latest.current.plan[who].lunch);
    if (!found) return;
    latest.current.lead({ kind: 'news', pick: found.pick, about: found.id });
    return report(found.pick, found.title);
  }, [report]);
  const chat = useCallback(async () => {
    const free = (who: number) => !latest.current.plan[who].lunch, lead = (id: string) => latest.current.lead({ kind: 'talk', pick: LONG, about: id });
    const id = Math.random() < 0.9 ? chats.next(pair => pair.split('-').every(who => free(Number(who))), latest.current.loud) : undefined, before = talking.current;
    if (id && await long(id, lead)) return;
    // Somebody else began while it was being fetched.
    if (before !== talking.current) return;
    // Real news before the small talk: there is far more of it.
    const update = id && Math.random() < 0.7 ? catchUp() : undefined;
    if (update) return void await update;
    // Nobody on a break is spoken for.
    const ready = talks.flatMap((turns, at) => (turns.every(([who]) => free(who)) ? [at] : []));
    if (!ready.length) return;
    const pick = pickFrom('talk', ready);
    latest.current.lead({ kind: 'talk', pick });
    await small(pick);
  }, [catchUp, chats, long, small]);
  /** What the whole room is hearing, so it is heard here too. */
  const follow = useCallback(({ kind, pick, about }: Cue) => {
    const lengthy = kind === 'talk' && pick === LONG && !!about;
    if (!lengthy && !(kind === 'news' ? allNews() : talks)[pick]) return;
    led.current = Date.now();
    // Nobody here is interrupted.
    if (!calls.current || away() || latest.current.alarm || withYou() || mouths.current.size || gameVoice.getState().live) return;
    if (lengthy) { void long(about); return; }
    if (kind === 'talk') { void small(pick); return; }
    const fact = Object.values(latest.current.known).flat().find(({ id }) => id === about);
    // This page may not have the news yet, and then it can't say what it is about.
    if (fact?.title) { told.current.set(fact.title, told.current.size + 1); void report(pick, fact.title); }
  }, [long, report, small, withYou]);
  /** News made just now, said as soon as they have a moment. */
  const hear = useCallback((turns: Turn[]) => {
    if (Array.isArray(turns) && turns.every(({ who, text }) => desks[who] && typeof text === 'string')) fresh.current = { turns, at: Date.now() };
  }, []);
  const toggle = useCallback(() => {
    const next = !chatty;
    setChatty(next);
    try { localStorage.setItem(CHOICE, next ? 'on' : 'off'); } catch { /* This visit only. */ }
    // Off means now, but whoever you are talking with may finish.
    if (!next) { talking.current++; for (const who of [...mouths.current]) if (!engaged(who)) sound.hush(who); }
  }, [chatty, engaged, sound]);

  // The rest of what they can say comes in once you are here.
  useEffect(() => { if (chatty) void fetchMore(); }, [chatty]);
  // Whoever you walk up to gets something new ready to say.
  useEffect(() => {
    if (near < 0 || elsewhere || !chatty) return;
    const timer = setTimeout(() => void fetchMore().then(() => { if (!latest.current.plan[near].lunch) for (const moment of alarm ? ['snap'] as const : ['hello', 'tap', 'wait'] as const) void prepare(near, moment); }), 600);
    return () => clearTimeout(timer);
  }, [near, elsewhere, alarm, chatty, prepare]);

  useEffect(() => {
    const now = Date.now();
    if (near < 0 || desk >= 0 || now - (met.current[near] ?? 0) < (alarm ? 60000 : HELLO.again)) return;
    // Only someone you stop beside says hello, not everyone you walk past, and not one after the other.
    const timer = setTimeout(() => {
      if (elsewhere || mouths.current.size || Date.now() - spoke.current < 1000 || Date.now() - greeted.current < (alarm ? 8000 : HELLO.apart)) return;
      met.current[near] = greeted.current = Date.now(); 
      const { lunch, smoke } = latest.current.plan[near];
      if (!alarm && (lunch || smoke)) void off(near, lunch ? 'lunch' : 'smoke'); else if (alarm) void snap(near); else void tell(near, 'hello');
    }, alarm ? 900 : HELLO.after);
    return () => clearTimeout(timer);
  }, [near, desk, alarm, elsewhere, off, snap, tell]);

  const fretted = useRef(false);
  useEffect(() => {
    if (desk < 0) return;
    met.current[desk] = Date.now();
    const { alarm, space = 0 } = latest.current;
    if (alarm) { void snap(desk); return; }
    // The bar is on Atlas's desk, so he brings it up himself, once a visit.
    const frets = desk === ATLAS && !fretted.current && levelOf(space) !== 'fine';
    fretted.current ||= frets;
    void tell(desk, frets ? 'filling' : 'tap');
  }, [desk, snap, tell]);

  // Stand far too close, and stay there, and one of them may whisper something meant for you alone.
  useEffect(() => {
    if (close < 0 || desk >= 0 || alarm || Date.now() - (leaned.current[close] ?? -Infinity) < WHISPER.again) return;
    if (leaned.current[close] !== undefined) void prepare(close, 'close');
    const timer = setTimeout(() => {
      if (away() || gameVoice.getState().live || mouths.current.size) return;
      const first = leaned.current[close] === undefined;
      if (!first && Math.random() > WHISPER.odds) return;
      met.current[close] = leaned.current[close] = Date.now();
      // Everyone opens with the thing they are known for, and then never says it again.
      if (first) { heardIt(close + 'close', 0); void tell(close, 'close', 0); } else void tell(close, 'close');
    }, WHISPER.after);
    return () => clearTimeout(timer);
  }, [close, desk, alarm, prepare, tell]);

  // Loud when it breaks, and loud when it is fixed. Whoever spoke up last leaves the next line to someone else.
  const was = useRef(false);
  useEffect(() => {
    if (alarm === was.current) return;
    was.current = alarm;
    talking.current++; met.current = [];
    let over = false, last = -1, said = 0;
    const next = () => { const who = (last < 0 ? Math.floor(Math.random() * 5) : last + 1 + Math.floor(Math.random() * 4)) % LEGAL; last = who; return who; };
    const run = async () => {
      if (!alarm) { if (calls.current && await tell(next(), 'back') && !over) await tell(next(), 'back'); return; }
      while (!over) {
        if (!away() && calls.current && latest.current.desk < 0 && !gameVoice.getState().live && Date.now() - spoke.current > 700) {
          const who = next();
          // Panic, and every other time what is being done about it.
          await tell(who, said++ % 2 ? 'sorting' : 'down');
        }
        // Flat out at first, then with gaps, so there is room to talk to them.
        await new Promise(done => setTimeout(done, 1200 + Math.random() * 3200));
      }
    };
    void run();
    return () => { over = true; };
  }, [alarm, tell]);

  /** What they do when it is their turn. Kept out of the clock below, so nothing on the page can set that back. */
  const turn = useRef<() => void>(() => undefined);
  turn.current = () => {
    const { near, busy, crowd, plan } = latest.current, news = fresh.current; fresh.current = null;
    if (news && Date.now() - news.at < FRESH_MS) {
      void converse(news.turns.map(({ who, text, audio }) => ({ who, text, from: audio ? bytes(audio) : null })));
      return;
    }
    const mood = Math.random(), level = levelOf(latest.current.space ?? 0);
    // The server is filling up, and they can't leave it alone.
    if (level !== 'fine' && Math.random() < (level === 'high' ? 0.35 : 0.15)) {
      const who = near >= 0 ? near : Math.floor(Math.random() * LEGAL);
      if (!plan[who].lunch) { void tell(who, 'filling'); return; }
    }
    // The written chats are what there is most of, so they get most of the turns.
    if (mood < 0.3 && catchUp()) return;
    // With company they only say what everyone can hear.
    if (crowd || mood < 0.85) { void chat(); return; }
    const who = near >= 0 ? near : Math.floor(Math.random() * LEGAL);
    if (plan[who].lunch) return;
    const moment = busy[who] && Math.random() < 0.6 ? 'work' : 'idle';
    void prepare(who, moment).then(() => { if (!mouths.current.size && !withYou() && !latest.current.alarm) void tell(who, moment); });
  };
  useEffect(() => {
    if (!chatty || elsewhere || alarm) return;
    let wait = 12000;
    spoke.current = Math.max(spoke.current, Date.now());
    const timer = setInterval(() => {
      // Real people talking to each other come first.
      if (away() || withYou() || latest.current.close >= 0 || mouths.current.size || gameVoice.getState().live) return;
      const since = Date.now() - spoke.current;
      // Real news does not wait as long as small talk.
      if (since < (fresh.current ? 8000 : wait) || (!fresh.current && Date.now() - led.current < LED_MS)) return;
      wait = QUIET_MS * (1 + Math.random());
      spoke.current = Date.now();
      turn.current();
    }, 1000);
    return () => clearInterval(timer);
  }, [alarm, chatty, elsewhere, withYou]);

  // The television is off and you walk on in: Kai can't stand it. Once a visit, and never while either of them is out.
  const asked = useRef(false), scenes = useRef<Promise<TvScene[]>>();
  useEffect(() => {
    if (!tv || tv.on || asked.current) { asked.current ||= !!tv?.on; return; }
    let over = false, from: number | undefined, pick = -1, ready: Awaited<ReturnType<typeof voiced>> | undefined, rest = 0;
    const timer = setInterval(() => void (async () => {
      const spot = game.current?.where();
      if (over || !spot || asked.current) return;
      from ??= spot[1];
      scenes.current ??= fetch('/hq/scenes/tv.json').then(answer => { if (!answer.ok) throw new Error('missing'); return answer.json(); });
      const all = await scenes.current.catch(() => { scenes.current = undefined; return []; });
      if (!all.length || over) return;
      if (pick < 0) pick = pickNew('tv', all.length);
      const { alarm, plan, loud } = latest.current;
      // Fetched while you are still by the door, so nobody waits for it.
      if (loud && !ready && Date.now() > rest) {
        rest = Date.now() + 30000;
        // Another scene comes back when this one can't be read out today.
        const found = await voiced(all[pick].id, embedded, heardOf('tv', all.length).map(at => all[at].id)), at = all.findIndex(({ id }) => id === found?.id);
        if (at >= 0 && found!.said.length === all[at].said.length) { ready = found!; pick = at; }
      }
      const { said, on } = all[pick];
      if (over || asked.current || (loud && !ready) || spot[1] > from - 2.2 || !calls.current || alarm || away() || withYou() || mouths.current.size || plan[KAI].lunch || plan[ATLAS].lunch || gameVoice.getState().live) return;
      asked.current = true;
      const moves = { begging: ['beg', 'heart', 'beg', 'fists'] as const, no: ['shake', 'shrug', 'facepalm', 'nod'] as const };
      const done = await converse(said.map(([who, text], i) => ({ who, text, from: ready?.said[i] ?? null })), turn => {
        const [who] = said[turn];
        if (turn === on) { game.current?.gesture(ATLAS, 'remote', 4); setTimeout(() => latest.current.tv?.start(), 1100); }
        else if (turn < on) game.current?.gesture(who, who === KAI ? moves.begging[turn % 4] : moves.no[turn % 4], 3.2);
        else game.current?.gesture(who, who === KAI ? 'pogo' : 'shrug', 2.6);
      });
      if (done) heardIt('tv', pick);
      // Somebody came between them before he got his way: he tries again later.
      else if (!latest.current.tv?.on) asked.current = false;
    })(), 1000);
    return () => { over = true; clearInterval(timer); };
  }, [converse, embedded, game, tv, withYou]);

  /** Everyone but Alan shouts over the music in turn: what went live first, then the dance. */
  const cheer = useCallback(async (channels: string[], occasion: string) => {
    const mine = ++partying.current;
    talking.current++;
    // Everyone in the room hears the same shouts in the same order.
    const next = luck(occasion), order = desks.slice(0, LEGAL).map((_, i) => ({ i, at: next() })).sort((a, b) => a.at - b.at).map(({ i }) => i);
    // Mira speaks for the site, so phone updates are for the others to call.
    if (channels.length && order[0] === 1 && !channels.includes('site')) order.push(order.shift()!);
    const shouts = order.map((who, i) => {
      const moment: Moment = channels.length && !i ? 'live' : 'party', own = lines[who][moment].length, all = linesOf(who, moment), pick = Math.floor(next() * all.length);
      const file = (at: number) => desks[who].name.toLowerCase() + '/' + moment + '-' + at;
      // Fetched while the first ones shout. What is not there in time is one that came with the page.
      const shout = { text: lines[who][moment][pick % own], from: file(pick % own) };
      if (pick >= own && latest.current.loud) {
        const id = ['r', who, moment, pick].join('-');
        void voiced(id, embedded).then(found => { if (found?.id === id) Object.assign(shout, { text: all[pick], from: found.said[0] }); });
      }
      return shout;
    });
    for (const [i, who] of order.entries()) {
      await new Promise(done => setTimeout(done, i ? 350 : channels.length ? 1100 : 700));
      if (mine !== partying.current) return;
      await speak(who, shouts[i].from, shouts[i].text);
    }
  }, [embedded, speak]);

  /** Happy New Year from all of them at once, and then a wish each. Alan too: this one he has read. */
  const toast = useCallback(async (occasion: string) => {
    const mine = ++partying.current;
    talking.current++;
    const next = luck(occasion), picks = wishes.map(all => 1 + Math.floor(next() * (all.length - 1))), order = desks.map((_, i) => ({ i, at: next() })).sort((a, b) => a.at - b.at).map(({ i }) => i);
    const wish = (who: number, at: number) => speak(who, voice(who, 'year-' + at), wishes[who][at]);
    // A breath apart, like people do.
    await Promise.all(order.map((who, i) => new Promise(done => setTimeout(done, i * 70)).then(() => wish(who, 0))));
    for (const who of order) {
      await new Promise(done => setTimeout(done, 350));
      if (mine !== partying.current) return;
      await wish(who, picks[who]);
    }
  }, [speak]);
  /** One second of the countdown, called out by whoever has it. */
  const count = useCallback((second: number) => {
    const [who, word] = counts[second] ?? [];
    if (who === undefined || !word) return;
    talking.current++;
    void speak(who, voice(who, 'count-' + second), word);
  }, [speak]);

  return useMemo(() => ({ tell, snap, off, cheer, toast, count, answer, way, feel, react, speak, hear, follow, chatty, toggle, company }), [tell, snap, off, cheer, toast, count, answer, way, feel, react, speak, hear, follow, chatty, toggle]);
}
