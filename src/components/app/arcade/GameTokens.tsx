import React, { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { DhbCoin } from '@/components/app/DhbAmount';
import { useCryptoTopupState } from '@/components/app/wallet/cryptoTopup';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTokens } from '@/hooks/use-app-tokens';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';

const loadTopup = () => import('./GameTopup').then(m => ({ default: m.GameTopup }));
const GameTopup = React.lazy(loadTopup);

/**
 * The player's tokens, and the way to more without leaving the game. Nothing is
 * drawn in Kids Mode, inside the phone app (it has its own) or while tokens are not on sale.
 */
export function GameTokens({ title, path, className, onOpen }: {
  title: string;
  /** Where signing in brings the player back to. */
  path: string;
  className?: string;
  /** The page shows the sheet itself, because its game can ask for it too. */
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const { walletAddress, openLoginModal } = useAuth();
  const kids = useKidsModeLock();
  const sale = useCryptoTopupState(!kids);
  const { data } = useAppTokens(!kids && sale === 'on');
  const [open, setOpen] = useState(false);
  if (kids || sale !== 'on') return null;
  const press = () => {
    if (!walletAddress) return openLoginModal({ path });
    if (onOpen) onOpen();
    else setOpen(true);
  };
  return (
    <>
      <button type="button" data-game-tokens onClick={press}
        onPointerEnter={() => void loadTopup().catch(() => {})}
        aria-label={t('badgeShowcase.buyTokens')}
        className={cn('flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-black/70 px-3 text-[13px] font-semibold tabular-nums text-white ring-1 ring-white/15 transition-transform active:scale-[0.97] [@media(hover:hover)]:hover:bg-black/85', className)}>
        <DhbCoin />
        {walletAddress && data ? <span data-game-tokens-balance className="max-sm:hidden">{formatCount(Math.floor(Number(data.balance)))}</span> : null}
        <Plus className="h-4 w-4 shrink-0" aria-hidden />
      </button>
      {open ? <Suspense fallback={null}><GameTopup title={title} onClose={() => setOpen(false)} /></Suspense> : null}
    </>
  );
}
