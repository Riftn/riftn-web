import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useBadgeVisual } from '@/hooks/use-badge-balance';
import { usePremium } from '@/hooks/use-premium';
import { preferLiveBalance, useSelfBadge } from '@/hooks/use-self-badge-balance';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { wearBlueTick } from '@/lib/api/dehub/premium';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { PremiumTick } from './PremiumMark';

const ink = (percent: number) => `color-mix(in srgb, currentColor ${percent}%, transparent)`;

/** The animal badge or the blue tick by your name. Without an animal badge, a switch for the tick alone. */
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

  const { worn, canPick } = me.tick;
  const pick = (on: boolean) => {
    if (on === worn || change.isPending) return;
    change.mutate(() => wearBlueTick(on), {
      onSuccess: () => client.setQueryData(['premium-status', walletAddress?.toLowerCase()], on),
    });
  };
  if (!canPick) {
    return (
      <label data-name-badge-picker className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 text-white', className)}>
        <PremiumTick className="h-6 w-6 flex-none" />
        <span className="min-w-0 flex-1 text-sm font-semibold">{t('premium.markLabel', 'Blue tick')}</span>
        <Switch checked={worn} disabled={change.isPending} onCheckedChange={pick} aria-label={t('premium.markLabel', 'Blue tick')} />
      </label>
    );
  }
  const option = (on: boolean, art: ReactNode, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={worn === on}
      disabled={change.isPending}
      onClick={() => pick(on)}
      className="flex min-w-0 flex-1 bg-transparent p-0 text-left text-white transition-transform active:scale-[0.97]"
    >
      {/* Mixed from the ink, so the picked one stands out in every theme. */}
      <span
        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 py-1.5"
        style={{ border: `1px solid ${ink(worn === on ? 60 : 12)}`, background: ink(worn === on ? 12 : 4) }}
      >
        <span className="flex h-7 w-7 flex-none items-center justify-center">{art}</span>
        <span className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-[18px]">{label}</span>
      </span>
    </button>
  );

  return (
    <div data-name-badge-picker className={className}>
      <h3 id="name-badge-picker" className="mb-2 text-sm font-semibold text-white">{t('premiumPlan.nameBadge', 'Badge by your name')}</h3>
      <div role="radiogroup" aria-labelledby="name-badge-picker" className="flex gap-2">
        {option(false, animal.url && <img src={animal.url} alt="" className="h-7 w-7 object-contain" />, animal.name ? tierLabel(animal.name) : t('badgeOrder.nft', 'Holder badge'))}
        {option(true, <PremiumTick className="h-6 w-6" />, t('premium.markLabel', 'Blue tick'))}
      </div>
    </div>
  );
}
