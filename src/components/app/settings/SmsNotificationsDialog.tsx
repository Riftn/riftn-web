import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Unlocking text notifications: deposit, then prove the number.
 * ============================================================
 * Two steps, in that order, and the order is the whole design.
 *
 * Sending a verification code costs us a real SMS fragment. If the number came
 * first, anybody could spend our prepaid balance one code at a time without
 * ever paying for anything — which is the exact attack the phone-login function
 * carries a global daily cap to survive. Taking the deposit first means the
 * verification text is bought and paid for before it is sent, and the code
 * doubles as proof that the route works before the reader is promised messages
 * on it.
 *
 * The deposit comes out of the Tokens balance. The server reads the amount off
 * its own receipt, never from the client, and crediting is safe to repeat.
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from "lucide-react";
import MessageSquare from "@/components/ui/cut-icons/messages";

import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SETTINGS_FIELD_CLASS, SETTINGS_LABEL_CLASS } from '@/components/app/settings/SettingsRow';
import { useAuth } from '@/contexts/AuthContext';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { payRiftn, toastTokensShort } from '@/lib/riftn-pay';
import {
  claimSmsDeposit,
  getSmsNotificationStatus,
  quoteSmsNumber,
  removeSmsPhone,
  requestSmsPhoneCode,
  verifySmsPhoneCode,
  type SmsNotificationStatus,
} from '@/lib/api/dehub/sms-notifications';

interface SmsNotificationsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: SmsNotificationStatus | undefined;
  /** Key the parent's status query lives under, so both refresh together. */
  statusKey: readonly unknown[];
}

const nf = (value: number) => value.toLocaleString('en-US');

