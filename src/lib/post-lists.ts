import type { FollowGroup } from '@/lib/follow-groups';

/** A post for saved lists: which lists, and who on them is left out. */
export interface ListAudience {
  /** Ids of the picked lists. */
  lists: string[];
  /** Left out, with a name to show before their row has loaded. */
  except: { address: string; name: string }[];
}

export const NO_LISTS: ListAudience = { lists: [], except: [] };

/** Everyone on the picked lists, each once, without yourself. */
export function peopleOnLists(picked: string[], groups: FollowGroup[], self?: string | null): string[] {
  const people = new Set(groups.filter(g => picked.includes(g.id)).flatMap(g => g.members));
  people.delete((self || '').toLowerCase());
  return [...people];
}

/** Who gets the post: the people on the lists, minus those left out. */
export function listReach(audience: ListAudience, groups: FollowGroup[], self?: string | null): string[] {
  const out = new Set(audience.except.map(p => p.address.toLowerCase()));
  return peopleOnLists(audience.lists, groups, self).filter(address => !out.has(address));
}

export function toggleList(audience: ListAudience, id: string): ListAudience {
  const lists = audience.lists.includes(id) ? audience.lists.filter(l => l !== id) : [...audience.lists, id];
  return { ...audience, lists };
}
