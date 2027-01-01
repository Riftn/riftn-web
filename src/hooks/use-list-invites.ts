/**
 * Invite links of your lists. The lists live in your own settings, so people
 * who said yes wait on the server until one of your devices puts them on the
 * list. That happens whenever a screen that shows your lists opens.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useFollowGroups } from '@/hooks/use-follow-groups';
import { getListInvites, listChangesDone, type ListInviteChange } from '@/lib/api/dehub/list-invites';
import { readGroups, type FollowGroup } from '@/lib/follow-groups';
import { formatCount } from '@/lib/format-count';

export const listInvitesKey = (me?: string | null) => ['list-invites', me?.toLowerCase()];
/** A list made on another device a moment ago may not be here yet; after a day it is gone. */
const GONE_AFTER_MS = 24 * 60 * 60 * 1000;

/** The lists with these answers in them, and the answers that are dealt with. */
export function applyListAnswers(groups: FollowGroup[], changes: ListInviteChange[], now = Date.now()) {
  const known = new Set(groups.map(g => g.id));
  const done = changes.filter(c => known.has(c.listId) || now - c.at > GONE_AFTER_MS);
  let joined = 0;
  const next = groups.map(group => {
    const mine = done.filter(c => c.listId === group.id);
    if (!mine.length) return group;
    const members = new Set(group.members);
    for (const { address, joined: yes } of mine) {
      if (yes && !members.has(address)) joined += 1;
      if (yes) members.add(address);
      else members.delete(address);
    }
    return { ...group, members: [...members] };
  });
  return { next, done, joined };
}

export function useListInvites(enabled: boolean) {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated } = useAuth();
  // Never save lists over an account whose settings could not be read.
  const ready = !!useUserPreferences()?.synced;
  const { saveGroups } = useFollowGroups();
  const query = useQuery({
    queryKey: listInvitesKey(walletAddress),
    queryFn: getListInvites,
    enabled: enabled && isAuthenticated && !!walletAddress,
    staleTime: 30_000,
    refetchOnMount: 'always',
    retry: false,
  });
  const changes = query.data?.changes;
  const refetch = query.refetch;

  useEffect(() => {
    if (!enabled || !ready || !changes?.length) return;
    const before = readGroups();
    const { next, done, joined } = applyListAnswers(before, changes);
    if (!done.length) return;
    // Saved first, reported after: a lost report only means the same answer comes again.
    void saveGroups(next)
      .then(() => listChangesDone(done))
      .then(() => {
        if (joined) toast.success(t('network.invite.joined', { count: joined, n: formatCount(joined) }));
        void refetch();
      })
      .catch(() => { /* the next visit picks them up */ });
  }, [enabled, ready, changes, saveGroups, refetch, t]);

  return query;
}
