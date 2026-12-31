/**
 * Settings → Account Security → Linked wallets.
 *
 * Wallets kept somewhere else that share the account's Token balance: each one
 * shows and spends the same total. Only the person sees which wallets.
 */
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Loader2, Wallet } from 'lucide-react';
import { toast } from 'sonner';

import { BadgeIcon } from '@/components/app/BadgeIcon';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { SettingsButton, SettingsRow } from '@/components/app/settings/SettingsRow';
import { AuthContext } from '@/contexts/AuthContext';
import { useBadgeScale } from '@/hooks/use-badge-scale';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { addLinkedWallet, getLinkedWallets, removeLinkedWallet, type LinkedWallet, type LinkedWallets } from '@/lib/api/dehub/linked-wallets';
import { formatCount } from '@/lib/format-count';
import { getBadgeStanding } from '@/lib/staking-badges';
import { forgetWalletConnect } from '@/lib/wallet/cold-wallet';
import { OutsideWalletProof, quietClass, shortAddress, useProblemText } from './OutsideWallet';
import { shortDay } from '@/lib/short-date';

type Step = 'home' | 'link' | 'unlink';
export interface LinkedWalletsPreview { step: Step; data: LinkedWallets }

const QUERY_KEY = 'linked-wallets';

function Line({ name, note, amount, off, onClick }: { name: ReactNode; note: string; amount: number; off?: boolean; onClick?: () => void }) {
  const inside = (
    <>
      <Wallet className="size-5 shrink-0 text-white" />
      <span className="min-w-0 flex-1 text-start">
        <span className="block truncate text-sm font-medium text-white">{name}</span>
        <span className="block text-xs leading-[18px] text-white/70">{note}</span>
      </span>
      <span className={`text-sm font-medium tabular-nums ${off ? 'text-white/60' : 'text-white'}`}>{formatCount(amount)}</span>
      {onClick ? <ChevronRight className="size-4 shrink-0 text-white/50 rtl:rotate-180" /> : <span className="size-4 shrink-0" />}
    </>
  );
  if (!onClick) return <div className="flex items-center gap-3 py-3">{inside}</div>;
  return <button type="button" onClick={onClick} className="flex w-full items-center gap-3 border-t border-white/10 py-3">{inside}</button>;
}

