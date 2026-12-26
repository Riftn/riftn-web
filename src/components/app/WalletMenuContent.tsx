import { useTranslation as _useCopy } from 'react-i18next';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight } from "lucide-react";
import Copy from "@/components/ui/cut-icons/copy";
import Check from "@/components/ui/cut-icons/check";
import Lock from "@/components/ui/cut-icons/privacy";

import Plus from "@/components/ui/cut-icons/add";

import { toast } from 'sonner';
import dehubCoin from '@/assets/dehub-coin.png';
import { useAuth } from '@/contexts/AuthContext';
import { useWalletLocked } from '@/hooks/use-wallet-locked';
import { useWalletAddresses } from '@/hooks/use-wallet-addresses';
import { useTokenPrices } from '@/hooks/use-token-prices';
import { CopyAddressRows } from '@/components/app/wallet/CopyAddressRows';

/**
 * Shown at the top of the wallet menu whenever the built-in wallet's key is not
 * in memory. Opening the wallet is the moment a user is most likely to be about
 * to do something that signs, and until this existed the lock state was
 * invisible: the menu offered Buy / Send / Stake as normal and each one failed
 * on a locked wallet with an error and nothing to press.
 */
function UnlockWalletRow({ onUnlock }: { onUnlock: () => void }) {
  const { t: _copy } = _useCopy();
  return (
    <button
      onClick={onUnlock}
      className="w-full flex items-center gap-3 px-3 py-2.5 mb-1 rounded-xl bg-white/10 border border-white/20 hover:bg-white/15 transition-colors text-left"
    >
      <div className="w-6 h-6 flex items-center justify-center">
        <Lock className="w-4 h-4 text-white" />
      </div>
      <div>
        <span className="text-white font-medium block">{_copy("copy.5cb728cf5ada", { defaultValue: "Unlock wallet" })}</span>
        <span className="text-zinc-400 text-xs">{_copy("copy.79c2ab20514c", { defaultValue: "Needed to post, tip or send" })}</span>
      </div>
    </button>
  );
}

interface WalletMenuContentProps {
  balance: number;
  onClose?: () => void;
}

export function WalletMenuContent({ balance, onClose }: WalletMenuContentProps) {
  const { t: _copy } = _useCopy();
  const { walletAddress, requestWalletUnlock } = useAuth();
  const walletLocked = useWalletLocked();
  const navigate = useNavigate();
  const [receiving, setReceiving] = useState(false);
  const [copied, setCopied] = useState(false);
  const { hasChoice: hasAddressChoice } = useWalletAddresses();

  const formattedWalletAddress = useMemo(() => {
    if (!walletAddress) return null;
    return `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}`;
  }, [walletAddress]);

  const handleCopyAddress = () => {
    if (!walletAddress) {
      toast.error(_copy("copy.3f248f69b2f7", { defaultValue: "No wallet connected" }));
      return;
    }
    navigator.clipboard.writeText(walletAddress);
    setCopied(true);
    toast.success(_copy("copy.a26175817712", { defaultValue: "Address copied" }));
    setTimeout(() => setCopied(false), 2000);
  };

  const go = (path: string) => {
    onClose?.();
    navigate(path);
  };

  // The live quote, not the 0.05 placeholder this used to multiply by: that was
  // ~50x the real price, so the figure was wrong by that much for everyone.
  const { data: prices } = useTokenPrices();
  const dhbPrice = prices?.DHB ?? 0;
  const dollarValue = (balance * dhbPrice).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const formatBalance = (value: number) => {
    if (value === 0) return '0';
    return value % 1 === 0 ? value.toLocaleString() : value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  if (receiving) {
    return <CopyAddressRows onBack={() => setReceiving(false)} />;
  }

  // Main menu
  return (
    <div className="space-y-1">
      <div className="px-3 py-2 mb-1">
        <div className="flex items-center gap-2">
          <img src={dehubCoin} alt={_copy("copy.62f014cb3162", { defaultValue: "tokens" })} className="w-5 h-5" />
          <span className="text-white font-semibold">{formatBalance(balance)}</span>
          {/* Held back until a quote is in: rendering $0.00 against a real
              balance reads as "your coins are worthless", not as "loading". */}
          {dhbPrice > 0 && <span className="text-zinc-400 font-medium">${dollarValue}</span>}
        </div>
      </div>
      {walletLocked && <UnlockWalletRow onUnlock={requestWalletUnlock} />}
      <button
        onClick={() => go('/app/buy')}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] transition-colors text-left"
      >
        <div className="w-6 h-6 flex items-center justify-center">
          <Plus className="w-4 h-4 text-white" />
        </div>
        <span className="text-white font-medium">{_copy("copy.dd3632ffdf11", { defaultValue: "Buy tokens" })}</span>
      </button>
      <button
        onClick={() => go('/dex?create=1')}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] transition-colors text-left"
      >
        <div className="w-6 h-6 flex items-center justify-center">
          <ArrowLeftRight className="w-4 h-4 text-white" />
        </div>
        <span className="text-white font-medium">{_copy("copy.dde0cacd953d", { defaultValue: "Buy / sell" })}</span>
      </button>
      <button
        onClick={() => (hasAddressChoice ? setReceiving(true) : handleCopyAddress())}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] transition-colors text-left"
      >
        <div className="w-6 h-6 flex items-center justify-center">
          {copied ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4 text-white" />}
        </div>
        <div className="flex flex-col">
          <span className="text-white font-medium">{_copy("copy.f322a587e79e", { defaultValue: "Receive tokens" })}</span>
          {formattedWalletAddress && <span className="text-xs text-zinc-400">{formattedWalletAddress}</span>}
        </div>
      </button>
      <button
        onClick={() => go('/app/stake')}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] transition-colors text-left"
      >
        <div className="w-6 h-6 flex items-center justify-center">
          <Lock className="w-4 h-4 text-white" />
        </div>
        <span className="text-white font-medium">{_copy("copy.b051ea55295c", { defaultValue: "Stake tokens" })}</span>
      </button>
    </div>
  );
}
