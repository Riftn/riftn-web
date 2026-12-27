import { useQuery } from '@tanstack/react-query';
import { getAuthToken } from '@/lib/api/dehub';
import { API_ORIGIN } from '@/lib/api/api-origin';
import type { FanBadge } from '@/lib/fan-badge';

const DEHUB_API_BASE = API_ORIGIN;

export type MilestoneKind = 'views' | 'videos' | 'followers' | 'likes' | 'lives' | 'liveHours';

export interface Milestone {
  id: string;
  kind: MilestoneKind;
  goal: number;
  /** Higher is rarer. */
  rarity: number;
  value: number;
  earned: boolean;
}

export interface Milestones {
  address: string;
  milestones: Milestone[];
  /** Up to three earned ids for the profile header, rarest first. */
  top: string[];
  earned: number;
  total: number;
  /**
   * The museum is off (the default until the owner switches it on). Other
   * viewers then get no badges; the owner still gets everything, with this
   * set, so Settings can show it while the profile shows nothing.
   */
  hidden?: boolean;
  updatedAt: string;
  /** Football fan badge, only while the account stakes RIFT (Requests c82c50aa). */
  fanBadge?: FanBadge | null;
  /** Event NFTs (Christmas Jackpot winner, "I was there"), winner first (Requests 71247c58). */
  trophies?: Trophy[];
}

export interface Trophy {
  id: string;
  kind: 'jackpot_win' | 'jackpot_entry';
  slug: string;
  name: string;
  image: string;
  /** `pending` while the mint is on its way. */
  status: 'pending' | 'minted';
  txUrl: string | null;
  at: string;
}

/** Profile setting in `customs`: `public`, or `hidden` (also when absent). */
export const BADGE_MUSEUM_VISIBILITY_KEY = 'badgeMuseumVisibility';

/** Whether the Badge Museum is on this account's profile. Off until switched on. */
export function badgeMuseumIsShown(customs: Record<string, unknown> | null | undefined): boolean {
  return customs?.[BADGE_MUSEUM_VISIBILITY_KEY] === 'public';
}

/** Earned badges, rarest first. */
export function earnedByRarity(milestones: Milestone[]): Milestone[] {
  return milestones.filter((m) => m.earned).sort((a, b) => b.rarity - a.rarity);
}

/**
 * The Badge Museum for a profile: every milestone step with where the person
 * stands. Worked out on the server from stats it already keeps, and cached
 * there for a few minutes, so the app and web show the same badges.
 */
export const useMilestones = (address?: string | null, { refreshOnMount = false } = {}) =>
  useQuery({ ...milestonesQuery(address), refetchOnMount: refreshOnMount ? 'always' : true });

export function milestonesQuery(address?: string | null) {
  return {
    queryKey: ['profile-milestones', address?.toLowerCase()],
    queryFn: async (): Promise<Milestones | null> => {
      const token = getAuthToken();
      const response = await fetch(`${DEHUB_API_BASE}/api/users/${encodeURIComponent(String(address))}/milestones`, {
        cache: 'no-store',
        headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Milestones API error: ${response.status}`);
      const json = await response.json();
      return (json?.result ?? null) as Milestones | null;
    },
    enabled: !!address,
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  };
}
