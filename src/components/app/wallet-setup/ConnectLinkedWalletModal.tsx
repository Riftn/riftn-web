import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Connect-your-wallet sheet for a signed-in session with no wallet attached.
 *
 * The state it exists for: an account whose signatures come from an external
 * wallet (MetaMask, Phantom, Trust) signed in through the email link — the
 * session is fully established, feed and profile work, and the first tip,
 * stake or send finds nothing to sign with. aa-utils raises
 * dehub:wallet-connect-required at that moment (the counterpart of the
 * built-in wallet's unlock event), and this modal answers it: say
 * which wallet, offer the same wallet buttons as the login sheet, and only keep a
 * connection whose address matches the account's.
 *
 * Mounted app-wide in AppContent, next to the other session modals. The shell
 * is deliberately cheap — the wallet buttons (and the RainbowKit chunk behind
 * them) load only when the sheet actually opens.
 */
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { Loader2 } from "lucide-react";
import LogOut from "@/components/ui/cut-icons/sign-out";

import { WALLET_CONNECT_REQUIRED_EVENT, finishSessionWalletConnect } from '@/lib/wallet-reconnect';

const ConnectLinkedWalletBody = React.lazy(() =>
  import('./ConnectLinkedWalletBody').then((m) => ({ default: m.ConnectLinkedWalletBody })),
);

export function ConnectLinkedWalletModal() {
  const { t: _copy, t } = _useCopy();
  const { isAuthenticated, walletAddress, disconnect } = useAuth();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener(WALLET_CONNECT_REQUIRED_EVENT, handler);
    return () => {
      window.removeEventListener(WALLET_CONNECT_REQUIRED_EVENT, handler);
      finishSessionWalletConnect(false);
    };
  }, []);

  // The session this sheet reconnects can end underneath it (sign-out from
  // another tab, a revoked token) — at which point connecting a wallet would
  // be a login, which is the login sheet's job.
  useEffect(() => {
    if (!isAuthenticated) {
      finishSessionWalletConnect(false);
      setOpen(false);
    }
  }, [isAuthenticated]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await disconnect();
      setOpen(false);
    } catch (err) {
      console.error('Logout failed:', err);
      toast.error(_copy("copy.a5c91991fef9", { defaultValue: "Could not log out. Try again." }));
    } finally {
      setLoggingOut(false);
    }
  };

  if (!isAuthenticated || !walletAddress) return null;

  return (
    <Dialog open={open} onOpenChange={next => {
      if (!next) finishSessionWalletConnect(false);
      setOpen(next);
    }}>
      <DialogContent
        // Raised with a tip, gift or checkout drawer already open (z-[100]); at
        // the dialog default of z-50 it opened behind it. Same layer as LoginModal.
        overlayClassName="z-[2147483645]"
        className="z-[2147483646] sm:max-w-md border border-white/10 bg-black/60 backdrop-blur-[24px] backdrop-saturate-[180%] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
        <DialogHeader>
          <DialogTitle className="text-white">{_copy("copy.5a05d2f89a04", { defaultValue: "Connect your wallet" })}</DialogTitle>
          <DialogDescription className="text-zinc-400">
            {t('wallet.linkedConnect', { address: `${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}`, defaultValue: 'This account signs with {{address}}. Connect that wallet to continue.' })}
          </DialogDescription>
        </DialogHeader>

        {open && (
          <React.Suspense
            fallback={<PageRowsLoading rows={6} bare noTail />}
          >
            <ConnectLinkedWalletBody expectedAddress={walletAddress} onConnected={() => {
              finishSessionWalletConnect(true);
              setOpen(false);
            }} />
          </React.Suspense>
        )}

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full py-2 text-center text-sm text-zinc-400 transition-colors hover:text-white disabled:opacity-50"
        >
          {loggingOut ? (
            <span className="inline-flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />{_copy("copy.af3548ef59b2", { defaultValue: " Logging out…" })}</span>
          ) : (
            <span className="inline-flex items-center justify-center gap-2">
              <LogOut className="h-4 w-4" />{_copy("copy.f59dade32a4e", { defaultValue: " Log out and use my wallet to sign in" })}</span>
          )}
        </button>
      </DialogContent>
    </Dialog>
  );
}
