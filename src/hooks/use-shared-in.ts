import { useEffect, useRef } from 'react';
import { onShareHandedOver, takeShareFor, type SharedIn } from '@/lib/shared-in';

/** Gives a composer what was shared to its chat from another app, once. */
export function useSharedIn(key: string | null | undefined, take: (share: SharedIn) => void): void {
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => {
    if (!key) return;
    const look = () => {
      const share = takeShareFor(key);
      if (share) latest.current(share);
    };
    look();
    return onShareHandedOver(look);
  }, [key]);
}
