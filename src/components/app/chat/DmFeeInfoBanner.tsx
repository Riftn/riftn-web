import { useTranslation as _useCopy } from 'react-i18next';
import { tokenLabel } from '@/lib/token-label';
/**
 * DmFeeInfoBanner
 * ================
 * Inline info banner shown in the messages area when recipient requires a tip per message.
 * Shows fee info, ranking explanation, and custom tip amount control.
 */

import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { DhbCoin } from '@/components/app/DhbAmount';
import { useState } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import dehubCoin from '@/assets/dehub-coin.png';
import padlockImg from '@/assets/padlock.png';
import { Input } from '@/components/ui/input';

interface DmFeeInfoBannerProps {
  fee: number;
  recipientName: string;
  customTipAmount: string;
  onCustomTipChange: (amount: string) => void;
  balanceBase: number | null;
  balanceBnb: number | null;
  balanceLoading: boolean;
}

export function DmFeeInfoBanner({
  fee,
  recipientName,
  customTipAmount,
  onCustomTipChange,
  balanceBase,
  balanceBnb,
  balanceLoading,
}: DmFeeInfoBannerProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const totalBalance = (balanceBase ?? 0) + (balanceBnb ?? 0);
  const totalAvailable = balanceBase !== null || balanceBnb !== null ? totalBalance : null;
  const tipAmount = customTipAmount ? parseFloat(customTipAmount) : fee;
  const isAboveMinimum = !Number.isNaN(tipAmount) && tipAmount > fee;
  const hasSufficientBalance = totalAvailable !== null && totalAvailable >= fee;
  const hasCustomSufficient = !Number.isNaN(tipAmount) && totalAvailable !== null && totalAvailable >= tipAmount;

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Main info card */}
      <div className="bg-zinc-800/60 border border-white/10 rounded-2xl p-4">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0">
            <BrandIcon src={padlockImg} alt={_copy("copy.db44b8db4f05", { defaultValue: "Lock" })} className="w-8 h-8 object-contain" />
          </div>
          <div className="flex-1">
            <h3 className="text-white font-semibold text-sm mb-1">{_copy("copy.467f1b07dbab", { defaultValue: "Tip to message" })}</h3>
            <p className="text-zinc-400 text-xs leading-relaxed">
              <Trans
                i18nKey="copy.70d1cca2aba3"
                defaults="{{value1}} requires a minimum tip of <amount>{{value2}} <coin></coin></amount> per message. Each message you send will deduct this amount."
                values={{ value1: recipientName, value2: fee.toLocaleString() }}
                components={{ amount: <span className="text-white font-semibold" />, coin: <DhbCoin /> }}
              /></p>
          </div>
        </div>

        {/* Balance info */}
        <div>
          {balanceLoading ? (
            <div className="flex items-center gap-2">
              <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4" />
              <span aria-hidden className="theme-skeleton my-0.5 h-3 w-24 rounded" />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4" />
              <span className="text-xs text-zinc-400">{_copy("copy.f214cbc07715", { defaultValue: "Your balance:" })}</span>
              {totalBalance !== null ? (
                <span className={`text-xs font-medium ${hasSufficientBalance ? 'text-white' : 'text-zinc-400'}`}>
                  {totalBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })} <DhbCoin />
                </span>
              ) : (
                <span className="text-xs text-zinc-500">{_copy("copy.ca1844969742", { defaultValue: "Unavailable" })}</span>
              )}
              {!hasSufficientBalance && totalBalance !== null && (
                <span className="text-xs text-zinc-400 ml-auto">{_copy("copy.ca57f7a4da7e", { defaultValue: "Insufficient" })}</span>
              )}
            </div>
          )}
        </div>

        {/* Custom tip section */}
        <div className="mb-2 mt-4 border-t border-white/10 pt-3">
          <span className="text-xs text-zinc-400">{_copy("copy.0a6beb027c2f", { defaultValue: "Tip more to rank higher in their inbox" })}</span>
        </div>

        <div className="relative">
          <img src={dehubCoin} alt={tokenLabel()} className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 z-10" />
          <Input
            type="number"
            min={fee}
            step={1}
            placeholder={t('messages.customTipMin', { amount: fee.toLocaleString() })}
            value={customTipAmount}
            onChange={(e) => onCustomTipChange(e.target.value)}
            className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-white/30 h-10 text-sm rounded-xl"
          />
        </div>

        {isAboveMinimum && hasCustomSufficient && (
          <p className="mt-2 text-xs text-zinc-400">
            <Trans
              i18nKey="copy.338524eabcce"
              defaults="Tipping {{value1}} <coin></coin> per message will rank you higher in {{value2}}'s inbox"
              values={{ value1: tipAmount.toLocaleString(), value2: recipientName }}
              components={{ coin: <DhbCoin /> }}
            />
          </p>
        )}
        {isAboveMinimum && !hasCustomSufficient && (
          <p className="mt-2 text-xs text-zinc-400">
            <Trans
              i18nKey="copy.9f11cad12bdd"
              defaults="Insufficient balance for {{value1}} <coin></coin> tip"
              values={{ value1: tipAmount.toLocaleString() }}
              components={{ coin: <DhbCoin /> }}
            />
          </p>
        )}
      </div>
    </div>
  );
}
