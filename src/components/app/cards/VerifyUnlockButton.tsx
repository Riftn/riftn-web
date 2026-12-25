import { ppvTokenLabel } from '@/lib/token-label';
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Verify & Unlock Button for hold-gated content drawers.
 * =====================================================
 * Token gates count the in-app balance and stake plus older on-chain holdings
 * across Base and BNB, the same sum the server checks. Other tokens use their
 * own contract, chain and decimals. Delegated badges are not holdings.
 *
 * Falling short turns into the same top-up step PPV uses, which shows the gap
 * and where to buy the missing Tokens.
 *
 * Bundle note: this renders inside eager feed cards, so nothing here may
 * statically import the wallet stack (scripts/check-entry-bundle.mjs fails the
 * build otherwise). Contract modules are pulled in inside the click handler.
 */
import { useCallback, useState } from 'react';
import { Loader2 } from "lucide-react";
import ShieldCheck from "@/components/ui/cut-icons/security";

import { toast } from 'sonner';
import { LiquidGlassBubble } from '@/components/ui/liquid-glass-bubble';
import { useAuth } from '@/contexts/AuthContext';
import { BASE_CHAIN_ID, getChainConfig, fromWei } from '@/lib/contracts/dhb-token';
import type { ChainId } from '@/components/app/ChainSelector';
import { PPVTopUpStep } from './PPVTopUpStep';
import type { PPVShortfall } from '@/hooks/use-ppv-payment';
import { DHB_HOLDINGS_TOKENS, isDhbHoldingsGate, ownedDhbHoldings } from '@/lib/holdings-gate';
import { nftGateIdFromLabel } from '@/lib/nft-gate';
import { Link } from 'react-router-dom';

interface VerifyUnlockButtonProps {
  requiredAmount: number;
  currency: string;
  /** ERC-20 the hold is measured in. Absent means the chain's DHB. */
  tokenAddress?: string;
  /** Chain the hold token lives on. Absent means Base. */
  chainId?: number;
  onUnlocked: () => void;
}

function formatAmount(value: number): string {
  return Math.floor(value).toLocaleString();
}

