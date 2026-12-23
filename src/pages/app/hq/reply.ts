import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import { signIn } from './useTogether';

/** What one of the team answered. Without `text` there was no answer; `spent` means their voice is resting for today. */
export type Reply = { text?: string; audio?: ArrayBuffer | null; spent?: boolean };

export const bytes = (base64: string) => Uint8Array.from(atob(base64), letter => letter.charCodeAt(0)).buffer;

/** Puts a question to whoever sits at `desk`. */
export async function askTeam(desk: number, question: string, aloud: boolean, embedded: boolean): Promise<Reply> {
  const life = new AbortController(), timer = setTimeout(() => life.abort(), 45000);
  try {
    const token = await signIn(embedded, life.signal);
    if (!token) return {};
    const answer = await fetch(DEHUB_API_BASE + '/api/hq/ask', {
      method: 'POST', signal: life.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ desk, question, aloud }),
    });
    if (!answer.ok) return {};
    const { text, audio, spent, error } = await answer.json();
    if (typeof text !== 'string') return { spent: error === 'spent' };
    return { text, audio: typeof audio === 'string' ? bytes(audio) : null, spent: spent === true };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
    life.abort();
  }
}
