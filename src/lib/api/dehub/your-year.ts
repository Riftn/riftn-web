import { supabase } from '@/integrations/supabase/client';
import { ownAnswer, takePagePosts } from '@/lib/page-posts';
import { apiCall } from './core';

interface YearPicture { tokenId: number; imageUrl: string | null; imageUrls: string[] }
interface YearFace { address: string; username: string | null; displayName: string | null; avatarImageUrl: string | null }

/** `/api/post-stats/year`: only ever the signed-in person's. */
export interface YearNumbers {
  year: number;
  pictures: YearPicture[];
  watched: { hours: number; months: number[]; moreThan?: number | null };
  clock: { hours: number[]; nightShare: number };
  people: (YearFace & { minutes: number })[];
  lives: number;
  /** The live by somebody else they stayed in longest. */
  stayed?: { host: YearFace; title: string; minutes: number; at: string; picture: YearPicture | null } | null;
  /** Their own lives. */
  hosted?: { lives: number; minutes: number; crowd: number; longest: { title: string; minutes: number; at: string; picture: YearPicture | null } } | null;
  fan?: (YearFace & { likes: number; comments: number; tips: number; lives: number }) | null;
  /** Who they message most. Only ever for them. */
  friends?: (YearFace & { messages: number })[];
  likers?: (YearFace & { likes: number })[];
  reach?: { views: number; likes: number; comments: number; followers: number };
  streak?: { days: number; active: number; busiest: { day: string; plays: number } | null };
  posts: number;
  bestPost: (YearPicture & { picture: boolean; text: string; views: number; likes: number; comments: number; reposts: number }) | null;
  tips: { sent: number; earned: number; people: number; months: number[] };
  /** Whether a link to it may show their name and picture. Missing means no. */
  shared?: boolean;
  /** The random code in their own link. Only ever told to them. */
  link?: string | null;
}

/** Turn the picture on a link to your year on or off. Answers what it is now. */
export async function shareYearLink(year: number, shared: boolean): Promise<boolean> {
  const { result } = await apiCall<{ result: { shared: boolean } }>('/api/post-stats/year/share', { method: 'PUT', requiresAuth: true, body: { year, shared } });
  return result.shared;
}

export interface YearIdea { title: string; status: string; created_at: string; vote_count: number }
export interface YearRun { game: string; runs: number; detail: { progress?: number } | null }
export interface YearBalance { balance: number; snapshot_date: string }

export interface YearData extends YearNumbers {
  ideas: YearIdea[];
  runs: YearRun[];
  balances: YearBalance[];
}

/** A page with nothing to show is left out, so a table that can't be read costs its page, not the year. */
async function rows<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  try {
    const { data, error } = await query;
    return error || !Array.isArray(data) ? [] : (data as T[]);
  } catch {
    return [];
  }
}

export async function getYearNumbers(year: number, timeZone: string): Promise<YearNumbers> {
  const path = `/api/post-stats/year?year=${year}&tz=${encodeURIComponent(timeZone)}`;
  // Asked for before the app was there when the page was opened by its address (src/boot/page-start.ts).
  const early = takePagePosts(ownAnswer(`https://api.dehub.io${path}`)) as Promise<{ result?: YearNumbers } | null> | null;
  return (await early)?.result ?? (await apiCall<{ result: YearNumbers }>(path, { requiresAuth: true })).result;
}

/** What the database knows of their year. */
export async function getYearRows(wallet: string, year: number): Promise<Pick<YearData, 'ideas' | 'runs' | 'balances'>> {
  const me = wallet.toLowerCase();
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  const [ideas, runs, balances] = await Promise.all([
    rows<YearIdea>(supabase.from('feature_requests').select('title, status, created_at, vote_count')
      .ilike('author_wallet_address', me).gte('created_at', from).lt('created_at', to).order('vote_count', { ascending: false }).limit(1000)),
    rows<YearRun>(supabase.from('arcade_scores').select('game, runs, detail').eq('wallet', me).gte('updated_at', from).lt('updated_at', to)),
    rows<YearBalance>(supabase.from('leaderboard_snapshots').select('balance, snapshot_date')
      .eq('account', me).gte('snapshot_date', from).lt('snapshot_date', to).order('snapshot_date', { ascending: true }).limit(1000)),
  ]);
  return { ideas, runs, balances };
}
