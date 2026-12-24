import type { ColdWalletStatus } from '@/lib/api/dehub/cold-wallet';
import { BASE_CHAIN_ID } from '@/lib/contracts/dhb-token';
import type { ColdCoin } from '@/lib/wallet/cold-wallet';
import { DEFAULT_TOKENS } from '@/lib/wallet/tokens';
import { ColdWalletSettings, type ColdWalletStep } from './ColdWalletSettings';

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const linked: ColdWalletStatus = {
  wallet: '0x9f2c41d7be08a35516c2e47fb1d0a93c5e7b8a21', linkedAt: inDays(-20),
  recovery: { enabled: true, usableFrom: inDays(-13) }, incoming: null, outgoing: null,
};
const none: ColdWalletStatus = { wallet: null, linkedAt: null, recovery: { enabled: false, usableFrom: null }, incoming: null, outgoing: null };
const rift = DEFAULT_TOKENS[BASE_CHAIN_ID].find(token => token.symbol === 'DHB');
const coins: ColdCoin[] = [
  { address: '0x0', symbol: 'ETH', name: 'Ethereum', decimals: 18, balance: 412_000_000_000_000_000n, formattedBalance: '0.412', isNative: true, chainId: BASE_CHAIN_ID, paused: false },
  { address: rift?.address ?? '', symbol: 'DHB', name: 'Riftn', decimals: 18, balance: 12_500n * 10n ** 18n, formattedBalance: '12500', chainId: BASE_CHAIN_ID, paused: true },
];
const steps: ColdWalletStep[] = ['link', 'home', 'send', 'move', 'unlink', 'recovery', 'code', 'recover', 'waiting'];

/** State gallery: `?coldwallet=<step>`, or `alert` for the warning above the row. */
export function ColdWalletGallery({ step }: { step: string | null }) {
  const at = steps.find(item => item === step) ?? 'home';
  const status: ColdWalletStatus = step === 'alert' ? { ...linked, incoming: { startedAt: inDays(-1), readyAt: inDays(6) } }
    : at === 'waiting' ? { ...none, outgoing: { username: 'mia', readyAt: inDays(6), expiresAt: inDays(36), ready: false } }
    : at === 'link' || at === 'recover' ? none : linked;
  return (
    <section data-cold-wallet-gallery className="mb-5 max-w-xl">
      <ColdWalletSettings key={step} preview={{ step: at, status, coins, code: 'K7QMD-2XWPA-R4TNH-6JZVE', closed: step === 'alert' }} />
    </section>
  );
}
