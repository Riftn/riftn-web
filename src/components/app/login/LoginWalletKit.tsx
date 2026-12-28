/**
 * RainbowKit, behind the wallet rows — the only thing in the login flow that
 * needs it.
 *
 * Its own lazily-loaded module because its shared UI is ~270 KB of JavaScript
 * that has to be evaluated before anything it wraps can render. It draws
 * nothing of its own: the rows are LoginWalletsStep's, and this carries out
 * the ones RainbowKit has to connect (WalletConnect, Trust on a phone, and
 * SafePal where it is not installed).
 *
 * RainbowKitProvider living inside the sheet rather than around the app
 * changes nothing about how RainbowKit behaves. Its theme is a `[data-rk]`
 * stylesheet, which is document-global wherever the provider renders, and its
 * connect modal portals to `document.body` and stamps `data-rk` on its own root.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WalletButton, RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import { Button } from '@/components/ui/button';
import { keepWalletConnectUsable } from '@/lib/walletconnect-modal';

export type KitWallet = 'trust' | 'safepal' | 'walletconnect';

interface LoginWalletKitProps {
  /** The row that was tapped and is still to be connected. */
  queued: KitWallet | null;
  /** The tap has been carried out, or cannot be. */
  onTaken: () => void;
  onConnect: (wallet: KitWallet, connect: () => void) => void;
}

function RunQueued({ ready, queued, onTaken, onConnect, connect }: LoginWalletKitProps & { ready: boolean; connect: Record<KitWallet, () => void> }) {
  const latest = useRef({ onTaken, onConnect, connect });
  latest.current = { onTaken, onConnect, connect };
  useEffect(() => {
    if (!ready || !queued) return;
    latest.current.onTaken();
    latest.current.onConnect(queued, latest.current.connect[queued]);
  }, [ready, queued]);
  return null;
}

export function LoginWalletKit({ queued, onTaken, onConnect }: LoginWalletKitProps) {
  const { t } = useTranslation();

  useEffect(keepWalletConnectUsable, []);

  // The curated connectors are not in the boot config (lib/wagmi-wallets):
  // WalletButton throws "Connector not found" for a wallet that is missing,
  // so RainbowKit's part waits for them.
  const [connectorsReady, setConnectorsReady] = useState(false);
  const [connectorError, setConnectorError] = useState(false);
  const [connectorAttempt, setConnectorAttempt] = useState(0);
  const taken = useRef(onTaken);
  taken.current = onTaken;
  useEffect(() => {
    let alive = true;
    setConnectorError(false);
    import('@/lib/wagmi-wallets').then((m) => {
      m.ensureWalletConnectors();
      if (alive) setConnectorsReady(true);
    }).catch(() => {
      if (!alive) return;
      setConnectorError(true);
      taken.current();
    });
    return () => {
      alive = false;
    };
  }, [connectorAttempt]);

  // Tapping a row again after a failure is a retry too.
  useEffect(() => {
    if (queued && connectorError) setConnectorAttempt(n => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued]);

  if (connectorError) {
    return (
      <div className="space-y-3 pb-3" role="alert">
        <p className="text-sm text-white/70 text-center">
          {t('loginModal.walletLoadFailed', 'Could not load wallets. Try again.')}
        </p>
        <Button className="w-full h-12 bg-white/10 hover:bg-white/15 text-white rounded-xl border border-white/10" onClick={() => setConnectorAttempt(n => n + 1)}>
          {t('common.retry', 'Retry')}
        </Button>
      </div>
    );
  }

  if (!connectorsReady) return null;

  return (
    <RainbowKitProvider theme={darkTheme()} modalSize="compact">
      <WalletButton.Custom wallet="trust">
        {(trust) => (
          <WalletButton.Custom wallet="safepal">
            {(safepal) => (
              <WalletButton.Custom wallet="walletconnect">
                {(walletConnect) => (
                  <RunQueued
                    ready={trust.mounted && safepal.mounted && walletConnect.mounted}
                    queued={queued}
                    onTaken={onTaken}
                    onConnect={onConnect}
                    connect={{ trust: trust.connect, safepal: safepal.connect, walletconnect: walletConnect.connect }}
                  />
                )}
              </WalletButton.Custom>
            )}
          </WalletButton.Custom>
        )}
      </WalletButton.Custom>
    </RainbowKitProvider>
  );
}
