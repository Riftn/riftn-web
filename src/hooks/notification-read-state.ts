import type { QueryClient } from '@tanstack/react-query';
import type { DeHubNotification } from '@/lib/api/dehub/notifications';

// A poll can lag the write by more than one interval. Remember only ids
// actually loaded for this account, never a timestamp shared by later rows.
// A new reaction can update an existing group without changing its id.
const rowVersion = (n: DeHubNotification) =>
  JSON.stringify([n.id, n.createdAt, n.updatedAt, n.aggregatedCount ?? 1]);

const marks = new WeakMap<QueryClient, Map<string, Set<string>>>();

export function rememberRead(client: QueryClient, wallet: string | null | undefined, rows: DeHubNotification[]) {
  if (!wallet) return;
  const account = wallet.toLowerCase();
  const accounts = marks.get(client) ?? new Map<string, Set<string>>();
  marks.set(client, accounts);
  const ids = accounts.get(account) ?? new Set<string>();
  accounts.set(account, ids);
  const added = new Set<string>();
  for (const row of rows) {
    if (!row?.id) continue;
    const version = rowVersion(row);
    if (ids.has(version)) continue;
    ids.add(version);
    added.add(version);
  }
  while (ids.size > 2000) ids.delete(ids.values().next().value!);
  return () => added.forEach(id => ids.delete(id));
}

export function applyMarkedAllRead(client: QueryClient, wallet: string | null | undefined, rows: DeHubNotification[]) {
  const ids = wallet && marks.get(client)?.get(wallet.toLowerCase());
  if (!ids || !rows.some(n => n && !n.read && ids.has(rowVersion(n)))) return rows;
  return rows.map(n => n && !n.read && ids.has(rowVersion(n)) ? { ...n, read: true } : n);
}