export function SmsNotificationsDialog({
  open,
  onOpenChange,
  status,
  statusKey,
}: SmsNotificationsDialogProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [phone, setPhone] = useSurfaceDraft("components/app/settings/SmsNotificationsDialog.tsx:phone", '');
  const [code, setCode] = useState('');
  const { walletAddress } = useAuth();

  useEffect(() => {
    if (!open) setCode('');
  }, [open]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: statusKey });

  // Priced live as the number is typed, because the price depends on where the
  // number is and a reader typing an unreachable one should find out now
  // rather than after paying.
  const trimmedPhone = phone.trim();
  const { data: quote } = useQuery({
    queryKey: ['sms-quote', trimmedPhone],
    queryFn: () => quoteSmsNumber(trimmedPhone),
    enabled: open && /^\+?[0-9][0-9\s()-]{6,}$/.test(trimmedPhone),
    staleTime: 60_000,
  });

  const deposit = useMutation({
    mutationFn: async () => {
      if (!status || !walletAddress) throw new Error(t('settings.smsUnavailable'));
      // Remembered until it is credited, so pressing again after a lost answer
      // finishes this top-up instead of paying for another.
      const payment = await payRiftn({ wallet: walletAddress, purpose: 'sms', item: 'deposit', amount: status.minDepositDhb });
      const result = await claimSmsDeposit(payment.txHash, payment.chainId);
      payment.done();
      return result;
    },
    onSuccess: () => {
      toast.success(t('settings.smsUnlocked'));
      refresh();
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    },
    onError: (error: Error) => {
      if (!toastTokensShort(error)) toast.error(error.message, { duration: 12000 });
    },
  });

  const requestCode = useMutation({
    mutationFn: () => requestSmsPhoneCode(trimmedPhone),
    onSuccess: result => {
      toast.success(t('settings.smsCodeSent', { price: nf(result.priceDhb) }));
      refresh();
    },
    onError: (error: Error) => toast.error(error.message, { duration: 10000 }),
  });

  const verify = useMutation({
    mutationFn: () => verifySmsPhoneCode(code),
    onSuccess: () => {
      toast.success(t('settings.smsNumberVerified'));
      setCode('');
      refresh();
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const forget = useMutation({
    mutationFn: () => removeSmsPhone(),
    onSuccess: () => {
      toast.success(t('settings.smsNumberRemoved'));
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const busy =
    deposit.isPending || requestCode.isPending || verify.isPending || forget.isPending;

  return (
    <Dialog open={open} onOpenChange={value => !busy && onOpenChange(value)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            {t('settings.smsNotifications')}
          </DialogTitle>
          <DialogDescription>{t('settings.smsDialogIntro')}</DialogDescription>
        </DialogHeader>

        {!status?.available && (
          <p className="text-sm text-zinc-400">{t('settings.smsUnavailable')}</p>
        )}

        {status?.available && !status.unlocked && (
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-700 bg-zinc-800/60 p-4">
              <p className="text-sm text-white">
                {t('settings.smsUnlockPrice', {
                  dhb: nf(status.minDepositDhb),
                  usd: status.minDepositUsd,
                })}
              </p>
              <p className="mt-1 text-xs text-zinc-400">{t('settings.smsUnlockExplainer')}</p>
            </div>
            <PriceList status={status} />
            <Button
              className="w-full"
              disabled={busy}
              onClick={() => deposit.mutate()}
            >
              {deposit.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('settings.smsDepositAction', { dhb: nf(status.minDepositDhb) })}
            </Button>
          </div>
        )}

        {status?.available && status.unlocked && (
          <div className="space-y-5">
            <div className="rounded-xl border border-zinc-700 bg-zinc-800/60 p-4">
              <p className="text-sm text-white">
                {t('settings.smsBalance', {
                  dhb: nf(status.balanceDhb),
                  usd: status.balanceUsd.toFixed(2),
                })}
              </p>
              {status.messagesRemaining !== null && (
                <p className="mt-1 text-xs text-zinc-400">
                  {t('settings.smsBalanceMessages', { count: status.messagesRemaining })}
                </p>
              )}
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                disabled={busy}
                onClick={() => deposit.mutate()}
              >
                {t('settings.smsTopUp', { dhb: nf(status.minDepositDhb) })}
              </Button>
            </div>

            {status.phoneVerified ? (
              <div>
                <p className={SETTINGS_LABEL_CLASS}>{t('settings.smsNumberLabel')}</p>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-white">{status.phone}</p>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => forget.mutate()}
                  >
                    {t('settings.smsRemoveNumber')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className={SETTINGS_LABEL_CLASS} htmlFor="sms-phone">
                    {t('settings.smsNumberLabel')}
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="sms-phone"
                      className={SETTINGS_FIELD_CLASS}
                      placeholder="+447700900123"
                      inputMode="tel"
                      value={phone}
                      onChange={event => setPhone(event.target.value)}
                    />
                    <Button
                      disabled={busy || !trimmedPhone || quote?.blocked}
                      onClick={() => requestCode.mutate()}
                    >
                      {t('settings.smsSendCode')}
                    </Button>
                  </div>
                  {quote?.blocked ? (
                    <p className="mt-2 text-xs text-amber-400">
                      {t('settings.smsCountryBlocked')}
                    </p>
                  ) : quote ? (
                    <p className="mt-2 text-xs text-zinc-400">
                      {t('settings.smsPricePerMessage', {
                        dhb: nf(quote.priceDhb),
                        usd: quote.priceUsd.toFixed(2),
                      })}
                    </p>
                  ) : null}
                </div>

                {status.pendingPhone && (
                  <div>
                    <label className={SETTINGS_LABEL_CLASS} htmlFor="sms-code">
                      {t('settings.smsCodeLabel', { phone: status.pendingPhone })}
                    </label>
                    <div className="flex gap-2">
                      <Input
                        id="sms-code"
                        className={SETTINGS_FIELD_CLASS}
                        placeholder="123456"
                        inputMode="numeric"
                        maxLength={6}
                        value={code}
                        onChange={event => setCode(event.target.value)}
                      />
                      <Button disabled={busy || code.length < 4} onClick={() => verify.mutate()}>
                        {t('settings.smsVerify')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * What a message costs, by where it is going.
 *
 * Shown before the deposit rather than after, because a reader outside the
 * cheap band is buying a third as many messages for their ten dollars and
 * should know that before they pay rather than when the balance runs down.
 */
function PriceList({ status }: { status: SmsNotificationStatus }) {
  const { t } = useTranslation();
  if (!status.prices?.length) return null;

  return (
    <div>
      <p className="mb-2 text-xs uppercase tracking-wider text-zinc-500">
        {t('settings.smsPricesHeading')}
      </p>
      <ul className="space-y-1 text-sm">
        {status.prices.map(band => (
          <li key={band.band} className="flex items-center justify-between text-zinc-300">
            <span>{t(`settings.smsBand.${band.band}`, band.band)}</span>
            <span className="text-zinc-400">
              {t('settings.smsPricePerMessage', {
                dhb: nf(band.priceDhb),
                usd: band.priceUsd.toFixed(2),
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function useSmsNotificationStatus(enabled: boolean, walletAddress?: string | null) {
  const statusKey = ['sms-notification-status', walletAddress?.toLowerCase() ?? null] as const;
  const query = useQuery({
    queryKey: statusKey,
    queryFn: () => getSmsNotificationStatus(),
    enabled,
    staleTime: 60_000,
  });
  return { statusKey, ...query };
}