export function LinkedWalletsSettings({ preview }: { preview?: LinkedWalletsPreview } = {}) {
  const { t } = useTranslation();
  const problem = useProblemText();
  const tierLabel = useBadgeTierLabel();
  const scale = useBadgeScale();
  const queryClient = useQueryClient();
  // useContext, not useAuth: the state gallery renders this with no AuthProvider.
  const account = useContext(AuthContext)?.walletAddress ?? null;
  const loaded = useQuery({ queryKey: [QUERY_KEY, account], queryFn: getLinkedWallets, enabled: !!account && !preview, staleTime: 30_000 });
  const data = preview?.data ?? loaded.data;

  const [open, setOpen] = useState(!!preview);
  const [step, setStep] = useState<Step>(preview?.step ?? 'home');
  const [picked, setPicked] = useState<LinkedWallet | null>(preview?.data.wallets[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!open) void forgetWalletConnect(); }, [open]);

  const balance = data?.balance ?? data?.total ?? 0;
  const go = (next: Step) => { setStep(next); setError(''); };
  const keep = (next: LinkedWallets) => {
    queryClient.setQueryData([QUERY_KEY, account], next);
    void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    void queryClient.invalidateQueries({ queryKey: ['app-tokens'] });
  };
  const act = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (err) { setError(problem(err)); } finally { setBusy(false); }
  };
  const added = (next: LinkedWallets) => {
    keep(next);
    toast.success(t('linkedWallets.sharedAdded', 'Wallet linked. It shares your balance now'));
    go('home');
  };

  const note = (row: LinkedWallet) => row.shared ? t('linkedWallets.shares', 'Shares this balance') : ({
    counting: t('linkedWallets.counting', 'Counting since {{date}}', { date: shortDay(row.countsFrom) }),
    waiting: t('linkedWallets.waiting', 'Counts from {{date}}', { date: shortDay(row.countsFrom) }),
    has_account: t('linkedWallets.hasAccount', 'Not counted. It has its own Riftn account'),
    copied: t('linkedWallets.copied', 'Not counted. These tokens are already in Riftn'),
    not_allowed: t('linkedWallets.notAllowed', 'Not counted'),
  })[row.state];

  const spinner = busy ? <Loader2 className="size-4 animate-spin" /> : null;
  const errorLine = error ? <p role="alert" className="text-sm text-red-400">{error}</p> : null;
  const back = <button type="button" disabled={busy} onClick={() => go('home')} className="min-h-11 w-full text-sm text-white/70">{t('common.back', 'Back')}</button>;

  let body: ReactNode = null;
  if (data && step === 'home') {
    const tier = getBadgeStanding(data.total, { scale }).tier;
    const full = data.wallets.length >= data.limit;
    body = (
      <>
        <div className="text-center">
          <p className="text-[34px] font-bold leading-10 text-white">{formatCount(balance)}</p>
          <p className="mt-1 text-[13px] text-white/70">{t('linkedWallets.sharedTotal', 'Tokens, one balance for every linked wallet')}</p>
        </div>
        <div>
          <Line name={t('linkedWallets.own', 'Your Riftn account')} note={t('linkedWallets.holds', 'Holds the balance')} amount={balance} />
          {data.wallets.map(row => (
            <Line key={row.wallet} name={<span dir="ltr">{shortAddress(row.wallet)}</span>} note={note(row)} amount={row.shared ? balance : row.tokens} off={!row.shared} onClick={() => { setPicked(row); go('unlink'); }} />
          ))}
          <div className="flex items-center justify-between gap-4 border-t border-white/10 py-3 text-sm">
            <span className="text-white/70">{t('linkedWallets.badge', 'Your badge')}</span>
            <span className="flex items-center gap-1.5 font-medium text-white">
              {tier ? <>{tierLabel(tier)}<BadgeIcon badgeBalance={data.total} className="size-5 translate-y-[3px]" /></> : t('linkedWallets.noBadge', 'No badge yet')}
            </span>
          </div>
        </div>
        {errorLine}
        {!full && data.coldWallet && (
          <Button type="button" disabled={busy} className={quietClass} onClick={() => void act(async () => added(await addLinkedWallet({ coldWallet: true })))}>
            {spinner}{t('linkedWallets.addCold', 'Add your cold wallet {{address}}', { address: shortAddress(data.coldWallet) })}
          </Button>
        )}
        {!full && (
          <Button type="button" disabled={busy} className={quietClass} onClick={() => go('link')}>
            {data.wallets.length ? t('linkedWallets.another', 'Link another wallet') : t('linkedWallets.first', 'Link a wallet')}
          </Button>
        )}
        <p className="text-[13px] leading-[18px] text-white/70">{t('linkedWallets.sharedRules', 'Spend from any of them and it comes off this balance. Up to {{limit}} wallets, each on one profile.', { limit: data.limit })}</p>
      </>
    );
  } else if (data && step === 'link') {
    body = (
      <>
        <p className="text-sm leading-relaxed text-white/70">{t('linkedWallets.sharedIntro', 'Sign a free message to show the wallet is yours. Its Tokens join this account’s balance, and either can spend them.')}</p>
        <OutsideWalletProof purpose="count" onProof={async proof => added(await addLinkedWallet(proof))} />
        <p className="text-xs text-white/60">{t('linkedWallets.privacy', 'Others see how many wallets you linked, never which ones.')}</p>
        {back}
      </>
    );
  } else if (data && picked) {
    body = (
      <>
        <p dir="ltr" className="break-all rounded-xl border border-white/10 bg-white/[0.06] p-3 font-mono text-xs leading-relaxed text-white">{picked.wallet}</p>
        <p className="text-sm leading-relaxed text-white/70">{t('linkedWallets.sharedUnlink', 'It stops sharing right away, and the Tokens stay in this account. To use it on another profile you’ll wait {{days}} days.', { days: data.cooldownDays })}</p>
        {errorLine}
        <Button type="button" variant="destructive" disabled={busy} className="h-12 w-full" onClick={() => void act(async () => { keep(await removeLinkedWallet(picked.wallet)); go('home'); })}>{spinner}{t('coldWallet.unlink', 'Unlink')}</Button>
        {back}
      </>
    );
  }

  const failed = loaded.isError && !data;
  return (
    <>
      <SettingsRow
        icon={<Wallet />}
        title={t('linkedWallets.title', 'Linked wallets')}
        description={failed ? t('coldWallet.loadFailed', 'Couldn’t load this. Try again.')
          : data?.wallets.length ? t('linkedWallets.sharedRow', '{{amount}} Tokens, shared by your linked wallets', { amount: formatCount(balance) })
          : t('linkedWallets.sharedDesc', 'Share one Token balance with your other wallets.')}
        action={<SettingsButton disabled={!data && !failed} onClick={() => { if (failed) { void loaded.refetch(); return; } go('home'); setOpen(true); }}>
          {failed ? t('coldWallet.retry', 'Retry') : data?.wallets.length ? t('coldWallet.manage', 'Manage') : t('coldWallet.link', 'Link')}
        </SettingsButton>}
      />
      <Drawer open={open} onOpenChange={next => { if (next || !busy) setOpen(next); }}>
        <DrawerContent column glass>
          <DrawerHeader><DrawerTitle className="text-white">{
            step === 'link' ? t('linkedWallets.first', 'Link a wallet') : step === 'unlink' ? t('coldWallet.unlinkTitle', 'Unlink this wallet?') : t('linkedWallets.title', 'Linked wallets')
          }</DrawerTitle></DrawerHeader>
          <div className="space-y-4 overflow-y-auto px-4 pb-8">{body}</div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
