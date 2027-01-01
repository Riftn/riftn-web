import { useCallback, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { KitButton, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { SignedInAs, SignInButton } from '@/components/connect/ConnectionControls';
import { useConnector, type PaymentRequest } from '@/lib/account-connector';
import { errorLine } from '@/lib/error-line';

/** A payment a connected app may not make by itself: what it is for, how much, yes or no. */
export default function ApprovePayment({ paymentId, preview }: { paymentId: string; preview?: PaymentRequest }) {
  const { t, i18n } = useTranslation();
  const call = useConnector();
  const signedIn = !!useContext(AuthContext)?.isAuthenticated || !!preview;
  const [payment, setPayment] = useState<PaymentRequest | null>(preview ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = useCallback(async (approve?: boolean) => {
    if (preview) return;
    setBusy(true); setError('');
    try { setPayment(await call('payment', { id: paymentId, ...(approve === undefined ? {} : { approve }) })); }
    catch (e) { setError(errorLine(e, t('accountConnect.failed'))); }
    finally { setBusy(false); }
  }, [call, paymentId, preview, t]);
  useEffect(() => { if (signedIn) void send(); }, [send, signedIn]);

  const locale = i18n.language.replace('_', '-'), app = payment?.app ?? '';
  const title = !payment || payment.status === 'needs_approval' ? t('accountConnect.payTitle', { defaultValue: 'Approve this payment?' })
    : payment.status === 'done' ? t('accountConnect.payDone', { defaultValue: 'Paid' })
      : payment.status === 'failed' ? t('accountConnect.payFailed', { defaultValue: 'Not paid' })
        : payment.status === 'ready' ? t('accountConnect.payReady', { defaultValue: 'Nothing to approve' })
          : t('accountConnect.payOnItsWay', { defaultValue: 'The payment is on its way' });

  return (
    <PageSection data-one-task className="mx-auto w-full max-w-lg" aria-labelledby="payment-approval">
      <h1 id="payment-approval" className="text-2xl font-semibold leading-tight">{title}</h1>
      {!signedIn ? <div className="mt-4"><SignInButton /></div> : !payment ? (
        !error && <PageRowsLoading rows={3} className="mt-4" label={t('accountConnect.loadingPayment', { defaultValue: 'Getting the payment…' })} />
      ) : (
        <>
          <p className="mt-2 text-sm text-white/70">{payment.status === 'needs_approval'
            ? t('accountConnect.payAsks', { defaultValue: '{{app}} wants to pay with your tokens. This is above the daily limit you gave it.', app })
            : payment.error || t('accountConnect.goBack', { defaultValue: 'Go back to {{app}}. You can close this page.', app })}</p>
          <dl className="mt-4 divide-y divide-white/10 border-y border-white/10 text-sm">
            <div className="py-3"><dt className="text-[13px] text-white/70">{t('accountConnect.payFor', { defaultValue: 'For' })}</dt><dd dir="auto" className="mt-0.5 break-words font-semibold">{payment.what}</dd></div>
            <div className="py-3"><dt className="text-[13px] text-white/70">{t('accountConnect.payTo', { defaultValue: 'To' })}</dt><dd dir="auto" className="mt-0.5 break-words font-semibold">{payment.to}</dd></div>
            <div className="py-3"><dt className="text-[13px] text-white/70">{t('accountConnect.payPrice', { defaultValue: 'Price' })}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                {t('accountConnect.payTokens', { defaultValue: '{{tokens}} tokens', tokens: payment.tokens.toLocaleString(locale) })}
                <span className="ms-2 text-sm font-normal text-white/70">{new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(payment.tokens / 1000)}</span>
              </dd>
            </div>
          </dl>
          {payment.status === 'needs_approval' ? (
            <>
              <div className="mt-4"><SignedInAs /></div>
              <div className="mt-5 flex flex-wrap gap-3">
                <KitButton disabled={busy} className="min-h-11 flex-1" onClick={() => send(true)}>{t('accountConnect.payYes', { defaultValue: 'Pay' })}</KitButton>
                <KitButton variant="quiet" disabled={busy} className="min-h-11 flex-1" onClick={() => send(false)}>{t('accountConnect.payNo', { defaultValue: 'Don\'t pay' })}</KitButton>
              </div>
            </>
          ) : ['paying', 'unknown'].includes(payment.status) ? (
            <Button variant="outline" loading={busy} className="mt-5 min-h-11" onClick={() => send(true)}>{t('accountConnect.payCheck', { defaultValue: 'Check again' })}</Button>
          ) : (
            <Button asChild variant="outline" className="mt-5 min-h-11"><Link to="/connect">{t('connectGuide.manageTitle', { defaultValue: 'Your linked apps' })}</Link></Button>
          )}
        </>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
    </PageSection>
  );
}
