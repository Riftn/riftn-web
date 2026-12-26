import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { TokenPayRows } from '@/components/app/token-entry/TokenPayRows';
import { usePremium } from '@/hooks/use-premium';
import { useTokenCheckout } from '@/hooks/use-token-checkout';
import { subscribePremium, type PremiumPlanId } from '@/lib/api/dehub/premium';
import { PREMIUM_PLANS } from '@/lib/premium-plans';

const RANK: PremiumPlanId[] = ['extra', 'family', 'xl'];

/** Buy a plan from the Token balance, or move to another one. */
export function PremiumPlanDrawer({ plan, onClose }: { plan: PremiumPlanId | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { me, change } = usePremium();
  const paid = me?.paid;
  const later = !!plan && paid?.status === 'active' && RANK.indexOf(plan) < RANK.indexOf(paid.plan);
  const cost = !plan || later ? 0 : Number(me?.prices[plan] ?? PREMIUM_PLANS[plan].tokens);
  const { balance, short } = useTokenCheckout(cost, !!plan);
  const name = plan ? PREMIUM_PLANS[plan].name : '';
  const upgrade = !!plan && !later && cost < PREMIUM_PLANS[plan].tokens;

  // Their badge already covers this plan or a bigger one, so say what paying adds.
  const covered = !!plan && me?.source === 'staking' && !!me.plan && RANK.indexOf(plan) <= RANK.indexOf(me.plan) ? me.plan : null;
  const renews = t('premiumPlan.renewNote', 'Renews every 30 days from your Token balance. Cancel any time.');

  const confirm = () => {
    if (!plan) return;
    if (short) {
      onClose();
      navigate('/app/buy');
      return;
    }
    change.mutate(() => subscribePremium(plan), {
      onSuccess: () => {
        toast.success(later ? t('premiumPlan.changeSaved', 'Your plan will change') : t('premiumPlan.welcome', { defaultValue: '{{plan}} is on', plan: name }));
        onClose();
      },
    });
  };

  return (
    <Drawer open={!!plan} onOpenChange={(open) => { if (!open && !change.isPending) onClose(); }}>
      <DrawerContent column className="bg-zinc-950 border-white/10">
        <DrawerHeader className="pb-2"><DrawerTitle className="text-white">{name}</DrawerTitle></DrawerHeader>
        <div className="space-y-4 px-4 pb-6" data-premium-pay>
          <TokenPayRows
            label={t('subscriptions.youPayNow')}
            cost={cost}
            balance={balance}
            note={short
              ? t('appTokens.errorInsufficient')
              : later && paid
                ? t('premiumPlan.startsLater', { defaultValue: 'You keep your current plan until {{date}}, then this one takes over.', date: new Date(paid.paidUntil).toLocaleDateString(i18n.language) })
                : upgrade
                  ? t('premiumPlan.upgradeNote', 'The unused days of your current plan are already taken off. A new month starts today.')
                  : plan && covered
                    ? `${t('premiumPlan.alreadyFree', { defaultValue: 'Your staking badge already gives you {{plan}} free. Paying adds {{amount}} AI Tokens every month.', plan: PREMIUM_PLANS[covered].name, amount: PREMIUM_PLANS[plan].aiTokens.toLocaleString(i18n.language) })} ${renews}`
                    : renews}
          />
          <Button className="w-full" loading={change.isPending} disabled={!me} onClick={confirm}>
            {short ? t('badgeShowcase.buyTokens') : later ? t('premiumPlan.switch', 'Switch plan') : t('premiumPlan.start', { defaultValue: 'Start {{plan}}', plan: name })}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
