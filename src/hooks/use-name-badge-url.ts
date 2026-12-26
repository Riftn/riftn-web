import { useBadgeVisual, type BadgeVisualInput } from '@/hooks/use-badge-balance';
import { useIsPremium } from '@/hooks/use-premium-status';
import { PREMIUM_TICK_URL } from '@/lib/name-badge-layout';

/** The badge NameBadge would draw for a person, as an address for NameBadgeStill: the blue tick or the animal badge. */
export function useNameBadgeUrl({ address, hidden, ...badge }: BadgeVisualInput & { address?: string | null; hidden?: boolean }): string | null {
  const premium = useIsPremium(address);
  const { url } = useBadgeVisual(badge);
  return premium ? PREMIUM_TICK_URL : hidden ? null : url;
}
