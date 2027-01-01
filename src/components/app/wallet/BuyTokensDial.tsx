import './buy-tokens-dial.css';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { DhbCoin } from '@/components/app/DhbAmount';
import { useAuth } from '@/contexts/AuthContext';
import { useBadgeScale } from '@/hooks/use-badge-scale';
import { useSelfBadge } from '@/hooks/use-self-badge-balance';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { badgeImage, badgeThresholds, getBadgeStanding } from '@/lib/staking-badges';
import { getImageCostUsd, IMAGE_MODELS } from '@/constants/image-models.constants';
import { getVideoCostUsd, VIDEO_MODELS } from '@/constants/video-models.constants';
import { formatCount } from '@/lib/format-count';
import { pictureArt, videoArt } from './dialArt';
import dehubCoin from '@/assets/dehub-coin.png';

const TOKENS_PER_USD = 1000;
const video = VIDEO_MODELS['veo-3.1-fast'];
const picture = IMAGE_MODELS['nano-banana-pro'];
const priceOf = (usd: number) => Math.round(usd * TOKENS_PER_USD);

/** What a pack makes. A pack too small for a full clip is counted in short ones. */
export function packMakes(tokens: number) {
  const long = video.maxDuration ?? 8;
  const seconds = tokens >= priceOf(getVideoCostUsd(video, long)) ? long : video.minDuration ?? 4;
  return {
    seconds,
    videos: Math.floor(tokens / priceOf(getVideoCostUsd(video, seconds))),
    pictures: Math.floor(tokens / priceOf(getImageCostUsd(picture))),
  };
}

type Props = {
  packs: readonly number[];
  value: number;
  onChange: (tokens: number) => void;
  /** Tokens held today, spendable and staked. Undefined until known. */
  owned?: number;
  /** Spendable balance for the "You have" line. */
  balance?: number;
  price: string;
  payLabel: string;
  onPayWith: () => void;
  onBuy: () => void;
};

/**
 * One slider for every pack. The badge a pack unlocks sits on its stop, so the
 * buyer sees what they would wear before paying. Holders already past the
 * largest pack get a bar to their next badge instead.
 */
