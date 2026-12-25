import { PremiumMark } from '@/components/premium/PremiumMark';
import { BadgeIcon, type BadgeIconProps } from './BadgeIcon';

const WALLET = /^0x[0-9a-f]{40}$/i;

interface NameBadgeProps extends Omit<BadgeIconProps, 'className'> {
  /** The person's wallet: whether they wear the blue tick is asked by wallet. Defaults to `lookupId` or `holder` when that is one. */
  address?: string | null;
  /** They keep their animal badge to themselves. */
  hidden?: boolean;
}

/**
 * The badge after a person's name, on every page: the blue tick or the animal
 * badge, one height, standing on the name's line. Put it straight after the
 * name in an `items-baseline` row, or use BadgedName for both. Nothing else
 * may draw a badge beside a name (see name-badge-guard.test.ts).
 */
export function NameBadge({ address, hidden, ...badge }: NameBadgeProps) {
  const wallet = address || [badge.lookupId, badge.holder].find((id) => id && WALLET.test(id));
  return (
    <PremiumMark address={wallet} artworkSize={badge.artworkSize} cardTarget={badge.cardTarget}>
      {hidden ? null : <BadgeIcon {...badge} holder={badge.holder ?? wallet} className="" />}
    </PremiumMark>
  );
}
