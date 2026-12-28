/**
 * The "Connect wallet" step.
 *
 * The rows are drawn straight away. RainbowKit and wagmi (~400 KB that has to
 * be evaluated, not merely downloaded) load behind them in LoginWalletKit, for
 * the two rows that need them. People used to look at an empty box until all
 * of it had run. A tap that beats the kit is kept, with its spinner showing,
 * and carried out as soon as the kit is up.
 */
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, Loader2 } from 'lucide-react';
import ChevronRight from '@/components/ui/cut-icons/next';
import { Button } from '@/components/ui/button';
import { isMobileDevice, isWalletInAppBrowser } from '@/lib/web3auth';
import { hasSafePal } from '@/lib/wallet-connectors';
import { METAMASK_LOGO, SAFEPAL_LOGO, TRUST_LOGO } from './wallet-logos';
import phantomLogo from '@/assets/phantom-logo.png';
import type { KitWallet } from './LoginWalletKit';

const loadKit = () => Promise.all([
  import('./LoginWalletKit'),
  import('@/components/app/WagmiScope'),
]).then(([{ LoginWalletKit }, { WagmiScope }]) => ({
  default: (props: React.ComponentProps<typeof LoginWalletKit>) => (
    <WagmiScope><LoginWalletKit {...props} /></WagmiScope>
  ),
}));
const Kit = lazy(loadKit);

/** The pointer is on the way in: start the wallet code before the tap lands. */
export function warmWalletKit(): void {
  void loadKit().catch(() => {});
  void import('@/lib/wagmi-wallets').catch(() => {});
}

const WalletConnectIcon = () => (
  <svg className="!size-5" width="20" height="20" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="28" height="28" rx="14" fill="#3B99FC"/>
    <path d="M8.18 11.3C11.4 8.1 16.6 8.1 19.82 11.3l.4.39c.16.16.16.42 0 .58l-1.26 1.24a.21.21 0 01-.29 0l-.55-.54a5.58 5.58 0 00-7.8 0l-.59.58a.21.21 0 01-.29 0L8.2 11.88a.41.41 0 010-.58zm11.8 2.54 1.12 1.1c.16.16.16.42 0 .58l-5.08 4.98a.42.42 0 01-.58 0L12 17.06a.1.1 0 00-.15 0l-3.46 3.44a.42.42 0 01-.58 0L2.74 15.52a.41.41 0 010-.58l1.12-1.1c.16-.16.42-.16.58 0l3.46 3.44c.04.04.11.04.15 0l3.46-3.44c.16-.16.42-.16.58 0l3.46 3.44c.04.04.11.04.15 0l3.46-3.44c.16-.16.42-.16.58 0z" fill="white"/>
  </svg>
);

const walletButtonClass = "w-full h-12 bg-white/10 hover:bg-white/15 text-white rounded-xl flex items-center justify-start gap-3 border border-white/10 px-4";

export type WalletId = 'metamask' | 'phantom' | 'trust' | 'safepal';

/** A wallet found on this machine that isn't one of the named buttons. */
export interface DiscoveredWallet {
  /** wagmi connector id — also what gets passed back to connect with. */
  id: string;
  name: string;
  /** The extension's own icon, as announced over EIP-6963. */
  icon?: string;
}

interface LoginWalletsStepProps {
  isConnecting: boolean;
  activeProvider: string | null;
  /** Everything else installed here, discovered rather than hardcoded. */
  discoveredWallets?: DiscoveredWallet[];
  onWalletConnect: (wallet: WalletId, connect: () => void) => void;
  onDiscoveredWalletConnect?: (connectorId: string) => void;
  onWalletConnectConnect: (connect: () => void) => void;
  /** Phone sheet: importing a key lives here, under the one Wallet button. */
  onImportWallet?: () => void;
}

const direct = () => {};

export function LoginWalletsStep({
  isConnecting,
  activeProvider,
  discoveredWallets = [],
  onWalletConnect,
  onDiscoveredWalletConnect,
  onWalletConnectConnect,
  onImportWallet,
}: LoginWalletsStepProps) {
  const { t } = useTranslation();
  // The row waiting for RainbowKit. Everything else connects through wagmi
  // directly (connectWithWallet loads what it needs).
  const [queued, setQueued] = useState<KitWallet | null>(null);
  const active = queued ?? (isConnecting ? activeProvider : null);

  const row = (id: string, icon: ReactNode, name: string, onClick: () => void) => (
    <Button key={id} variant="secondary" disabled={isConnecting} onClick={onClick} className={walletButtonClass}>
      <span className="flex size-5 flex-shrink-0 items-center justify-center">
        {active === id ? <Loader2 className="animate-spin" /> : icon}
      </span>
      <span className="flex-1 text-left truncate">{name}</span>
      <ChevronRight className="w-4 h-4 text-white/40" />
    </Button>
  );
  const logo = (src: string) => <img src={src} width="20" height="20" alt="" className="flex-shrink-0 rounded-full object-contain" />;

  return (
    <div>
      <Suspense fallback={null}>
        <Kit
          queued={queued}
          onTaken={() => setQueued(null)}
          onConnect={(wallet, connect) => {
            if (wallet === 'walletconnect') onWalletConnectConnect(connect);
            else onWalletConnect(wallet, connect);
          }}
        />
      </Suspense>
      <div className="space-y-3">
        {row('metamask', logo(METAMASK_LOGO), 'MetaMask', () => onWalletConnect('metamask', direct))}
        {row('phantom', logo(phantomLogo), t('copy.08b6a3efc2b5', { defaultValue: 'Phantom' }), () => onWalletConnect('phantom', direct))}
        {/* Always Trust's own connector: on a phone outside a wallet browser it
            hands off to the Trust app over WalletConnect and comes back here,
            and that hand-off is RainbowKit's. */}
        {row('trust', logo(TRUST_LOGO), t('copy.2ef54eee0edd', { defaultValue: 'Trust Wallet' }), () => {
          if (isMobileDevice() && !isWalletInAppBrowser()) setQueued('trust');
          else onWalletConnect('trust', direct);
        })}
        {row('safepal', logo(SAFEPAL_LOGO), 'SafePal', () => {
          // Not in this browser: its app opens on a phone, a code to scan shows on a computer.
          if (hasSafePal()) onWalletConnect('safepal', direct);
          else setQueued('safepal');
        })}
        {/*
          Everything else this browser announced over EIP-6963. wagmi has been
          discovering these all along — the sheet simply threw them away and
          offered three names, so a Rabby or Coinbase user had to know that
          "MetaMask" would sometimes reach their wallet and sometimes reach
          whichever extension won the injection race.
        */}
        {discoveredWallets.map((wallet) => row(
          wallet.id,
          wallet.icon ? logo(wallet.icon) : <div className="w-5 h-5 flex-shrink-0 rounded-full bg-white/10" />,
          wallet.name,
          () => onDiscoveredWalletConnect?.(wallet.id),
        ))}
        {row('walletconnect', <div className="flex-shrink-0"><WalletConnectIcon /></div>, 'WalletConnect', () => setQueued('walletconnect'))}
        {onImportWallet && row('import', <KeyRound className="w-5 h-5 flex-shrink-0" />, t('copy.a865110e919b', { defaultValue: 'Import wallet' }), onImportWallet)}
        {isMobileDevice() && (
          <p className="mt-2 px-2 text-center text-xs text-zinc-400">{t('loginModal.walletInfoMobile')}</p>
        )}
      </div>
    </div>
  );
}

export default LoginWalletsStep;
