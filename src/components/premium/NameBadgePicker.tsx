import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import Ban from '@/components/ui/cut-icons/blocked';
import { useAuth } from '@/contexts/AuthContext';
import { useBadgeVisual } from '@/hooks/use-badge-balance';
import { usePremium } from '@/hooks/use-premium';
import { preferLiveBalance, useSelfBadge } from '@/hooks/use-self-badge-balance';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { wearPremiumMark } from '@/lib/api/dehub/premium';
import type { PremiumLook } from '@/lib/name-badge-layout';
import { PremiumArt } from './PremiumArt';

const ink = (percent: number) => `color-mix(in srgb, currentColor ${percent}%, transparent)`;

/** One mark by your name: the animal badge (or nothing, without one), the blue tick or the crown. */
export function NameBadgePicker({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { user, walletAddress } = useAuth();
  const client = useQueryClient();
  const { me, change } = usePremium();
  const self = useSelfBadge();
  const tierLabel = useBadgeTierLabel();
  const animal = useBadgeVisual({
    badgeBalance: preferLiveBalance(user?.badgeBalance as number | string | undefined, self.balance),
    username: user?.username,
    badgeLock: self.lock,
  });
  if (!me?.tick) return null;

  const { worn, canPick, crown } = me.tick;
  const now: PremiumLook | null = !worn ? null : crown ? 'crown' : 'tick';
  const pick = (look: PremiumLook | null) => {
    if (look === now || change.isPending) return;
    change.mutate(() => wearPremiumMark(look), {
      onSuccess: () => client.setQueryData(['premium-status', walletAddress?.toLowerCase()], look),
    });
  };
  const option = (look: PremiumLook | null, art: ReactNode, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={now === look}
      disabled={change.isPending}
      onClick={() => pick(look)}
      className="flex min-w-0 flex-1 bg-transparent p-0 text-white transition-transform active:scale-[0.97]"
    >
      {/* Mixed from the ink, so the picked one stands out in every theme. */}
      <span
        className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-center"
        style={{ border: `1px solid ${ink(now === look ? 60 : 12)}`, background: ink(now === look ? 12 : 4) }}
      >
        <span className="flex h-7 w-7 flex-none items-center justify-center">{art}</span>
        <span className="line-clamp-2 w-full text-sm font-semibold leading-[18px]">{label}</span>
      </span>
    </button>
  );

  return (
    <div data-name-badge-picker className={className}>
      <h3 id="name-badge-picker" className="mb-2 text-sm font-semibold text-white">{t('premiumPlan.nameBadge', 'Badge by your name')}</h3>
      <div role="radiogroup" aria-labelledby="name-badge-picker" className="flex gap-2">
        {canPick
          ? option(null, animal.url && <img src={animal.url} alt="" className="h-7 w-7 object-contain" />, animal.name ? tierLabel(animal.name) : t('badgeOrder.nft', 'Holder badge'))
          : option(null, <Ban aria-hidden className="h-6 w-6" />, t('premiumPlan.noMark', 'None'))}
        {option('tick', <PremiumArt look="tick" className="h-6 w-6" />, t('premium.markLabel', 'Blue tick'))}
        {option('crown', <PremiumArt look="crown" className="h-6 w-6" />, t('premium.crownLabel', 'Crown'))}
      </div>
    </div>
  );
}
