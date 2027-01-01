import { useBadgeVisual, type BadgeVisualInput } from '@/hooks/use-badge-balance';
import { usePremiumLook } from '@/hooks/use-premium-status';
import { premiumMarkUrl } from '@/lib/name-badge-layout';

/** The badge NameBadge would draw for a person, as an address for NameBadgeStill: the Premium mark or the animal badge. */
export function useNameBadgeUrl({ address, hidden, ...badge }: BadgeVisualInput & { address?: string | null; hidden?: boolean }): string | null {
  const premium = usePremiumLook(address);
  const { url } = useBadgeVisual(badge);
  return premium ? premiumMarkUrl(premium) : hidden ? null : url;
}
