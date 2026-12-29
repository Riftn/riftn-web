import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { peerAuth, requestProof, signer, type Platform, type Provider } from './peerIdentityApi';
import { useIdentity } from './useIdentity';

export function PeerIdentity({ platform }: { platform: Platform }) {
  const { walletAddress, isAuthenticated, connectionSource } = useAuth();
  if (!isAuthenticated || !walletAddress) return null;
  return <LinkAccount key={[platform, walletAddress, connectionSource].join(':')} platform={platform}
    walletAddress={walletAddress} external={connectionSource === 'wagmi'} />;
}

function LinkAccount({ platform, walletAddress, external }: { platform: Platform; walletAddress: string; external: boolean }) {
  const { t } = useTranslation();
  const [proof, setProof] = useState<Awaited<ReturnType<typeof requestProof>> | null>(null);
  useEffect(() => {
    if (!proof) return;
    const timeout = setTimeout(() => setProof(null), 120000);
    return () => clearTimeout(timeout);
  }, [proof]);
  const { status, setStatus, run, cancel } = useIdentity(platform, async () => {
    if (external) {
      const { getAccount } = await import('@wagmi/core');
      const { wagmiConfig } = await import('@/lib/wagmi');
      const provider = await getAccount(wagmiConfig).connector?.getProvider();
      return signer(provider as Provider, walletAddress);
    }
    const { restoreWalletSession } = await import('@/lib/smart-wallet');
    return signer(await restoreWalletSession() as Provider | null);
  });
  function link() {
    const peer = peerAuth();
    if (!peer) { setStatus('unavailable'); return; }
    void run(async (wallet, signal) => {
      const next = await requestProof(peer, wallet, platform, signal);
      if (!signal.aborted) setProof(next);
      return null;
    });
  }
  const canLink = platform !== 'upi' && platform !== 'zelle';
  const button = 'rounded-xl border border-white/20 px-3 py-2 font-medium';
  return <div className="mt-4 space-y-2 border-t border-white/10 pt-3 text-sm">
    <p className="text-zinc-400">{canLink ? t('peerBuy.consent') : t('peerBuy.noLink')}</p>
    {status !== 'idle' && <p role="status">{t(`peerBuy.${status}`)}</p>}
    <div className="flex flex-wrap gap-2">
      {status === 'working' ? <button type="button" className={button} onClick={cancel}>{t('peerBuy.cancel')}</button>
        : proof ? <>
          <bdi className="w-full break-all">{proof.paymentHandle}</bdi>
          <button type="button" className={button} onClick={() => { setProof(null); void run(proof.confirm); }}>{t('peerBuy.confirm')}</button>
          <button type="button" className={button} onClick={() => setProof(null)}>{t('peerBuy.cancel')}</button>
        </> : <>
          {canLink && status !== 'verified' && <button type="button" className={button} onClick={link}>{t('peerBuy.link')}</button>}
          <button type="button" className={button} onClick={() => void run()}>{t('peerBuy.status')}</button>
        </>}
    </div>
  </div>;
}
