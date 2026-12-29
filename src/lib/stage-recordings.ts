import { supabase } from '@/integrations/supabase/client';
import { formatDuration } from '@/lib/feed-utils';
import type { AudioSpace } from '@/types/audio-spaces.types';
import { spanText } from '@/lib/short-span';

/** Ended rooms without audio are history, not recordings listeners can play. */
export function hasStageRecording(space: Pick<AudioSpace, 'status' | 'recording_url'>): boolean {
  return space.status === 'ended' && !!space.recording_url?.trim();
}

export function stageDuration(space: AudioSpace, clock = false): string | null {
  if (!space.started_at || !space.ended_at) return null;
  const dur = Math.round(
    (new Date(space.ended_at).getTime() - new Date(space.started_at).getTime()) / 1000,
  );
  if (!Number.isFinite(dur) || dur <= 0) return null;
  if (clock) return formatDuration(dur);
  const m = Math.floor(dur / 60);
  const s = dur % 60;
  return m > 0 ? spanText({ minute: m, second: s }) : spanText({ second: s });
}

/** Shared by every public replay listing; filter before the twenty-row limit. */
export async function fetchStageRecordings(
  order: 'ended_at' | 'total_listens' = 'ended_at',
): Promise<AudioSpace[]> {
  const { data, error } = await supabase
    .from('audio_spaces')
    .select('*')
    .eq('status', 'ended')
    .not('recording_url', 'is', null)
    .neq('recording_url', '')
    .order(order, { ascending: false, nullsFirst: false })
    .limit(20);
  if (error) throw error;
  return ((data as AudioSpace[]) || []).filter(hasStageRecording);
}

/** Stage recordings whose title, description or host matches, most listened first. */
export async function searchStageRecordings(query: string, limit = 20): Promise<AudioSpace[]> {
  // PostgREST reads , ( ) as filter syntax and % * as wildcards.
  const term = query.replace(/[,()%*\\]/g, ' ').trim();
  if (!term) return [];
  const { data, error } = await supabase
    .from('audio_spaces')
    .select('*')
    .eq('status', 'ended')
    .not('recording_url', 'is', null)
    .neq('recording_url', '')
    .or(`title.ilike.%${term}%,description.ilike.%${term}%,host_username.ilike.%${term}%`)
    .order('total_listens', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw error;
  return ((data as AudioSpace[]) || []).filter(hasStageRecording);
}
