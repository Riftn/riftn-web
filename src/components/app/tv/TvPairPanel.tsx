/**
 * "Sign in this TV": the pairing code on riftn.com/tv.
 *
 * Signed out on a TV browser, the code is simply on screen: there is no
 * keyboard worth typing a password on, and the phone is already signed in.
 * Signed out anywhere else on a wide screen, it waits behind one button, since
 * a laptop has the normal sign-in. Phones never see it.
 *
 * The phone approves at riftn.com/link (a QR code points there with the code
 * filled in) or in the app under Settings → Sign in a TV. The page then
 * reloads signed in.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import qrcode from 'qrcode-generator';
import { useAuth } from '@/contexts/AuthContext';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { cn } from '@/lib/utils';
import {
  adoptPairedSession,
  isTvBrowser,
  pollTvPairing,
  startTvPairing,
  type TvPairingCode,
} from '@/lib/tv-browser-pair';

const POLL_MS = 2500;

export function TvPairPanel() {
  const { t } = useTranslation();
  const { isAuthenticated, isLoading } = useAuth();
  const onTv = useMemo(() => isTvBrowser(), []);
  const [open, setOpen] = useState(onTv);

  if (isLoading || isAuthenticated) return null;

  if (!open) {
    return (
      <div className="hidden sm:flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
        <p className="flex-1 min-w-0 text-sm text-zinc-300">{t('tv.pairPrompt')}</p>
        <KitButton variant="quiet" onClick={() => setOpen(true)}>{t('tv.pairShowCode')}</KitButton>
      </div>
    );
  }
  return <PairingCode large={onTv} />;
}

function PairingCode({ large }: { large: boolean }) {
  const { t } = useTranslation();
  const [pairing, setPairing] = useState<TvPairingCode | null>(null);
  const [failed, setFailed] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const generation = useRef(0);

  // Ask for a code, and a fresh one whenever the last runs out or is refused.
  useEffect(() => {
    if (pairing || failed) return;
    const mine = ++generation.current;
    startTvPairing()
      .then((next) => { if (mine === generation.current) setPairing(next); })
      .catch(() => { if (mine === generation.current) setFailed(true); });
  }, [pairing, failed]);

  useEffect(() => {
    if (!pairing) return;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      setNow(Date.now());
      if (Date.now() >= pairing.expiresAt) {
        setPairing(null);
        return;
      }
      try {
        const result = await pollTvPairing(pairing.pairingId);
        if (stopped) return;
        if (result.state === 'approved') {
          stopped = true;
          setSigningIn(true);
          if (adoptPairedSession(result)) window.location.reload();
          else setPairing(null);
          return;
        }
        if (result.state !== 'pending') setPairing(null);
      } catch { /* a missed poll is retried on the next tick */ }
    };
    const id = window.setInterval(tick, POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [pairing]);

  const linkUrl = pairing ? `https://riftn.com/link?code=${encodeURIComponent(pairing.code)}` : '';
  const qrSvg = useMemo(() => {
    if (!linkUrl) return '';
    const qr = qrcode(0, 'M');
    qr.addData(linkUrl);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }, [linkUrl]);

  const secondsLeft = pairing ? Math.max(0, Math.ceil((pairing.expiresAt - now) / 1000)) : 0;

  return (
    <section
      aria-labelledby="tv-pair-title"
      className={cn(
        'rounded-2xl border border-white/10 bg-white/[0.03] flex flex-col sm:flex-row items-center gap-5',
        large ? 'p-6 sm:p-8' : 'p-4 sm:p-5',
      )}
    >
      <div
        aria-hidden={!qrSvg}
        className={cn(
          'shrink-0 rounded-2xl bg-white p-3 [&>svg]:h-full [&>svg]:w-full',
          large ? 'size-[200px]' : 'size-[148px]',
          !qrSvg && 'opacity-40',
        )}
        dangerouslySetInnerHTML={{ __html: qrSvg }}
      />
      <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
        <h2 id="tv-pair-title" className={cn('font-semibold text-white', large ? 'text-2xl' : 'text-base')}>
          {t('tv.pairTitle')}
        </h2>
        <p className={cn('text-zinc-300', large ? 'text-base' : 'text-sm')}>{t('tv.pairSteps')}</p>
        <p
          className={cn(
            'font-mono font-semibold tracking-[0.18em] text-white tabular-nums',
            large ? 'text-5xl sm:text-6xl py-2' : 'text-3xl py-1',
          )}
          aria-live="polite"
        >
          {signingIn ? t('tv.pairSigningIn') : pairing?.code ?? (failed ? '' : '····-····')}
        </p>
        {failed ? (
          <KitButton variant="quiet" onClick={() => setFailed(false)}>{t('tv.pairRetry')}</KitButton>
        ) : (
          !signingIn && pairing && (
            <p className="text-xs text-zinc-500 tabular-nums">{t('tv.pairNewCodeIn', { seconds: secondsLeft })}</p>
          )
        )}
      </div>
    </section>
  );
}
