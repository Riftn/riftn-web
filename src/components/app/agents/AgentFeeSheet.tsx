import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import PayWithCoinSheet from '@/components/app/credits/PayWithCoinSheet';
import {
  agentFeeKey, feeTokens, feeUsd, payAgentFee, setAgentAutoRenew,
  type AgentFeeMethod, type AgentFeeOverview, type AgentFeeState,
} from '@/lib/agent-fees';
import { cn } from '@/lib/utils';
import dhbCoin from '@/assets/dehub-coin.png';

export const agentFeesQueryKey = (wallet?: string | null) => ['agent-fees', wallet?.toLowerCase()];

export const paidUntilText = (iso: string, locale?: string) =>
  new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

/**
 * Pay one month for an agent. Tokens first; "Pay with other currencies"
 * fills the Studio balance with any coin and the month is paid from that.
 * Nothing here decides whether a payment counted: the API charges, checks and
 * answers the new paid-until date.
 */
export default function AgentFeeSheet({
  open,
  onOpenChange,
  agentName,
  agent,
  overview,
  wallet,
  preview,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentName: string;
  agent: AgentFeeState;
  overview: AgentFeeOverview;
  wallet?: string | null;
  /** State gallery: show the sheet, never pay. */
  preview?: { coinOpen?: boolean; ladderOpen?: boolean; coins?: Parameters<typeof PayWithCoinSheet>[0]['preview'] };
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<AgentFeeMethod | null>(null);
  const [coinOpen, setCoinOpen] = useState(!!preview?.coinOpen);
  const [ladderOpen, setLadderOpen] = useState(!!preview?.ladderOpen);
  const [autoRenew, setAutoRenew] = useState(agent.autoRenew);

  useEffect(() => { if (open) setAutoRenew(agent.autoRenew); }, [open, agent.autoRenew]);

  const { price } = overview;
  const held = overview.tokenBalance ?? 0;
  const tokensOk = overview.tokensEnabled && overview.tokenBalance !== null && held >= price.tokens;
  const studioOk = overview.studioUsd * 100 >= price.usdCents;
  const tierLabel = price.tier ?? t('agents.fee.noBadge', { defaultValue: 'No badge' });

  const pay = async (method: AgentFeeMethod) => {
    if (preview || busy) return;
    setBusy(method);
    try {
      const result = await payAgentFee({ agentId: agent.id, method, key: agentFeeKey() });
      await queryClient.invalidateQueries({ queryKey: agentFeesQueryKey(wallet) });
      await queryClient.invalidateQueries({ queryKey: ['subscription-credits'] });
      await queryClient.invalidateQueries({ queryKey: ['app-tokens'] });
      toast.success(t('agents.fee.paid', {
        defaultValue: '@{{name}} is running until {{date}}',
        name: agentName, date: paidUntilText(result.paidUntil, i18n.language),
      }));
      setCoinOpen(false);
      onOpenChange(false);
    } catch (error) {
      toast.error((error as Error)?.message || t('agents.fee.failed', { defaultValue: 'Payment did not go through.' }));
    } finally {
      setBusy(null);
    }
  };

  const toggleRenew = async (on: boolean) => {
    setAutoRenew(on);
    if (preview) return;
    try {
      const saved = await setAgentAutoRenew(agent.id, on);
      const queryKey = agentFeesQueryKey(wallet);
      // A reopened sheet can read the previous value before a refetch completes.
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<AgentFeeOverview>(queryKey, (current) => current && ({
        ...current,
        agents: current.agents.map((row) =>
          row.id === saved.agentId ? { ...row, autoRenew: saved.autoRenew } : row
        ),
      }));
      setAutoRenew(saved.autoRenew);
      await queryClient.invalidateQueries({ queryKey, exact: true });
    } catch {
      setAutoRenew(!on);
      toast.error(t('agents.fee.renewSaveFailed', { defaultValue: "Couldn't save that. Try again." }));
    }
  };

  const included = [
    t('agents.fee.includedWrites', { defaultValue: 'Up to {{amount}} written posts a day', amount: overview.writesPerDay }),
    t('agents.fee.includedActions', { defaultValue: 'Likes, follows, replies and your connector' }),
  ];

  return (
    <>
      <Dialog open={open && !coinOpen} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
        <DialogContent
          data-glass-menu
          data-agent-fee-sheet
          className="max-w-md gap-0 border border-white/10 bg-zinc-950/80 p-4 backdrop-blur-[28px] sm:p-5"
        >
          <DialogTitle className="text-[19px] font-extrabold text-white">
            {agent.active
              ? t('agents.fee.renewTitle', { defaultValue: 'Keep @{{name}} running', name: agentName })
              : t('agents.fee.title', { defaultValue: 'Run @{{name}}', name: agentName })}
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-zinc-400">
            {agent.active && agent.paidUntil
              ? t('agents.fee.paidUntil', { defaultValue: 'Paid until {{date}}. Another payment adds {{days}} days.', date: paidUntilText(agent.paidUntil, i18n.language), days: overview.days })
              : t('agents.fee.subtitle', { defaultValue: 'One payment keeps it running for {{days}} days.', days: overview.days })}
          </DialogDescription>

          <div className="mt-4 flex items-center gap-2">
            <img src={dhbCoin} alt="" className="h-7 w-7" />
            <span className="text-[30px] font-extrabold leading-none tracking-tight text-white tabular-nums">{feeTokens(price.tokens)}</span>
            <span className="text-[13px] text-zinc-400">
              {t('agents.fee.perMonth', { defaultValue: 'tokens · ≈ ${{usd}} a month', usd: feeUsd(price.usdCents) })}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLadderOpen((value) => !value)}
            aria-expanded={ladderOpen}
            className="mt-2 flex items-center gap-1 self-start text-[12px] font-semibold text-zinc-300 [@media(hover:hover)]:hover:text-white"
          >
            {t('agents.fee.tierPrice', { defaultValue: '{{tier}} price · bigger badges pay less', tier: tierLabel })}
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-200', ladderOpen && 'rotate-180')} />
          </button>

          {ladderOpen && (
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 rounded-[12px] border border-white/10 bg-white/[0.04] p-2.5">
              {overview.ladder.map((row) => {
                const mine = row.tier === price.tier;
                return (
                  <div key={row.tier ?? 'none'} className={cn('flex items-center justify-between rounded-[8px] px-1.5 py-1 text-[12px]', mine ? 'bg-white/[0.12] font-bold text-white' : 'text-zinc-300')}>
                    <span className="truncate">{row.tier ?? t('agents.fee.noBadge', { defaultValue: 'No badge' })}</span>
                    <span className="tabular-nums">{feeTokens(row.tokens)}</span>
                  </div>
                );
              })}
            </div>
          )}

          <ul className="mt-4 flex flex-col gap-1.5">
            {included.map((line) => (
              <li key={line} className="flex items-center gap-2 text-[13px] text-zinc-200">
                <Check className="h-3.5 w-3.5 shrink-0 text-white" strokeWidth={3} />
                {line}
              </li>
            ))}
          </ul>

          <label className="mt-3 flex items-center justify-between gap-3 rounded-[12px] border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <span className="text-[13px] font-semibold text-white">
              {t('agents.fee.autoRenew', { defaultValue: 'Renew each month automatically' })}
            </span>
            <Switch checked={autoRenew} onCheckedChange={toggleRenew} />
          </label>

          {overview.tokensEnabled && overview.tokenBalance !== null && (
            <p className="mt-3 text-[12px] text-zinc-400">
              {t('agents.fee.balance', { defaultValue: 'You hold {{amount}} tokens', amount: feeTokens(held) })}
            </p>
          )}

          <button
            type="button"
            onClick={() => (tokensOk ? pay('tokens') : setCoinOpen(true))}
            disabled={!!busy}
            className="mt-3 flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-white text-[15px] font-extrabold text-black transition-[opacity,transform] active:scale-[0.97] disabled:opacity-50"
          >
            {busy === 'tokens' && <Loader2 className="h-4 w-4 animate-spin" />}
            {tokensOk
              ? t('agents.fee.payTokens', { defaultValue: 'Pay {{amount}} tokens', amount: feeTokens(price.tokens) })
              : t('agents.fee.otherCurrencies', { defaultValue: 'Pay with other currencies' })}
          </button>

          {studioOk && (
            <button
              type="button"
              onClick={() => pay('studio')}
              disabled={!!busy}
              className="mt-2 flex h-[44px] items-center justify-center gap-2 rounded-[12px] border border-white/10 bg-white/[0.06] text-[14px] font-bold text-white transition-[opacity,transform] active:scale-[0.97] disabled:opacity-50 [@media(hover:hover)]:hover:bg-white/[0.1]"
            >
              {busy === 'studio' && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('agents.fee.payStudio', { defaultValue: 'Pay ${{usd}} from Studio balance', usd: feeUsd(price.usdCents) })}
            </button>
          )}

          {tokensOk ? (
            <button
              type="button"
              onClick={() => setCoinOpen(true)}
              disabled={!!busy}
              className="mt-2 h-[40px] text-[13px] font-semibold text-zinc-300 disabled:opacity-50 [@media(hover:hover)]:hover:text-white"
            >
              {t('agents.fee.otherCurrencies', { defaultValue: 'Pay with other currencies' })}
            </button>
          ) : (
            overview.tokensEnabled && (
              <p className="mt-2 text-center text-[12px] text-zinc-400">
                {t('agents.fee.notEnough', { defaultValue: 'Not enough tokens. Any coin works instead.' })}
              </p>
            )
          )}
        </DialogContent>
      </Dialog>

      <PayWithCoinSheet
        open={open && coinOpen}
        onOpenChange={(next) => { if (!next) setCoinOpen(false); }}
        costDhb={price.tokens}
        walletDhb={held}
        onFunded={() => pay('studio')}
        title={t('agents.fee.otherCurrencies', { defaultValue: 'Pay with other currencies' })}
        subtitle={t('agents.fee.coinSubtitle', { defaultValue: '{{amount}} tokens is ≈ ${{usd}}. Pay the same with any coin.', amount: feeTokens(price.tokens), usd: feeUsd(price.usdCents) })}
        actionLabel={(symbol) => t('agents.fee.coinAction', { defaultValue: 'Pay with {{symbol}} and start', symbol })}
        preview={preview ? (preview.coins ?? { coins: [], balances: {} }) : undefined}
      />
    </>
  );
}
