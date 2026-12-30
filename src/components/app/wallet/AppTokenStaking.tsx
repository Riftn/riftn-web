import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { refreshFanBadge } from '@/hooks/use-fan-badge';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { APP_TOKENS_QUERY_KEY, APP_TOKEN_STAKING_STATS_KEY, useAppTokens } from '@/hooks/use-app-tokens';
import { useDraftState } from '@/hooks/use-draft-state';
import { cn } from '@/lib/utils';
import {
  moveAppTokenStake, newAppTokenKey, type AppTokenStakeRequest, type AppTokensAccount,
} from '@/lib/api/dehub/app-tokens';

export function AppTokenStaking() {
  const { walletAddress, isAuthenticated, isLoading, openLoginModal, user } = useAuth();
  if (isLoading) return null;
  if (!isAuthenticated || !walletAddress) return <SignInToStake onSignIn={() => openLoginModal({ path: '/stake' })} />;
  return <StakingForm key={walletAddress.toLowerCase()} address={walletAddress.toLowerCase()} unstakeOnly={!!user?.isBanned} />;
}

function SignInToStake({ onSignIn }: { onSignIn: () => void }) {
  const { t } = useTranslation();
  return <Button variant="glass" className="h-12 w-full" onClick={onSignIn}>{t('staking.signInToStake', 'Sign in to stake')}</Button>;
}

/** Exact token amounts with thousands separators. Money keeps every digit. */
function tokens(value: string | number): string {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 6 }) : String(value);
}

/** While a number rolls, show 2 decimals so it stays the same width; at rest, the exact value. */
function rolling(shown: number, exact: string): string {
  return Math.abs(shown - Number(exact)) < 1e-9 ? exact : shown.toFixed(2);
}

/** Rolls a number to its new value instead of jumping. */
function useRolling(target: number, still: boolean): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (still || from.current === target) { from.current = target; setShown(target); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 650);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      setShown(a + (target - a) * e);
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target, still]);
  return shown;
}

type Phase = 'idle' | 'pouring' | 'done' | 'failed';
/** Each theme's own colour where it has one, its control ink otherwise (white on dark, ink on light). */
const POUR = 'color-mix(in srgb, var(--tint-accent, var(--control-ink, #fff)) 34%, transparent)';
const GLOSS = 'linear-gradient(100deg, transparent, color-mix(in srgb, var(--control-ink, #fff) 45%, transparent), transparent)';
const SLOW_MS = 900;
const DONE_MS = 1800;

