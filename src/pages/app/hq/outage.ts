import { useEffect, useMemo, useRef, useState } from 'react';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import { away } from './away';

/** What visitors can lose: the website itself, or the server behind it. */
export const parts = ['site', 'server'] as const;
export type Part = typeof parts[number];
/** One look at both. `online` means something else on the internet still answers. */
export type Look = Record<Part, boolean> & { online: boolean };
type Watch = Record<Part, { misses: number; hits: number; from: number }> & { down: Part[]; since: number };

/** A release restarts things for a few seconds, so it takes this many failed looks in a row to call it an outage. */
const MISSES = 5, HITS = 2;
const calm = () => ({ misses: 0, hits: 0, from: 0 });
export const watch = (): Watch => ({ site: calm(), server: calm(), down: [], since: 0 });

/** Takes in one more look. The alarm needs several failures in a row, and several good answers to stop. */
export function judge(before: Watch, look: Look, now: number): Watch {
  // Nothing at all answers: that is this person's own connection, and it says nothing about us.
  if (!look.online && !look.site && !look.server) return { ...before, site: { ...before.site, misses: 0 }, server: { ...before.server, misses: 0 } };
  const next = { ...before };
  for (const part of parts) {
    const { misses, from } = before[part];
    next[part] = look[part] ? { misses: 0, hits: before[part].hits + 1, from: 0 } : { misses: misses + 1, hits: 0, from: from || now };
  }
  next.down = parts.filter(part => before.down.includes(part) ? next[part].hits < HITS : next[part].misses >= MISSES);
  next.since = next.down.length ? before.since || Math.min(...next.down.map(part => next[part].from || now)) : 0;
  return next;
}

const patient = (url: string, more: RequestInit = {}) => {
  const life = new AbortController(), timer = setTimeout(() => life.abort(), 8000);
  return fetch(url, { cache: 'no-store', credentials: 'omit', signal: life.signal, ...more }).finally(() => clearTimeout(timer));
};
/** The server can still answer while its database is gone, and then nothing works for anyone. */
export const works = async (answer: Response) => answer.ok && (await answer.json().catch(() => null))?.database !== false;
async function look(): Promise<Look> {
  const [site, server] = await Promise.all([
    patient('/version.json').then(answer => answer.ok && answer.json()).then(Boolean, () => false),
    patient(DEHUB_API_BASE + '/api/health').then(works).catch(() => false),
  ]);
  const online = site || server || (navigator.onLine && await patient(import.meta.env.VITE_SUPABASE_URL + '/auth/v1/health', { mode: 'no-cors' }).then(() => true, () => false));
  return { site, server, online };
}

export type Outage = { down: Part[]; since: number };
const fine: Outage = { down: [], since: 0 };

/** Watches the website and the server while HQ is open. `drill` plays a pretend outage for a minute. */
export function useOutage(drill: boolean): Outage & { drill: boolean } {
  const [real, setReal] = useState(fine), [pretend, setPretend] = useState(fine);
  const seen = useRef(watch());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, over = false;
    const again = async () => {
      if (!away()) {
        const found = await look();
        if (over) return;
        const { down, since } = seen.current = judge(seen.current, found, Date.now());
        setReal(now => now.down.join() === down.join() && now.since === since ? now : { down, since });
      }
      const { site, server, down } = seen.current;
      timer = setTimeout(again, down.length || site.misses || server.misses ? 6000 : 20000);
    };
    timer = setTimeout(again, 3000);
    return () => { over = true; clearTimeout(timer); };
  }, []);
  useEffect(() => {
    if (!drill) return;
    const start = setTimeout(() => setPretend({ down: [...parts], since: Date.now() }), 4000), end = setTimeout(setPretend, 64000, fine);
    return () => { clearTimeout(start); clearTimeout(end); setPretend(fine); };
  }, [drill]);
  return useMemo(() => real.down.length ? { ...real, drill: false } : { ...pretend, drill: pretend.down.length > 0 }, [real, pretend]);
}

/** How long it has been, as 2:07 or 1:02:07. */
export function lasted(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000)), two = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
  return (hours ? hours + ':' + two(minutes) : minutes) + ':' + two(seconds % 60);
}
