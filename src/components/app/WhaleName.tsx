import { useState, type ReactNode } from 'react';
import { useBadgeVisual } from '@/hooks/use-badge-balance';
import type { BadgeLock } from '@/lib/staking-badges';
import { cn } from '@/lib/utils';
import { NameBadge } from './NameBadge';
import '@/styles/whale.css';

const WHALES = new Set(['Killer Whale', 'Blue Whale', 'Megalodon']);

interface Holder {
  address?: string | null;
  username?: string | null;
  badgeBalance?: number | string | null;
  badgeLock?: BadgeLock | null;
}

/** A person's name in a chat. A whale's catches a soft light now and then. */
export function WhaleName({ address, username, badgeBalance, badgeLock, overLive, children }: Holder & { overLive?: boolean; children: ReactNode }) {
  const { name } = useBadgeVisual({ badgeBalance, badgeLock, username });
  const whale = !!address && !!name && WHALES.has(name);
  return <span className={cn(whale && 'whale-name')} data-over-live={overLive || undefined}>{children}</span>;
}

/** Older than this when it is drawn, somebody's arrival no longer beats. */
const JUST_NOW_MS = 6000;

/** The name in a "joined" line: a whale's is a little bigger and its badge beats twice. */
export function WhaleArrival({ address, username, badgeBalance, badgeLock, at, overLive, children }: Holder & { at: string; overLive?: boolean; children: ReactNode }) {
  const { name } = useBadgeVisual({ badgeBalance, badgeLock, username });
  const [fresh] = useState(() => Date.now() - new Date(at).getTime() < JUST_NOW_MS);
  if (!name || !WHALES.has(name)) return <span className="font-semibold text-white">{children}</span>;
  return (
    <span className="inline-flex items-baseline gap-1.5 text-[14px] font-semibold text-white">
      <span className="whale-name" data-over-live={overLive || undefined}>{children}</span>
      <span className={cn('text-[17px]', fresh && 'whale-beat')} data-whale-badge>
        <NameBadge address={address} badgeBalance={badgeBalance} badgeLock={badgeLock} username={username} />
      </span>
    </span>
  );
}