function StakingForm({ address, unstakeOnly }: { address: string; unstakeOnly: boolean }) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion() ?? false;
  const { data, isPending, isError, refetch } = useAppTokens();
  const queryClient = useQueryClient();
  const [savedPending, setPending] = useDraftState<AppTokenStakeRequest | null>('app-token-stake-request', null);
  const pending = unstakeOnly && savedPending?.direction === 'stake' ? null : savedPending;
  const [direction, setDirection] = useState<AppTokenStakeRequest['direction']>(pending?.direction ?? (unstakeOnly ? 'unstake' : 'stake'));
  const [amount, setAmount] = useState(pending?.amount ?? '');
  const [phase, setPhase] = useState<Phase>(pending ? 'failed' : 'idle');
  const [slow, setSlow] = useState(false);
  const [doneLabel, setDoneLabel] = useState('');
  const [message, setMessage] = useState(pending ? t('staking.unconfirmed', "Couldn't confirm with Riftn. Try again. It won't stake twice.") : '');
  const sending = useRef(false);
  const balance = data?.balance ?? '0';
  const staked = data?.staked ?? '0';
  const max = direction === 'stake' ? balance : staked;
  const valid = !data?.held && /^\d+(\.\d{1,6})?$/.test(amount) && Number(amount) > 0 && Number(amount) <= Number(max);
  const over = /^\d+(\.\d{1,6})?$/.test(amount) && Number(amount) > Number(max);
  const stakeLabel = t('staking.appStake', 'Stake');
  const unstakeLabel = t('staking.appUnstake', 'Unstake');
  const action = direction === 'stake' ? stakeLabel : unstakeLabel;
  const shownBalance = useRolling(Number(balance), reduceMotion);
  const shownStaked = useRolling(Number(staked), reduceMotion);

  useEffect(() => {
    if (phase !== 'done') return;
    const id = window.setTimeout(() => setPhase('idle'), DONE_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current || (!pending && !valid)) return;
    sending.current = true;
    setPhase('pouring');
    setSlow(false);
    setMessage('');
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_MS);
    const request = pending ?? { direction, amount, key: newAppTokenKey() };
    setPending(request);
    const send = () => moveAppTokenStake(request);
    try {
      // One quiet retry with the same key: the server applies a key once.
      const result = await send().catch(async (error: { httpStatus?: number; errorCode?: string }) => {
        const rejected = [400, 402, 403].includes(error?.httpStatus ?? 0) || error?.errorCode === 'KEY_REUSED';
        if (rejected) throw error;
        await new Promise(resolve => window.setTimeout(resolve, 1200));
        return send();
      });
      setPending.complete(request, null);
      setAmount('');
      queryClient.setQueryData<AppTokensAccount>([APP_TOKENS_QUERY_KEY, address], current =>
        current ? { ...current, balance: result.balance, staked: result.staked } : current,
      );
      setDoneLabel(request.direction === 'stake'
        ? t('appTokens.kindStaked', 'Staked')
        : t('appTokens.kindUnstaked', 'Unstaked'));
      setPhase('done');
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY, address] });
      void queryClient.invalidateQueries({ queryKey: [APP_TOKEN_STAKING_STATS_KEY] });
      refreshFanBadge();
    } catch (error) {
      const failure = error as { httpStatus?: number; message?: string; errorCode?: string };
      const rejected = [400, 402, 403].includes(failure.httpStatus ?? 0) || failure.errorCode === 'KEY_REUSED';
      if (rejected) setPending.complete(request, null);
      setMessage(rejected && failure.message
        ? failure.message
        : t('staking.unconfirmed', "Couldn't confirm with Riftn. Try again. It won't stake twice."));
      setPhase(rejected ? 'idle' : 'failed');
      void refetch();
    } finally {
      window.clearTimeout(slowTimer);
      setSlow(false);
      sending.current = false;
    }
  }

  if (isPending && !pending) return <div data-kit-section className="min-h-[22rem] bg-zinc-900 p-4"><PageRowsLoading rows={4} bare /></div>;
  if (isError && !data && !pending) {
    return <Button variant="glass" className="h-12 w-full" onClick={() => void refetch()}>{t('staking.retryBalance', 'Retry loading balances')}</Button>;
  }

  const busy = phase === 'pouring';
  const ready = (!!pending && phase === 'failed') || (valid && phase === 'idle');
  const solid = ready || phase === 'done';
  const fillWidth = phase === 'pouring' ? (reduceMotion ? '100%' : slow ? '88%' : '100%') : phase === 'done' ? '100%' : '0%';
  const fillDuration = phase === 'pouring' ? (slow ? 2400 : 750) : phase === 'done' ? 200 : 380;
  const label = phase === 'done' ? (
    <span key="done" className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Check className="h-5 w-5" strokeWidth={2.6} />{doneLabel}
    </span>
  ) : phase === 'pouring' ? (
    <span key="busy" className={cn('transition-opacity duration-200', slow ? 'opacity-100' : 'opacity-0')}>
      {direction === 'stake' ? t('staking.stakingNow', 'Staking…') : t('staking.unstakingNow', 'Unstaking…')}
    </span>
  ) : <span key="idle">{pending ? t('staking.tryAgain', 'Try again') : action}</span>;

  return (
    <form onSubmit={submit} data-kit-section className="flex flex-col gap-5 bg-zinc-900 p-4 sm:p-6">
      {!unstakeOnly && <p className="text-sm leading-relaxed text-white/80">{t('staking.inAppDescription', 'Stake from your Riftn wallet. Unstake at any time to make your tokens available again.')}</p>}

      <div className="grid grid-cols-2 divide-x divide-white/10">
        <div className="min-w-0 pr-4">
          <p className="text-xs text-white/55">{t('staking.availableTokens', 'Available tokens')}</p>
          <p className="mt-1.5 truncate text-2xl font-bold tabular-nums">{data ? tokens(rolling(shownBalance, balance)) : '—'}</p>
        </div>
        <div className="min-w-0 pl-4">
          <p className="text-xs text-white/55">{t('staking.stakedTokens', 'Staked tokens')}</p>
          <p className={cn('mt-1.5 truncate text-2xl font-bold tabular-nums transition-[text-shadow] duration-700',
            phase === 'done' && !reduceMotion && '[text-shadow:0_0_18px_color-mix(in_srgb,var(--control-ink,#fff)_45%,transparent)]')}>
            {data ? tokens(rolling(shownStaked, staked)) : '—'}
          </p>
        </div>
      </div>

      {!unstakeOnly && <div role="radiogroup" aria-label={t('staking.title', 'Staking')} className="relative grid h-11 grid-cols-2 rounded-xl border border-white/10 bg-white/5 p-1">
        <span aria-hidden data-pill-thumb className={cn('absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg transition-transform duration-300 ease-out motion-reduce:transition-none',
          direction === 'unstake' && 'translate-x-full')}
          style={{ background: 'var(--control-raised, rgba(255,255,255,0.24))', boxShadow: 'var(--control-shadow, none)' }} />
        {(['stake', 'unstake'] as const).map(option => (
          <button key={option} type="button" role="radio" aria-checked={direction === option} disabled={!!pending || busy}
            className="relative z-[1] rounded-lg text-sm font-semibold transition-opacity duration-300 disabled:opacity-60"
            style={{ color: 'var(--control-ink, #fff)', opacity: direction === option ? 1 : 0.6 }}
            onClick={() => { setDirection(option); setAmount(''); setMessage(''); if (phase === 'done') setPhase('idle'); }}>
            {option === 'stake' ? stakeLabel : unstakeLabel}
          </button>
        ))}
      </div>}

      <div className="flex flex-col gap-3">
        <div className="relative">
          <Input className="h-12 rounded-xl border-white/10 bg-white/5 pr-20 text-base text-white placeholder:text-white/40"
            aria-label={t('appTokens.amount')} placeholder={t('appTokens.amount')}
            inputMode="decimal" value={amount} disabled={!!pending || busy} maxLength={24} aria-invalid={over || undefined}
            onChange={event => { setAmount(event.target.value.replace(',', '.')); if (phase === 'done') setPhase('idle'); }} />
          <button type="button" disabled={!!pending || busy || !data} onClick={() => setAmount(max)}
            className="absolute inset-y-1.5 right-1.5 rounded-lg border border-white/10 bg-white/5 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-50">
            {t('staking.max')}
          </button>
        </div>
        {over && <p className="px-1 text-xs text-white/60">{t('staking.overBalance', 'That is more than you have.')}</p>}

        <button type="submit" data-confirm-button disabled={!ready} aria-busy={busy}
          className={cn('relative h-12 overflow-hidden rounded-xl border border-white/20 bg-white/10 text-base font-bold text-white transition-[transform,opacity] duration-200 active:scale-[0.98] motion-reduce:active:scale-100',
            !solid && phase !== 'pouring' && 'opacity-50')}>
          {/* The pour: the theme colour fills the button from the left while the stake is on its way. */}
          <span aria-hidden className="absolute inset-y-0 left-0"
            style={{ width: fillWidth, transition: `width ${fillDuration}ms cubic-bezier(.65,0,.35,1)`, background: POUR }} />
          {phase === 'done' && !reduceMotion && (
            <span aria-hidden className="stake-gloss absolute inset-y-[-20%] left-0 w-16" style={{ background: GLOSS }} />
          )}
          <span className="relative flex items-center justify-center gap-2">{label}</span>
        </button>
      </div>

      {data?.held && !message && <p className="-mt-1 px-1 text-sm leading-relaxed text-white/75">{t('banned.held')}</p>}
      {message && (
        <p role="status" className="-mt-1 px-1 text-sm leading-relaxed text-white/75 animate-in fade-in slide-in-from-top-1 duration-300">{message}</p>
      )}
    </form>
  );
}
