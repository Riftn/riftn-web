import { useQuery } from '@tanstack/react-query';
import { hasPersonName, personName, personHandle, shortWallet, type PersonLike } from '@/lib/person-name';
import { lookupPerson, type LookedUpPerson } from '@/lib/person-lookup';

const EVM = /^0x[0-9a-f]{40}$/i;

/**
 * The account behind `address`, looked up only when `known` carries no name.
 * `undefined` while loading, `null` when no Riftn account has the address.
 */
export function usePersonLookup(address: string | null | undefined, known?: PersonLike | null): LookedUpPerson | undefined {
  const key = (address || '').toLowerCase();
  const needed = EVM.test(key) && !hasPersonName(known);
  const { data } = useQuery({
    queryKey: ['wallet-profile', key],
    queryFn: () => lookupPerson(key),
    enabled: needed,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return needed ? (data as LookedUpPerson | undefined) : undefined;
}

/**
 * A person's name for screens that may only hold their address. Display name,
 * then username; a short address only for a wallet with no Riftn account.
 */
export function usePersonName(address: string | null | undefined, known?: PersonLike | null, fallback?: string): string {
  const looked = usePersonLookup(address, known);
  if (hasPersonName(known)) return personName(known);
  if (looked) return personName(looked, fallback);
  if (looked === null && address) return shortWallet(address);
  return personName(null, fallback);
}

/** "@username" for an address, resolved the same way; a short address only for a wallet with no account. */
export function usePersonHandle(address: string | null | undefined, known?: PersonLike | null): string {
  const looked = usePersonLookup(address, known && personHandle(known) ? known : null);
  const own = personHandle(known);
  if (own) return own;
  if (looked) return personHandle(looked);
  if (looked === null && address) return shortWallet(address);
  return '';
}
