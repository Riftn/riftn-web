import { useCallback, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  finishNotificationKeep,
  getNotificationKeeps,
  markNotificationAsRead,
  saveNotificationKeep,
  type DeHubNotification,
  type NotificationKeep,
} from '@/lib/api/dehub/notifications';
import { fetchCustomNotificationsById } from '@/hooks/use-custom-notifications';
import { notificationKeys } from '@/hooks/use-notifications';

export type KeptNotification = NotificationKeep & { rows: DeHubNotification[] };

/** Under `notificationKeys.all`, so every live refresh of the bell covers it. */
export const notificationKeepsKey = (wallet?: string | null) =>
  [...notificationKeys.all, 'keeps', wallet?.toLowerCase() ?? null] as const;

/** At the top: kept there, or back because its reminder went off. */
export const isInForLater = (keep: NotificationKeep) => keep.kept || !!keep.remindedAt;

const POLL_MS = 5 * 60_000;

async function readKeeps(wallet: string): Promise<KeptNotification[]> {
  const { items, rows } = await getNotificationKeeps();
  const custom = await fetchCustomNotificationsById(
    wallet, items.flatMap((item) => item.ids).filter((id) => id.startsWith('custom_')),
  );
  const byId = new Map([...rows, ...custom].map((row) => [row.id, row]));
  return items
    .map((item) => ({ ...item, rows: item.ids.flatMap((id) => byId.get(id) ?? []) }))
    // Deleted since: nothing left to show.
    .filter((item) => item.rows.length > 0);
}

export interface KeepTarget {
  rows: DeHubNotification[];
  keep?: KeptNotification;
  /** The line as it reads in the list, for the reminder's push. */
  label?: string;
}

/**
 * Notifications put aside to come back to, and what can be done with them.
 * `ready` stays false against a server that does not know them, and the
 * choices are not offered.
 */
export function useNotificationKeeps(enabled = true) {
  const { isAuthenticated, walletAddress } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => notificationKeepsKey(walletAddress), [walletAddress]);

  const { data, isSuccess, isLoading } = useQuery({
    queryKey,
    queryFn: () => readKeeps(walletAddress!),
    enabled: enabled && isAuthenticated && !!walletAddress,
    staleTime: 60_000,
    retry: 1,
    // A reminder is due at a known time: look again just after it, in case the
    // live ping is missed.
    refetchInterval: (query) => {
      const next = Math.min(...(query.state.data ?? []).map((keep) => keep.remindAt ? Date.parse(keep.remindAt) : Infinity));
      return Math.min(POLL_MS, Math.max(20_000, next - Date.now() + 5_000));
    },
  });

  const change = useCallback(async (
    patch: (keeps: KeptNotification[]) => KeptNotification[],
    write: () => Promise<unknown>,
  ): Promise<boolean> => {
    await queryClient.cancelQueries({ queryKey });
    const before = queryClient.getQueryData<KeptNotification[]>(queryKey);
    queryClient.setQueryData<KeptNotification[]>(queryKey, (keeps) => patch(keeps ?? []));
    try {
      await write();
      return true;
    } catch {
      queryClient.setQueryData(queryKey, before);
      toast.error(t('notifications.muteFailed', 'Couldn’t save that. Try again.'));
      return false;
    } finally {
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount(walletAddress) });
    }
  }, [queryClient, queryKey, t, walletAddress]);

  const save = useCallback((target: KeepTarget, set: { kept?: boolean; remindAt?: Date | null }) => {
    const id = target.keep?.id ?? target.rows[0].id;
    const ids = target.keep?.ids ?? target.rows.map((row) => row.id);
    const remindAt = set.remindAt instanceof Date ? set.remindAt.toISOString() : set.remindAt;
    return change((keeps) => {
      const old = keeps.find((keep) => keep.id === id);
      const next: KeptNotification = {
        ...(old ?? { id, ids, kept: false, remindAt: null, remindedAt: null, alert: false, createdAt: new Date().toISOString(), rows: target.rows }),
        ...(set.kept !== undefined ? { kept: set.kept } : {}),
        ...(remindAt !== undefined ? { remindAt } : {}),
        ...(remindAt ? { remindedAt: null, alert: false } : {}),
      };
      if (!next.kept && !next.remindAt && !next.remindedAt) return keeps.filter((keep) => keep.id !== id);
      return old ? keeps.map((keep) => keep.id === id ? next : keep) : [next, ...keeps];
    }, () => saveNotificationKeep({
      id,
      ids,
      ...(set.kept !== undefined ? { kept: set.kept } : {}),
      ...(remindAt !== undefined ? { remindAt } : {}),
      ...(remindAt ? { pushTitle: t('notifications.reminder', 'Reminder'), label: target.label } : {}),
    }));
  }, [change, t]);

  const finish = useCallback((id: string) =>
    change((keeps) => keeps.filter((keep) => keep.id !== id), () => finishNotificationKeep(id)), [change]);

  const seeing = useRef(new Set<string>());
  /** Looked at: it stops counting on the bell and stays until Done. */
  const seen = useCallback((rowId: string) => {
    const keep = queryClient.getQueryData<KeptNotification[]>(queryKey)?.find((entry) => entry.ids.includes(rowId));
    // One line can stand for several rows, and each of them reports in.
    if (!keep?.alert || seeing.current.has(keep.id)) return;
    seeing.current.add(keep.id);
    void change(
      (keeps) => keeps.map((entry) => entry.id === keep.id ? { ...entry, alert: false } : entry),
      () => markNotificationAsRead(keep.id),
    ).finally(() => seeing.current.delete(keep.id));
  }, [change, queryClient, queryKey]);

  /** Mark all read: reminders stop counting, For later is untouched. */
  const seenAll = useCallback(() => {
    queryClient.setQueryData<KeptNotification[]>(queryKey, (keeps) => keeps?.map((keep) => ({ ...keep, alert: false })));
  }, [queryClient, queryKey]);

  return { keeps: data, ready: isSuccess, loading: isLoading, save, finish, seen, seenAll };
}

export type NotificationKeepActions = Pick<ReturnType<typeof useNotificationKeeps>, 'save' | 'finish'>;
