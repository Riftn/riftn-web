import '@/components/app/wallet/buy-tokens-dial.css';
import './premium-picker.css';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, Minus } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DhbCoin } from '@/components/app/DhbAmount';
import { useAuth } from '@/contexts/AuthContext';
import { usePremium } from '@/hooks/use-premium';
import { useTokenCheckout } from '@/hooks/use-token-checkout';
import { subscribePremium, type PremiumPlanId } from '@/lib/api/dehub/premium';
import { PREMIUM_PLANS, PREMIUM_RANK } from '@/lib/premium-plans';

const yes = <Check size={18} strokeWidth={2.6} aria-hidden />;

/** The three plans side by side. Tap one to compare it, then get it from the Token balance. */
export function PremiumPicker({ initial, onDone }: { initial?: PremiumPlanId; onDone?: () => void }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { me, onSale, change } = usePremium();
  const [picked, setPicked] = useState<PremiumPlanId | null>(null);
  const paid = me?.paid;
  const plan = picked ?? initial ?? paid?.plan ?? 'extra';
  const facts = PREMIUM_PLANS[plan];
  const rank = PREMIUM_RANK.indexOf(plan);
  const current = paid?.plan === plan && !paid.nextPlan;
  const later = !current && paid?.status === 'active' && rank < PREMIUM_RANK.indexOf(paid.plan);
  const cost = later ? 0 : Number(me?.prices[plan] ?? facts.tokens);
  const { balance, short } = useTokenCheckout(cost, isAuthenticated);
  const upgrade = !later && !current && cost < facts.tokens;
  // Their badge already covers this plan or a bigger one, so say what paying adds.
  const covered = me?.source === 'staking' && !!me.plan && rank <= PREMIUM_RANK.indexOf(me.plan) ? me.plan : null;
  const number = (value: number) => value.toLocaleString(i18n.language);

  const perks: Array<{ label: string; of: (id: PremiumPlanId) => ReactNode }> = [
    { label: t('premiumPlan.rowNoAds', { defaultValue: 'No promoted posts' }), of: () => yes },
    { label: t('premium.markLabel', { defaultValue: 'Blue tick' }), of: () => yes },
    { label: t('premiumPlan.rowAi', { defaultValue: 'AI Tokens a month' }), of: id => number(PREMIUM_PLANS[id].aiTokens) },
    { label: t('premiumPlan.rowPeople', { defaultValue: 'People you can add' }), of: id => PREMIUM_PLANS[id].seats || <Minus size={16} aria-label="0" /> },
    { label: t('premiumPlan.visitors', 'Profile visitors'), of: id => t('premiumPlan.rowDays', { defaultValue: '{{amount}} days', amount: PREMIUM_PLANS[id].visitorDays }) },
    { label: t('premiumPlan.rowBoosts', { defaultValue: 'Boosts every 2 weeks' }), of: id => PREMIUM_PLANS[id].boosts },
  ];

  const note = later && paid
    ? t('premiumPlan.startsLater', { defaultValue: 'You keep your current plan until {{date}}, then this one takes over.', date: new Date(paid.paidUntil).toLocaleDateString(i18n.language) })
    : upgrade
      ? t('premiumPlan.upgradeNote', 'The unused days of your current plan are already taken off. A new month starts today.')
      : [
          covered && !current ? t('premiumPlan.alreadyFree', { defaultValue: 'Your staking badge already gives you {{plan}} free. Paying adds {{amount}} AI Tokens every month.', plan: PREMIUM_PLANS[covered].name, amount: number(facts.aiTokens) }) : '',
          t('premiumPlan.renews', { defaultValue: 'Renews every 30 days at {{amount}} Tokens. Cancel any time.', amount: number(facts.tokens) }),
        ].filter(Boolean).join(' ');

  const confirm = () => {
    if (!isAuthenticated) return openLoginModal();
    if (short) {
      onDone?.();
      return navigate('/app/buy');
    }
    change.mutate(() => subscribePremium(plan), {
      onSuccess: () => {
        toast.success(later ? t('premiumPlan.changeSaved', 'Your plan will change') : t('premiumPlan.welcome', { defaultValue: '{{plan}} is on', plan: facts.name }));
        onDone?.();
      },
    });
  };

  return (
    <div className="token-dial premium-pick" data-premium-pay>
      <div className="premium-pick-grid" style={{ ['--pick' as string]: rank }}>
        <i aria-hidden />
        <div className="premium-pick-head" role="group" aria-label={t('premiumPlan.pick', { defaultValue: 'Pick your Premium' })}>
          <span />
          {PREMIUM_RANK.map(id => (
            <button key={id} type="button" aria-pressed={id === plan} disabled={change.isPending} onClick={() => setPicked(id)}>
              <b>{PREMIUM_PLANS[id].name.replace('Riftn ', '')}</b>
              <strong>{number(PREMIUM_PLANS[id].tokens)}</strong>
              <span className="token-dial-soft">{t('premiumPlan.aMonth', { defaultValue: 'Tokens a month' })}</span>
            </button>
          ))}
        </div>
        {perks.map(row => (
          <div key={row.label} className="premium-pick-row">
            <span>{row.label}</span>
            {PREMIUM_RANK.map(id => <span key={id} data-picked={id === plan || undefined} onClick={() => setPicked(id)}>{row.of(id)}</span>)}
          </div>
        ))}
      </div>
      <div className="premium-pick-left" data-unknown={!isAuthenticated || balance === null || current || later || undefined}>
        <span className="token-dial-soft">{short
          ? t('tokenPacks.have', { defaultValue: 'You have {{amount}}', amount: number(balance ?? 0) })
          : t('premiumPlan.left', { defaultValue: 'Left from your {{amount}}', amount: number(balance ?? 0) })}</span>
        <strong>{short
          ? t('topUp.short', { defaultValue: '{{amount}} Tokens short', amount: number(Math.ceil(cost - (balance ?? 0))) })
          : <>{number(Math.floor((balance ?? 0) - cost))} <DhbCoin /></>}</strong>
      </div>
      <button type="button" className="token-dial-buy" onClick={confirm}
        disabled={!onSale || current || change.isPending || (isAuthenticated && !me)}>
        {change.isPending ? <Loader2 className="mx-auto size-5 animate-spin" aria-hidden />
          : current ? t('premiumPlan.current', 'Your plan')
            : !onSale ? t('premiumPlan.soon', 'Opening soon')
              : short ? t('tokenPacks.title', { defaultValue: 'Buy tokens' })
                : later ? t('premiumPlan.switch', 'Switch plan')
                  : t('premiumPlan.get', { defaultValue: 'Get {{plan}} for {{amount}} Tokens', plan: facts.name.replace('Riftn ', ''), amount: number(cost) })}
      </button>
      <p className="token-dial-foot token-dial-soft">{note}</p>
      <p className="premium-pick-legal">
        <Link to="/docs/terms-of-service">{t('premiumPlan.terms', { defaultValue: 'Terms' })}</Link>
        <Link to="/docs/privacy">{t('premiumPlan.privacy', { defaultValue: 'Privacy' })}</Link>
      </p>
    </div>
  );
}

/** The same picker as a sheet, for anywhere Premium comes up. */
export default function PremiumSheet({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: PremiumPlanId }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent data-wallet-page overlayClassName="z-[120]"
        className="z-[120] block max-h-[92vh] overflow-y-auto border-zinc-800 bg-zinc-950 p-5 sm:max-w-xl">
        <DialogTitle className="mb-3 mt-2 pe-10 text-xl font-bold leading-7 text-white sm:mt-0">{t('premiumPlan.pick', { defaultValue: 'Pick your Premium' })}</DialogTitle>
        <DialogDescription className="sr-only">{t('premium.readyText')}</DialogDescription>
        <PremiumPicker initial={initial} onDone={onClose} />
      </DialogContent>
    </Dialog>
  );
}
