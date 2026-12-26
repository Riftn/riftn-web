import { useTranslation } from 'react-i18next';
import { platforms, signer, type Signer } from './peerIdentityApi';
import type { Choice } from './peerOrder';
import { usePeerOrder } from './usePeerOrder';

import { useAuth } from '@/contexts/AuthContext';
import type { Provider } from './peerIdentityApi';

export function PeerCheckout({ choice }: Props) {
  const { walletAddress, isAuthenticated, connectionSource } = useAuth();
  if (!walletAddress || !isAuthenticated) return null;
  return <Checkout key={walletAddress + connectionSource} address={walletAddress} choice={choice} wallet={async () => {
    if (connectionSource === 'wagmi') {
      const { getAccount } = await import('@wagmi/core');
      const { wagmiConfig } = await import('@/lib/wagmi');
      return signer(await getAccount(wagmiConfig).connector?.getProvider() as Provider, walletAddress);
    }
    const { restoreWalletSession } = await import('@/lib/smart-wallet');
    return signer(await restoreWalletSession() as Provider | null);
  }} />;
}

type Props = { choice?: Choice };
function Checkout({ address, wallet, choice }: Props & { address: string; wallet: () => Promise<Signer> }) {
  const { t } = useTranslation();
  const { order, review, status, ready, busy, error, prepare, confirm, cancel, refresh, sent, done } =
    usePeerOrder(address, wallet, choice);
  const item = order ?? review?.order;
  const phase = status?.phase;
  const deadline = review?.until ?? status?.until;
  const active = phase === 'active' && deadline && deadline > Date.now() + 60000;
  const button = (label: string, action: () => void) => <button type="button" disabled={!ready || busy} onClick={action}
    className="w-full rounded-xl bg-white px-3 py-3 font-semibold text-black disabled:opacity-50">{label}</button>;
  const line = (value: string) => <p className="break-all select-text"><bdi>{value}</bdi></p>;
  if (!item && !choice && !busy && !error) return null;
  return <div aria-live="polite" className="mt-4 space-y-2 border-t border-white/10 pt-3 text-sm">
    {busy && line(t('peerBuy.working'))}
    {!!error && line(t(`peerBuy.${error}`))}
    {item && <>
      {line(platforms[item.platform] + ' · ' + (item.cents / 100).toFixed(2) + ' ' + item.currency + ' → ' + (Number(item.net) / 1e6).toFixed(6) + ' USDC')}
      {line(t('peerBuy.fee', { fee: (Number(item.fee) / 1e6).toFixed(6) }))}
      {line('USDC · Base → ' + item.recipient)}
      {!!deadline && line(t('peerBuy.until') + ' ' + new Date(deadline).toLocaleString())}
    </>}
    {order ? <>
      {line(order.tx)}
      {status?.intent && line(status.intent)}
      {phase && line(t(`peerBuy.${phase}`))}
      {status?.received && line(status.received + ' USDC')}
      {!!active && !order.sent && (status?.payee ? <>
        {line(t('peerBuy.payOnce'))}
        {line(status.payee)}
      </> : button(t('peerBuy.reveal'), () => refresh(true)))}
      {!!active && !order.sent && button(t('peerBuy.mark'), sent)}
      {button(t('peerBuy.refresh'), () => refresh())}
      {(phase === 'released' || phase === 'reverted' || phase === 'expiredOrder' || phase === 'closed') &&
        button(t('peerBuy.dismiss'), done)}
    </> : review ? <>
      {line(t('peerBuy.gas') + ' ' + review.cost + ' ETH')}
      {line(review.order.owner)}
      {button(t('peerBuy.place'), confirm)}
      {button(t('peerBuy.cancel'), cancel)}
    </> : choice && <>
      {line(t('peerBuy.share'))}
      {button(t('peerBuy.review'), prepare)}
    </>}
  </div>;
}
