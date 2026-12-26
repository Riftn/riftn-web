import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Quick Buy Button — shown on cashtag/ticker cards in search.
 * Opens a Uniswap swap drawer for Base tokens, or DPay for tokens.
 */

import { Suspense, useState } from 'react';
import { ShoppingCart, ArrowRightLeft } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";

import { useNavigate } from 'react-router-dom';
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from '@/components/ui/drawer';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

// These carry the wallet code (190 KB). Search and Explore only need it once
// someone presses Buy, so it loads with that press.
const CrossChainDepositDrawer = lazyWithRetry(() =>
  import('@/components/app/command-centre/CrossChainDepositDrawer').then((module) => ({ default: module.CrossChainDepositDrawer })));
const SwapToTokenDrawer = lazyWithRetry(() =>
  import('@/components/app/SwapToTokenDrawer').then((module) => ({ default: module.SwapToTokenDrawer })));

interface QuickBuyButtonProps {
  symbol: string;
  tokenType: 'stock' | 'crypto';
  /** On-chain contract address (Base) — required for crypto tokens to enable instant swap */
  tokenAddress?: string;
  /** Decimals of the token (default 18) */
  tokenDecimals?: number;
  /** Logo URL for the token */
  tokenLogo?: string;
  /** Chain ID where the token lives */
  chainId?: string;
}

export function QuickBuyButton({ symbol, tokenAddress, tokenDecimals, tokenLogo, chainId }: QuickBuyButtonProps) {
  const { t: _copy } = _useCopy();
  const [open, setOpen] = useState(false);
  const [crossChainOpen, setCrossChainOpen] = useState(false);
  const [swapTokenOpen, setSwapTokenOpen] = useState(false);
  // Stays true, so a drawer can slide away before it goes.
  const [wanted, setWanted] = useState(false);
  const navigate = useNavigate();

  const isDHB = symbol.toUpperCase() === 'DHB';
  const isBaseChain = !chainId || chainId === 'base';
  const hasSwapSupport = isBaseChain && !!tokenAddress && !isDHB;

  // Tokens that can be received cross-chain
  const crossChainSymbols = ['ETH', 'USDC', 'USDT', 'BTC', 'BNB'];
  const hasCrossChain = crossChainSymbols.includes(symbol.toUpperCase());

  // Nothing to choose from, nothing to press.
  if (!isDHB && !hasSwapSupport && !hasCrossChain) return null;

  const loadDrawers = () => {
    if (hasCrossChain) void CrossChainDepositDrawer.preload().catch(() => undefined);
    if (hasSwapSupport) void SwapToTokenDrawer.preload().catch(() => undefined);
  };

  const buy = () => {
    if (!isDHB) setWanted(true);
    if (isDHB) navigate('/app/buy');
    else if (hasSwapSupport && hasCrossChain) setOpen(true);
    else if (hasSwapSupport) setSwapTokenOpen(true);
    else setCrossChainOpen(true);
  };

  return (
    <>
      <button
        onPointerDown={loadDrawers}
        onClick={(e) => { e.stopPropagation(); buy(); }}
        className="text-zinc-400 hover:text-white transition-colors p-1.5"
        title={_copy("copy.9b5f8d89fc43", { defaultValue: "Buy {{value1}}", value1: symbol })}
      >
        <ShoppingCart className="w-4 h-4" />
      </button>

      {/* Buy Method Drawer */}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column glass>
          <DrawerTitle className="sr-only">{_copy("copy.9b5f8d89fc43", { defaultValue: "Buy {{value1}}", value1: symbol })}</DrawerTitle>
          <div className="p-5 pb-8 space-y-2">
            <h3 className="text-white font-semibold text-base mb-4">{_copy("copy.19cc62df5710", { defaultValue: "Buy ${{value1}}", value1: symbol })}</h3>

            {!isDHB && (
              <>
                {/* Instant Swap via Uniswap (Base tokens only) */}
                {hasSwapSupport && (
                  <button
                    onClick={() => {
                      setOpen(false);
                      setTimeout(() => setSwapTokenOpen(true), 200);
                    }}
                    className="w-full flex items-center gap-3 p-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.10] backdrop-blur-sm border border-white/10 transition-colors"
                  >
                    <ArrowRightLeft className="w-5 h-5 text-white/70" />
                    <div className="text-left">
                      <span className="text-sm font-medium text-white">{_copy("copy.023f2e9719bd", { defaultValue: "Instant swap" })}</span>
                      <p className="text-xs text-white/40">{_copy("copy.5ec47858822e", { defaultValue: "Swap ETH or any Base token via Uniswap" })}</p>
                    </div>
                  </button>
                )}

                {/* Cross-chain deposit */}
                {hasCrossChain && (
                  <button
                    onClick={() => {
                      setOpen(false);
                      setTimeout(() => setCrossChainOpen(true), 200);
                    }}
                    className="w-full flex items-center gap-3 p-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.10] backdrop-blur-sm border border-white/10 transition-colors"
                  >
                    <Wallet className="w-5 h-5 text-white/70" />
                    <div className="text-left">
                      <span className="text-sm font-medium text-white">{_copy("copy.69cda82c3af5", { defaultValue: "Buy with crypto" })}</span>
                      <p className="text-xs text-white/40">{_copy("copy.4be8f5f56303", { defaultValue: "BTC, SOL, ETH, USDC & more from any chain" })}</p>
                    </div>
                  </button>
                )}
              </>
            )}
          </div>
        </DrawerContent>
      </Drawer>

      {wanted && <Suspense fallback={null}>
      {/* Cross-chain deposit for non-DeHub tokens */}
      <CrossChainDepositDrawer
        open={crossChainOpen}
        onOpenChange={setCrossChainOpen}
        destinationSymbol={symbol.toUpperCase()}
      />

      {/* Generic swap drawer for any Base token */}
      {hasSwapSupport && (
        <SwapToTokenDrawer
          open={swapTokenOpen}
          onOpenChange={setSwapTokenOpen}
          targetSymbol={symbol.toUpperCase()}
          targetAddress={tokenAddress!}
          targetDecimals={tokenDecimals}
          targetLogo={tokenLogo}
        />
      )}
      </Suspense>}
    </>
  );
}
