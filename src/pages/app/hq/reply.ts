import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import type { Mood } from './reactions';
import { signIn } from './useTogether';

/**
 * What one of the team answered. Without `text` there was no answer; `spent` means their voice is resting for today.
 * `more` is the longer story in writing, `wish` something that belongs on the list, and `mood` says it with a saved line instead.
 */
export type Reply = { text?: string; audio?: ArrayBuffer | null; spent?: boolean; more?: string; wish?: string; mood?: Mood; pick?: number };

export const bytes = (base64: string) => Uint8Array.from(atob(base64), letter => letter.charCodeAt(0)).buffer;

/** Puts a question to whoever sits at `desk`. */
export async function askTeam(desk: number, question: string, aloud: boolean, embedded: boolean): Promise<Reply> {
  const life = new AbortController(), timer = setTimeout(() => life.abort(), 75000);
  try {
    const token = await signIn(embedded, life.signal);
    if (!token) return {};
    const answer = await fetch(DEHUB_API_BASE + '/api/hq/ask', {
      method: 'POST', signal: life.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ desk, question, aloud }),
    });
    if (!answer.ok) return {};
    const { text, audio, spent, error, more, wish, dodge } = await answer.json();
    if (typeof wish === 'string' && wish.trim()) return { wish: wish.trim().slice(0, 500) };
    if (dodge === true) return { mood: 'dodge' };
    if (typeof text !== 'string') return { spent: error === 'spent' };
    return { text, audio: typeof audio === 'string' ? bytes(audio) : null, spent: spent === true, ...(typeof more === 'string' && more.trim() && { more: more.trim().slice(0, 1200) }) };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
    life.abort();
  }
}