export function VerifyUnlockButton({
  requiredAmount,
  currency,
  tokenAddress,
  chainId = BASE_CHAIN_ID,
  onUnlocked,
}: VerifyUnlockButtonProps) {
  const { t: _copy } = _useCopy();
  const { walletAddress, openLoginModal } = useAuth();
  const [isChecking, setIsChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [shortfall, setShortfall] = useState<PPVShortfall | null>(null);
  // "NFT #<id>": holders of one NFT (or this many of its fractions).
  const nftId = nftGateIdFromLabel(currency);

  const verify = useCallback(async () => {
    if (!walletAddress) {
      openLoginModal();
      return;
    }

    setIsChecking(true);
    setMessage(null);
    setShortfall(null);

    try {
      if (nftId) {
        if (!tokenAddress) {
          setMessage(_copy("copy.98cb227936d7", { defaultValue: "This post does not say which token it is gated on." }));
          return;
        }
        const [{ readContract }, { Interface }] = await Promise.all([
          import('@/lib/contracts/aa-utils'),
          import('ethers'),
        ]);
        const erc1155 = new Interface(['function balanceOf(address account, uint256 id) view returns (uint256)']);
        const held = await readContract<bigint>(tokenAddress, erc1155, 'balanceOf', [walletAddress, BigInt(nftId)], chainId as ChainId);
        if (BigInt(held) >= BigInt(Math.max(1, Math.ceil(requiredAmount)))) {
          toast.success(_copy("copy.3aefdd5f5915", { defaultValue: "Content unlocked! 🎉" }));
          onUnlocked();
        } else {
          setMessage(_copy("copy.d936cc7bbca7", { defaultValue: "You don't hold this NFT yet. Get it, or enough of its fractions, to unlock this." }));
        }
        return;
      }
      const gateToken = tokenAddress || getChainConfig(chainId as ChainId).dhbToken;
      if (!gateToken) {
        setMessage(_copy("copy.98cb227936d7", { defaultValue: "This post does not say which token it is gated on." }));
        return;
      }

      const isDhb = isDhbHoldingsGate(currency, tokenAddress, [chainId]);
      let balance: number;
      if (isDhb) {
        const { getAccountInfo } = await import('@/lib/api/dehub/users');
        const account = await getAccountInfo(walletAddress);
        const staked = ownedDhbHoldings((account.balanceData ?? []).map(row => ({ ...row, walletBalance: 0 })));
        balance = staked;
        if (balance < requiredAmount) {
          const { getMyAppTokens } = await import('@/lib/api/dehub/app-tokens');
          const inApp = await getMyAppTokens();
          balance += Number(inApp.balance) + Number(inApp.staked || 0);
        }
        if (balance < requiredAmount) {
          const { getERC20Balance } = await import('@/lib/contracts/aa-utils');
          const liquid = await Promise.all(DHB_HOLDINGS_TOKENS.map(token =>
            getERC20Balance(token.address, walletAddress, token.chainId as ChainId),
          ));
          balance += liquid.reduce((sum, value) => sum + Number(fromWei(value, 18)), 0);
        }
      } else {
        const [{ getERC20Balance }, { getERC20Metadata }] = await Promise.all([
          import('@/lib/contracts/aa-utils'),
          import('@/lib/wallet/tokens'),
        ]);
        const [balanceWei, metadata] = await Promise.all([
          getERC20Balance(gateToken, walletAddress, chainId as ChainId),
          getERC20Metadata(gateToken, chainId as ChainId),
        ]);
        balance = Number(fromWei(balanceWei, metadata.decimals));
      }

      if (balance >= requiredAmount) {
        toast.success(_copy("copy.3aefdd5f5915", { defaultValue: "Content unlocked! 🎉" }));
        onUnlocked();
        return;
      }

      // Only DHB can be bought from inside the sheet — the swap routes are
      // DHB's. A gate on someone else's token still gets the honest numbers.
      if (isDhb) {
        const { isAutoSwapSupported } = await import('@/lib/contracts/uniswap-swap');
        setShortfall({
          needDhb: requiredAmount - balance,
          balanceDhb: balance,
          priceDhb: requiredAmount,
          chainId: chainId as ChainId,
          canTopUpInApp: isAutoSwapSupported(chainId as ChainId),
        });
        return;
      }

      setMessage(
        _copy("copy.7365d92b5455", { defaultValue: "You hold {{value1}} {{value2}}. This post needs {{value3}}.", value1: formatAmount(balance), value2: ppvTokenLabel(currency), value3: formatAmount(requiredAmount) }),
      );
    } catch (err) {
      console.error('[HoldGate] Balance check failed:', err);
      setMessage(_copy("copy.d52b98d76669", { defaultValue: "Could not read your balance just now." }));
    } finally {
      setIsChecking(false);
    }
  }, [walletAddress, openLoginModal, tokenAddress, chainId, requiredAmount, currency, onUnlocked, _copy, nftId]);

  if (shortfall) {
    return (
      <PPVTopUpStep
        shortfall={shortfall}
        formatCompact={formatAmount}
        // Funded — re-read the balance rather than trusting the swap's own
        // arithmetic, since the gate is checked against what is held.
        onFunded={verify}
        onCancel={() => setShortfall(null)}
        onClose={() => setShortfall(null)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <LiquidGlassBubble
        onClick={isChecking ? undefined : verify}
        className={`w-full py-3 ${isChecking ? 'opacity-60' : 'cursor-pointer'}`}
      >
        <span className="flex items-center justify-center gap-2 text-white text-sm font-medium">
          {isChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          {isChecking ? _copy("copy.48201f5584e2", { defaultValue: "Checking your balance…" }) : _copy("copy.ff701a069af2", { defaultValue: "Verify & Unlock" })}
        </span>
      </LiquidGlassBubble>
      {message && (
        <p className="text-center text-red-400 text-xs">{message}</p>
      )}
      {nftId && (
        <Link
          to={`/app/post/${nftId}`}
          data-nft-gate-view
          className="w-full py-3 rounded-full border border-white/20 text-center text-white text-sm font-medium hover:bg-white/10 transition-colors"
        >
          {_copy("copy.1cc4d68c38ef", { defaultValue: "View the NFT" })}
        </Link>
      )}
    </div>
  );
}