export function BuyTokensDial({ packs, value, onChange, owned, balance, price, payLabel, onPayWith, onBuy }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { lock } = useSelfBadge();
  const label = useBadgeTierLabel();
  const scale = useBadgeScale();
  const ladder = badgeThresholds(scale);
  const known = owned !== undefined;
  const held = owned ?? 0;
  const standing = (tokens: number) => getBadgeStanding(tokens, { scale, lock, username: user?.username });
  const now = standing(held);
  const after = standing(held + value);
  const picked = Math.max(0, packs.indexOf(value));
  const large = held >= packs[packs.length - 1];
  const next = after.nextTier;
  const amount = (tokens: number) => Math.ceil(tokens).toLocaleString();
  const unlocks = packs.map((pack, i) => {
    const here = standing(held + pack);
    return here.index > standing(i ? held + packs[i - 1] : held).index ? here : null;
  });
  const more = next && t('tokenPacks.next', { defaultValue: '{{amount}} more for {{tier}}', amount: amount(after.remaining), tier: label(next) });
  const title = !after.tier
    ? t('tokenPacks.moreForBadge', { defaultValue: '{{amount}} more for the {{tier}} badge', amount: amount(after.remaining), tier: label(ladder[0].name) })
    : after.tier === now.tier
      ? t('tokenPacks.keep', { defaultValue: 'You keep {{tier}}', tier: label(after.tier) })
      : t('tokenPacks.get', { defaultValue: 'You get the {{tier}} badge', tier: label(after.tier) });
  const makes = packMakes(value);
  const at = `${(picked / (packs.length - 1)) * 100}%`;
  return (
    <div className="token-dial" data-token-dial>
      <p className="token-dial-soft" data-unknown={balance === undefined || undefined}>
        {t('tokenPacks.have', { defaultValue: 'You have {{amount}}', amount: (balance ?? 0).toLocaleString() })} <DhbCoin />
      </p>
      <div className="token-dial-amount" aria-live="polite">
        <img src={dehubCoin} alt="" />{value.toLocaleString()}
      </div>
      {large && <div className="token-dial-bar">
        <img src={after.imageUrl || undefined} alt="" />
        <div><i style={{ width: `${after.progress * 100}%` }} /></div>
        {next && <img src={badgeImage(next) || undefined} alt="" data-off />}
      </div>}
      <div className="token-dial-track" data-no-swipe data-vaul-no-drag data-drawer-pull>
        {!large && <div className="token-dial-badges" aria-hidden data-unknown={!known || undefined}>
          {unlocks.map((badge, i) => badge && <img key={packs[i]} src={badge.imageUrl || undefined} alt=""
            style={{ insetInlineStart: `${i * 100 / (packs.length - 1)}%` }}
            data-off={i > picked || undefined} data-picked={i === picked || undefined} />)}
        </div>}
        <input data-drawer-pull type="range" min={0} max={packs.length - 1} step={1} value={picked}
          onChange={event => onChange(packs[Number(event.target.value)])}
          aria-label={t('tokenPacks.choose', { defaultValue: 'Choose a pack' })}
          aria-valuetext={`${value.toLocaleString()} Tokens`} />
        <div className="token-dial-rail" aria-hidden>
          <i style={{ width: at }} />
          {packs.map((pack, i) => <b key={pack} data-on={i <= picked || undefined} style={{ insetInlineStart: `${i * 100 / (packs.length - 1)}%` }} />)}
          <span style={{ insetInlineStart: at }} />
        </div>
        <div className="token-dial-stops" aria-hidden>
          {packs.map((pack, i) => <span key={pack} data-picked={i === picked || undefined}
            style={{ insetInlineStart: `${i * 100 / (packs.length - 1)}%` }}>{formatCount(pack)}</span>)}
        </div>
      </div>
      <div className="token-dial-line" aria-live="polite" data-unknown={!known || undefined}>
        <strong>{title}</strong>
        <span className="token-dial-soft">{!after.tier ? t('tokenPacks.first', { defaultValue: 'Your first badge' }) :
          more || t('tokenPacks.top', { defaultValue: 'Top tier reached' })}</span>
      </div>
      <div className="token-dial-makes">
        <p className="token-dial-soft">{t('tokenPacks.enough', { defaultValue: 'Enough for one of these' })}</p>
        <div><img src={videoArt} alt="" />
          <strong>{t('tokenPacks.videos', { defaultValue: '{{amount}} videos', defaultValue_one: '{{amount}} video', count: makes.videos, amount: makes.videos.toLocaleString() })}</strong>
          <span className="token-dial-soft">{t('tokenPacks.clip', { defaultValue: '{{model}}, {{seconds}} seconds', model: video.name, seconds: makes.seconds })}</span></div>
        <div><img src={pictureArt} alt="" />
          <strong>{t('tokenPacks.pictures', { defaultValue: '{{amount}} pictures', defaultValue_one: '{{amount}} picture', count: makes.pictures, amount: makes.pictures.toLocaleString() })}</strong>
          <span className="token-dial-soft">{picture.name}</span></div>
      </div>
      <button type="button" className="token-dial-pay" onClick={onPayWith}>
        <span className="token-dial-soft">{t('tokenPacks.payWith', { defaultValue: 'Pay with' })}</span>
        <strong>{payLabel}<ChevronRight size={16} className="rtl:rotate-180" aria-hidden /></strong>
      </button>
      <button type="button" className="token-dial-buy" onClick={onBuy}>
        {t('tokenPacks.buy', { defaultValue: 'Buy {{amount}} tokens for {{price}}', amount: value.toLocaleString(), price })}
      </button>
      <p className="token-dial-foot token-dial-soft">{known && after.tier && !after.grandfathered
        ? t('tokenPacks.wear', { defaultValue: 'You wear the badge while you hold {{amount}} tokens.', amount: after.currentThreshold >= 1e6 ? formatCount(after.currentThreshold) : after.currentThreshold.toLocaleString() })
        : t('tokenPacks.once', { defaultValue: 'One payment. It never renews.' })}</p>
    </div>
  );
}
