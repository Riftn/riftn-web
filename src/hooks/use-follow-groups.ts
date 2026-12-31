/**
 * Follow Groups — editing
 * =======================
 * Create, rename, delete and file people into groups. Imported by the
 * Following list drawer and nothing on the boot path: the storage half lives
 * in `lib/follow-groups`, which is what the home feed reads, and the account
 * sync is registered once in ViewingPreferencesSync.
 *
 * Writes go to localStorage first and are pushed to the wallet's preference
 * blob after, so the picker never waits on a round trip.
 *
 * @module hooks/use-follow-groups
 */

import { useCallback } from 'react';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import {
  MAX_GROUPS,
  MAX_GROUP_NAME,
  newGroupId,
  readGroups,
  useFollowGroupList,
  writeGroups,
  type FollowGroup,
} from '@/lib/follow-groups';
import { LIST_LOOKS_PREF_KEY, readListLooks, writeListLooks, type ListLook, type ListLooks } from '@/lib/follow-group-looks';

export { MAX_GROUPS, MAX_GROUP_NAME, type FollowGroup } from '@/lib/follow-groups';

/** The id of the built-in Favorites list. */
export const FAVORITES_GROUP_ID = 'favorites';

export function useFollowGroups() {
  const groups = useFollowGroupList();
  // setPref rather than useSyncedPreference: the blob is applied by
  // ViewingPreferencesSync, and registering the same key twice would just mean
  // two identical appliers racing to write the same localStorage entry.
  const prefs = useUserPreferences();

  const commit = useCallback((next: FollowGroup[]) => {
    writeGroups(next);
    prefs?.setPref('followGroups', next);
  }, [prefs]);

  /** Save the lists and wait until the account has them. */
  const saveGroups = useCallback(async (next: FollowGroup[]) => {
    writeGroups(next);
    await prefs?.flushPref('followGroups', next);
  }, [prefs]);

  const commitLooks = useCallback((next: ListLooks) => {
    writeListLooks(next);
    prefs?.setPref(LIST_LOOKS_PREF_KEY, next);
  }, [prefs]);

  /** Colour, icon and cover of one list. `undefined` takes that part off. */
  const setLook = useCallback((id: string, patch: ListLook) => {
    const { [id]: was, ...others } = readListLooks();
    const look = Object.fromEntries(Object.entries({ ...was, ...patch }).filter(([, value]) => value)) as ListLook;
    commitLooks(Object.keys(look).length ? { ...others, [id]: look } : others);
  }, [commitLooks]);

  const createGroup = useCallback((name: string, firstMember?: string) => {
    const clean = name.trim().slice(0, MAX_GROUP_NAME);
    if (!clean) return null;
    const current = readGroups();
    if (current.length >= MAX_GROUPS) return null;
    const group: FollowGroup = {
      id: newGroupId(),
      name: clean,
      members: firstMember ? [firstMember.toLowerCase()] : [],
    };
    commit([...current, group]);
    return group;
  }, [commit]);

  const renameGroup = useCallback((id: string, name: string) => {
    const clean = name.trim().slice(0, MAX_GROUP_NAME);
    if (!clean) return;
    commit(readGroups().map(g => (g.id === id ? { ...g, name: clean } : g)));
  }, [commit]);

  const deleteGroup = useCallback((id: string) => {
    commit(readGroups().filter(g => g.id !== id));
    const { [id]: look, ...others } = readListLooks();
    if (look) commitLooks(others);
  }, [commit, commitLooks]);

  /** A second list with the same people and look, right under the first. Null when full. */
  const duplicateGroup = useCallback((id: string, name: string) => {
    const current = readGroups();
    const from = current.findIndex(g => g.id === id);
    if (from < 0 || current.length >= MAX_GROUPS) return null;
    const copy: FollowGroup = { id: newGroupId(), name: name.trim().slice(0, MAX_GROUP_NAME), members: [...current[from].members] };
    commit([...current.slice(0, from + 1), copy, ...current.slice(from + 1)]);
    const looks = readListLooks();
    if (looks[id]) commitLooks({ ...looks, [copy.id]: looks[id] });
    return copy;
  }, [commit, commitLooks]);

  /**
   * Put everyone from other lists on this one, each person once. The other
   * lists stay unless `removeOthers`. Returns the way back.
   */
  const mergeGroups = useCallback((id: string, others: string[], removeOthers: boolean) => {
    const before = readGroups();
    const looksBefore = readListLooks();
    const from = new Set(others.filter(other => other !== id));
    const people = before.filter(g => from.has(g.id)).flatMap(g => g.members);
    commit(before
      .map(g => (g.id === id ? { ...g, members: [...new Set([...g.members, ...people])] } : g))
      .filter(g => !removeOthers || !from.has(g.id)));
    if (removeOthers && Object.keys(looksBefore).some(key => from.has(key))) {
      commitLooks(Object.fromEntries(Object.entries(looksBefore).filter(([key]) => !from.has(key))));
    }
    return () => { commit(before); commitLooks(looksBefore); };
  }, [commit, commitLooks]);

  const toggleMember = useCallback((id: string, address: string) => {
    const addr = address.toLowerCase();
    commit(readGroups().map(g => {
      if (g.id !== id) return g;
      const has = g.members.includes(addr);
      return { ...g, members: has ? g.members.filter(m => m !== addr) : [...g.members, addr] };
    }));
  }, [commit]);

  /** Put several people on a list at once (already there = unchanged). */
  const addMembers = useCallback((id: string, addresses: string[]) => {
    const add = addresses.map(a => a.toLowerCase());
    commit(readGroups().map(g => (g.id === id ? { ...g, members: [...new Set([...g.members, ...add])] } : g)));
  }, [commit]);

  /** Take several people off a list at once. Never unfollows anyone. */
  const removeMembers = useCallback((id: string, addresses: string[]) => {
    const drop = new Set(addresses.map(a => a.toLowerCase()));
    commit(readGroups().map(g => (g.id === id ? { ...g, members: g.members.filter(m => !drop.has(m)) } : g)));
  }, [commit]);

  /**
   * Favorites is an ordinary list with a fixed id, made on the first star, so
   * it filters the Following feed like any other list.
   */
  const toggleFavorite = useCallback((address: string) => {
    const addr = address.toLowerCase();
    const current = readGroups();
    const fav = current.find(g => g.id === FAVORITES_GROUP_ID);
    if (!fav) {
      if (current.length >= MAX_GROUPS) return null;
      commit([{ id: FAVORITES_GROUP_ID, name: 'Favorites', members: [addr] }, ...current]);
      return true;
    }
    const has = fav.members.includes(addr);
    commit(current.map(g => (g.id === FAVORITES_GROUP_ID
      ? { ...g, members: has ? g.members.filter(m => m !== addr) : [...g.members, addr] }
      : g)));
    return !has;
  }, [commit]);

  /** Move a list one place up (-1) or down (+1). */
  const moveGroup = useCallback((id: string, step: -1 | 1) => {
    const current = [...readGroups()];
    const from = current.findIndex(g => g.id === id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= current.length) return;
    [current[from], current[to]] = [current[to], current[from]];
    commit(current);
  }, [commit]);

  return { groups, saveGroups, createGroup, renameGroup, deleteGroup, duplicateGroup, mergeGroups, setLook, toggleMember, addMembers, removeMembers, toggleFavorite, moveGroup };
}
