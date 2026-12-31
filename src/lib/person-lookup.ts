/**
 * One account lookup per tick, however many rows ask.
 *
 * A list of fifty chat lines that each only carry an address would otherwise
 * fire fifty requests. Addresses asked for in the same tick go out as one
 * `account_info/batch` call; answers land in the `['wallet-profile', addr]`
 * query cache that `useWalletProfiles` also writes.
 */
import { getAccountSummaries, type AccountSummary } from '@/lib/api/dehub';
import type { DeHubUser } from '@/lib/api/dehub/types';

export type LookedUpPerson = DeHubUser | null;

let pending = new Map<string, Array<(p: LookedUpPerson) => void>>();
let scheduled = false;

function toProfile(summary: AccountSummary): DeHubUser {
  return {
    address: summary.address,
    username: summary.username ?? null,
    displayName: summary.displayName ?? null,
    avatarImageUrl: summary.avatarImageUrl ?? null,
    badgeBalance: summary.badgeBalance ?? undefined,
    isBanned: summary.isBanned,
  };
}

async function flush() {
  scheduled = false;
  const batch = pending;
  pending = new Map();
  const found = new Map<string, DeHubUser>();
  try {
    const summaries = await getAccountSummaries([...batch.keys()]);
    for (const s of summaries) if (s?.address) found.set(s.address.toLowerCase(), toProfile(s));
  } catch {
    // A failed lookup resolves every row as unknown; the screen keeps its fallback word.
  }
  for (const [address, waiters] of batch) {
    const person = found.get(address) ?? null;
    for (const resolve of waiters) resolve(person);
  }
}

/** The account for `address`, or null when no Riftn account has it. */
export function lookupPerson(address: string): Promise<LookedUpPerson> {
  const key = address.toLowerCase();
  return new Promise((resolve) => {
    const waiters = pending.get(key) ?? [];
    waiters.push(resolve);
    pending.set(key, waiters);
    if (!scheduled) {
      scheduled = true;
      setTimeout(flush, 0);
    }
  });
}
