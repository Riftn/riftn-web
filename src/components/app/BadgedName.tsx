/**
 * BadgedName — a display name with its staking badge inline beside it.
 *
 * Every badge, the verified mark included, has one height and stands on the
 * name's baseline.
 *
 * Pass `badgeBalance` when the payload carries one (feed cards), or `lookupId`
 * — a username or wallet address — when it does not (stage hosts, community
 * owners, advertisers).
 */

import { cn } from '@/lib/utils';
import { VerifiedBadge } from './VerifiedBadge';
import { NameBadge } from './NameBadge';
import type { BadgeLock } from '@/lib/staking-badges';

interface BadgedNameProps {
  /** The name text. */
  children: React.ReactNode;
  verified?: boolean;
  badgeBalance?: number | string | null;
  /** Username or address to resolve the balance from, when none was passed. */
  lookupId?: string | null;
  /** The person's wallet address, for the Premium tick. Defaults to `lookupId`. */
  address?: string | null;
  /** Username for the badge override table. */
  username?: string | null;
  /**
   * The holder's grandfathered tier, when the payload carries one. Pass it
   * alongside `badgeBalance` — a provided balance skips the account lookup, so
   * without this the badge falls back to the live ladder for that name.
   */
  badgeLock?: BadgeLock | null;
  /** Classes for the name itself (font, colour, truncation). */
  className?: string;
  /** Classes for the wrapper (layout, max-width). */
  wrapperClassName?: string;
}

export function BadgedName({
  children,
  verified,
  badgeBalance,
  lookupId,
  address,
  username,
  badgeLock,
  className,
  wrapperClassName,
}: BadgedNameProps) {
  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-1 shrink min-w-0 max-w-full',
        wrapperClassName,
      )}
    >
      {/* min-w-0 so the name can shrink below its content width and actually
          ellipsise — a flex child defaults to min-width:auto and would not. */}
      <span className={cn('truncate min-w-0', className)}>{children}</span>
      <NameBadge address={address} badgeBalance={badgeBalance} lookupId={lookupId} username={username} badgeLock={badgeLock} />
      {verified && <VerifiedBadge />}
    </span>
  );
}

export default BadgedName;
