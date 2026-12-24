import './crypto-token-buy.css';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DhbCoin } from '@/components/app/DhbAmount';
import { useAuth } from '@/contexts/AuthContext';
import { useBadgeScale } from '@/hooks/use-badge-scale';
import { useSelfBadge } from '@/hooks/use-self-badge-balance';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { badgeImage, badgeThresholds, getBadgeStanding } from '@/lib/staking-badges';
import { NearIntentBuy } from '@/components/app/NearIntentBuy';
import { useAppTokens, useAppTokensConfig } from '@/hooks/use-app-tokens';
import { formatCount } from '@/lib/format-count';

/**
 * Buying Riftn Tokens with crypto on the web. Any coin the crypto checkout
 * accepts; a settled payment is added to the Token balance (1,000 Tokens per
 * US$1) and nothing is sent on chain. Never inside the apps, which sell
 * Tokens through the App Store and Google Play only.
 */

export const CRYPTO_TOKEN_PACKS = [1_000, 5_000, 10_000, 25_000, 50_000, 100_000] as const;
const usd = (tokens: number) => `$${(tokens / 1000).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const inAppWebView = () => typeof window !== 'undefined' && 'ReactNativeWebView' in window;

/** Whether the server sells Tokens for crypto right now, and this is not the app. */
export function useCryptoTopupEnabled(enabled = true): boolean {
  return useAppTokensConfig(enabled).data?.cryptoTopup === true && !inAppWebView();
}

/** Like useCryptoTopupEnabled, but 'loading' until the server answers. */
export function useCryptoTopupState(enabled = true): 'loading' | 'on' | 'off' {
  const config = useAppTokensConfig(enabled);
  if (inAppWebView()) return 'off';
  if (config.data?.cryptoTopup === true) return 'on';
  return config.isPending ? 'loading' : 'off';
}

export function CryptoTokenBuy({ onDelivered, active = true }: { onDelivered?: () => void; active?: boolean }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number>(CRYPTO_TOKEN_PACKS[1]);

  const { data } = useAppTokens(active);
  return (
    <NearIntentBuy tokensToReceive={picked} active={active} deliverAs="app_tokens" onDelivered={onDelivered}
      renderPacks={locked => (
        <div className="space-y-7 text-white" style={{ containerType: 'inline-size' }}>
          {data && <BadgePreview owned={Number(data.balance) + Number(data.staked || 0)} pack={picked} />}
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{t('tokenPacks.choose', { defaultValue: 'Choose a pack' })}</h2>
              {data && <span className="flex items-center gap-1.5 text-sm text-zinc-400">
                <DhbCoin />{t('tokenPacks.owned', { defaultValue: '{{amount}} owned', amount: Number(data.balance).toLocaleString() })}
              </span>}
            </div>
            <div className="token-pack-options mt-3 grid grid-cols-3 gap-2" role="group" aria-label={t('bankTopup.title')}>
              {CRYPTO_TOKEN_PACKS.map(tokens => (
                <button key={tokens} type="button" disabled={locked} aria-pressed={picked === tokens}
                  onClick={() => setPicked(tokens)}
                  className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-[10px] border border-white/15 text-zinc-400 hover:text-white aria-pressed:text-white token-pack-option">
                  <span className="flex items-center gap-1.5 font-semibold tabular-nums">{tokens.toLocaleString()}<DhbCoin /></span>
                  <span className={picked === tokens ? 'text-sm token-gold' : 'text-sm'}>{usd(tokens)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    />
  );
}

function BadgePreview({ owned, pack }: { owned: number; pack: number }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const { user } = useAuth();
  const { lock } = useSelfBadge();
  const label = useBadgeTierLabel();
  const scale = useBadgeScale();
  const ladder = badgeThresholds(scale);
  const preview = getBadgeStanding(owned + pack, { scale, lock, username: user?.username });
  const start = Math.max(0, Math.min(preview.index - 1, ladder.length - 4));
  const visible = expanded ? ladder : ladder.slice(start, start + 4);
  const next = preview.nextTier;
  const fill = Math.max(0, Math.min(1, (preview.index - start + preview.progress) / 3));
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{t('tokenPacks.progress', { defaultValue: 'Badge progress' })}</h2>
        <button type="button" className="py-2 text-sm text-zinc-400" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? t('tokenPacks.less', { defaultValue: 'Show less' }) : t('tokenPacks.all', { defaultValue: 'All {{count}} tiers ›', count: ladder.length })}
        </button>
      </div>
      <div className="flex items-center gap-3" aria-live="polite">
        <img src={preview.imageUrl || badgeImage(ladder[0].name) || undefined} alt="" className={preview.tier ? 'size-14 object-contain' : 'size-14 object-contain opacity-40'} />
        <div>
          <div className="text-sm text-zinc-400">{t('tokenPacks.with', { defaultValue: 'With this pack' })}</div>
          <strong className="text-xl">{preview.tier ? label(preview.tier) : t('tokenPacks.none', { defaultValue: 'No badge yet' })}</strong>
        </div>
      </div>
      {!preview.tier && <div className="h-1 overflow-hidden rounded-full bg-white/20">
        <div className="h-full token-gold-fill" style={{ width: `${preview.progress * 100}%` }} />
      </div>}
      <ol className="relative grid grid-cols-4 gap-y-4">
        {!expanded && preview.tier && <li aria-hidden className="absolute inset-x-[12.5%] top-[45px] h-0.5 bg-white/20">
          <div className="h-full token-gold-fill" style={{ width: `${fill * 100}%` }} />
        </li>}
        {visible.map((tier, i) => {
          const reached = (expanded ? i : start + i) <= preview.index;
          return <li key={tier.name} className="relative flex flex-col items-center gap-1 text-center text-xs">
            <img src={badgeImage(tier.name) || undefined} alt="" className="size-9 object-contain" />
            <span className={reached ? 'size-3 rounded-full border-2 border-black token-gold-fill' : 'size-3 rounded-full border-2 border-black bg-zinc-600'} />
            <span className="text-balance">{label(tier.name)}</span>
            <span className={reached ? 'mt-auto token-gold' : 'mt-auto text-zinc-400'} title={tier.min.toLocaleString()}>{formatCount(tier.min)}</span>
          </li>;
        })}
      </ol>
      <p className="text-center text-sm">{next
        ? t('tokenPacks.remaining', { defaultValue: '{{amount}} more Tokens for {{tier}}', amount: Math.ceil(preview.remaining).toLocaleString(), tier: label(next) })
        : t('tokenPacks.top', { defaultValue: 'Top tier reached' })}</p>
    </section>
  );
}

export function CryptoTokenBuyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-wallet-page className="bg-zinc-950 border-zinc-800 max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-white">{t('cryptoTopup.title')}</DialogTitle>
        </DialogHeader>
        {open && <CryptoTokenBuy active={open} />}
      </DialogContent>
    </Dialog>
  );
}
