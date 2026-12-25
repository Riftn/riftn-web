import { usePersonLookup } from '@/hooks/use-person-name';
import { hasPersonName, personHandle, personName, shortWallet, type PersonLike } from '@/lib/person-name';

/**
 * Who is selling: their name and @handle, then the wallet as a small line
 * under it. The order's own profile is used when it has one; an order that
 * only carries the wallet is looked up by address (shared, cached lookup).
 */
export function OrderSeller({ address, profile }: { address: string; profile?: PersonLike | null }) {
  const looked = usePersonLookup(address, profile);
  const person = hasPersonName(profile) ? profile : looked;
  const name = person ? personName(person, '') : '';
  const handle = person ? personHandle(person) : '';
  return (
    <span data-order-seller className="block min-w-0">
      {name ? (
        <span className="block truncate text-[12px] font-medium text-zinc-200">
          {name}
          {handle && handle !== name ? <span className="font-normal text-zinc-400"> {handle}</span> : null}
        </span>
      ) : null}
      <span className="block truncate font-mono text-[10.5px] text-zinc-500">{shortWallet(address)}</span>
    </span>
  );
}
