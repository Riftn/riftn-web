import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import { away } from './away';
import type { Mood } from './reactions';
import { signIn } from './useTogether';

/** What came of putting something on the list, and the request it is now or already was. */
export type Listed = { mood: Mood; id?: string; title?: string };
export type Request = { id: string; title: string; status: string; votes: number; at: string };

/** Asks HQ's server for something, as whoever is signed in. Nothing when that did not work. */
export async function posted(path: string, body: object, embedded: boolean) {
  const life = new AbortController(), timer = setTimeout(() => life.abort(), 60000);
  try {
    const token = await signIn(embedded, life.signal);
    if (!token) return null;
    const answer = await fetch(DEHUB_API_BASE + '/api/hq/' + path, {
      method: 'POST', signal: life.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
    return answer.ok ? await answer.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer); life.abort();
  }
}

const mood: Record<string, Mood> = { added: 'added', same: 'same', mine: 'same', vague: 'vague', refused: 'dodge' };

/** Puts what someone asked for on the Build list, as theirs. Only `added` means it is new there. */
export async function putOnList(text: string, embedded: boolean): Promise<Listed> {
  const answer = await posted('list', { text }, embedded), id = typeof answer?.id === 'string' ? answer.id : undefined;
  const came = mood[answer?.did] ?? 'unlisted';
  // Without a request to point at, nothing was added, whatever the answer says.
  return { mood: came === 'added' && !id ? 'unlisted' : came, id, title: typeof answer?.title === 'string' ? answer.title : undefined };
}

export const takeBack = async (id: string, embedded: boolean) => (await posted('list/undo', { id }, embedded))?.ok === true;

/** Everything waiting on the list, newest first: up to as many as the wall shows for one name. */
export function useTheList() {
  return useQuery({
    queryKey: ['feature-requests', 'hq-newest'],
    queryFn: async (): Promise<Request[]> => {
      const { data, error } = await supabase.from('feature_requests').select('id, title, description, status, vote_count, created_at').is('combined_into', null)
        .not('is_private', 'is', true).in('status', ['open', 'in_progress']).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []).map(row => ({ id: row.id, title: (row.title || row.description).slice(0, 180), status: row.status as string, votes: row.vote_count ?? 0, at: row.created_at }));
    },
    staleTime: 10000,
    refetchInterval: () => away() ? false : 20000,
  });
}
