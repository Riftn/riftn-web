import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NameBadgePicker } from './NameBadgePicker';
import { PersonName } from '@/components/app/person/PersonName';
import { TokenAmount } from '@/components/app/subscriptions/TokenAmount';
import { usePremium } from '@/hooks/use-premium';
import { addPremiumSeat, cancelPremium, leavePremiumSeat, removePremiumSeat, subscribePremium, type PremiumMe } from '@/lib/api/dehub/premium';
import { PREMIUM_PLANS } from '@/lib/premium-plans';

const SUB = 'text-[13px] leading-snug text-zinc-400';

/** The plan someone is on: when it renews, how to stop it, and who shares it. */
export function PremiumMembership({ me }: { me: PremiumMe & { plan: NonNullable<PremiumMe['plan']> } }) {
  const { t, i18n } = useTranslation();
  const { change } = usePremium();
  const [stopping, setStopping] = useState(false);
  const [who, setWho] = useState('');
  const { paid } = me;
  const busy = change.isPending;
  const until = paid ? new Date(paid.paidUntil).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' }) : '';

  const line = () => {
    if (me.source === 'seat') return <>{t('premiumPlan.fromSeat', 'You are on the plan of')} <PersonName address={me.owner} /></>;
    if (me.source === 'staking') return t('premiumPlan.fromBadge', 'Free with your staking badge.');
    if (paid?.status === 'grace') return t('premiumPlan.grace', 'Your balance is too low to renew. Add Tokens within 3 days to keep it.');
    if (paid?.cancelAtEnd) return t('premiumPlan.endsOn', { defaultValue: 'Ends on {{date}}. You will not be charged again.', date: until });
    if (paid?.nextPlan) return t('premiumPlan.switchesOn', { defaultValue: 'Changes to {{plan}} on {{date}}.', plan: PREMIUM_PLANS[paid.nextPlan].name, date: until });
    return t('premiumPlan.renewsOn', { defaultValue: 'Renews on {{date}} from your Token balance.', date: until });
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (who.trim()) change.mutate(() => addPremiumSeat(who.trim()), { onSuccess: () => setWho('') });
  };

  return (
    <section data-premium-membership className="mx-auto max-w-2xl px-4 pb-8 text-start sm:px-6">
      <div className="space-y-4 rounded-2xl border border-white/10 bg-black/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white">{PREMIUM_PLANS[me.plan].name}</h2>
            <p className={SUB}>{line()}</p>
          </div>
          <TokenAmount value={Number(me.balance)} className="text-sm font-medium text-white" />
        </div>

        {me.source === 'seat' && (
          <Button variant="secondary" loading={busy} onClick={() => change.mutate(leavePremiumSeat)}>{t('premiumPlan.leave', 'Leave this plan')}</Button>
        )}
        {paid && (paid.cancelAtEnd || paid.nextPlan ? (
          <Button loading={busy} onClick={() => change.mutate(() => subscribePremium(paid.plan))}>
            {t('premiumPlan.keep', { defaultValue: 'Keep {{plan}}', plan: PREMIUM_PLANS[paid.plan].name })}
          </Button>
        ) : stopping ? (
          <div className="space-y-3">
            <p className={SUB}>
              {paid.status === 'grace'
                ? t('premiumPlan.stopNow', 'Your perks stop right away.')
                : t('premiumPlan.stopLater', { defaultValue: 'Your perks stay on until {{date}}.', date: until })}
            </p>
            <div className="flex gap-2">
              <Button variant="destructive" loading={busy} onClick={() => change.mutate(cancelPremium, { onSettled: () => setStopping(false) })}>{t('premiumPlan.stopConfirm', 'Yes, cancel')}</Button>
              <Button variant="secondary" disabled={busy} onClick={() => setStopping(false)}>{t('premiumPlan.stopBack', 'Keep it')}</Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" onClick={() => setStopping(true)}>{t('premiumPlan.cancel', 'Cancel plan')}</Button>
        ))}

        <NameBadgePicker className="border-t border-white/10 pt-4" />

        {me.seats.limit > 0 && (
          <div className="space-y-3 border-t border-white/10 pt-4" data-premium-seats>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-white">{t('premiumPlan.people', 'People on your plan')}</h3>
              <span className={`${SUB} tabular-nums`}>{me.seats.people.length} / {me.seats.limit}</span>
            </div>
            {me.seats.people.map((person) => (
              <div key={person.address} className="flex items-center justify-between gap-3 text-sm text-white">
                <span className="min-w-0 truncate"><PersonName address={person.address} person={person} /></span>
                <button type="button" disabled={busy} onClick={() => change.mutate(() => removePremiumSeat(person.address))}
                  aria-label={t('premiumPlan.removePerson', 'Remove')} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 disabled:opacity-45">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            {me.seats.people.length < me.seats.limit && (
              <form onSubmit={add} className="flex gap-2">
                <Input value={who} onChange={(e) => setWho(e.target.value)} placeholder="@username" aria-label="@username" autoCapitalize="none" autoCorrect="off" className="min-w-0 flex-1 text-base" />
                <Button type="submit" loading={busy} disabled={!who.trim()}>{t('premiumPlan.addPerson', 'Add')}</Button>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
