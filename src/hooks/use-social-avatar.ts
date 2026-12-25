import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getAccountSummariesMixed, type AccountSummary } from '@/lib/api/dehub/users';
import { buildAvatarUrl } from '@/lib/media-url';

// A render can include comments, likes and grouped notification actors. Resolve
// their distinct wallets and handles together, even across different lists.
type Resolve = (person: AccountSummary | null) => void;
let pending = new Map<string, Resolve[]>();

async function flush() {
  const batch = pending;
  pending = new Map();
  const addresses: string[] = [];
  const handles: string[] = [];
  for (const key of batch.keys()) {
    if (key.startsWith('username:')) handles.push(key.slice('username:'.length));
    else addresses.push(key);
  }
  const people = await getAccountSummariesMixed(addresses, handles).catch(() => []);
  const found = new Map<string, AccountSummary>();
  for (const person of people) {
    if (!person?.address) continue;
    found.set(person.address.toLowerCase(), person);
    if (person.username) found.set('username:' + person.username.toLowerCase(), person);
  }
  for (const [key, callbacks] of batch) {
    for (const resolve of callbacks) resolve(found.get(key) ?? null);
  }
}

export function socialAccount(key: string, viewer?: string | null) {
  return {
    queryKey: ['social-avatar', key, viewer?.toLowerCase() || ''],
    enabled: !!key,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    queryFn: () => new Promise<AccountSummary | null>(resolve => {
      if (!pending.size) setTimeout(flush, 30);
      const callbacks = pending.get(key) ?? [];
      callbacks.push(resolve);
      pending.set(key, callbacks);
    }),
  };
}

export function useSocialAvatar(address?: string | null, fallback?: string) {
  const { user, walletAddress } = useAuth();
  const key = address?.toLowerCase() || '';
  const viewer = (user?.address || user?.wallet_address || walletAddress)?.toLowerCase();
  const own = !!key && key === viewer;
  const { data } = useQuery({ ...socialAccount(key, viewer), enabled: !!key && !own });
  // An upload preview belongs only to the current session.
  const path = own ? user?.avatarImageUrl : data?.avatarImageUrl;
  return (path && buildAvatarUrl(key, path)) || fallback;
}
