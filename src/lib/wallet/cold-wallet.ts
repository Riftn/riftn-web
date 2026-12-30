/**
 * Talking to an outside wallet WITHOUT signing in as it.
 *
 * The session's own connection (wagmi) treats any other address as an account
 * switch, so nothing here touches it: browser wallets are asked directly, and
 * phone or hardware wallets get a WalletConnect session of their own, stored
 * under its own name.
 */
import { Interface, parseUnits } from 'ethers';
import { BASE_CHAIN_ID } from '@/lib/contracts/dhb-token';
import { getAllTokenBalances, type WalletToken } from '@/lib/wallet/tokens';
import { walletRpc } from '@/lib/wallet/rpc';
import { keepRelayAwake, prepareWalletRelay, waitForWalletSignature } from '@/lib/wallet-relay';

export interface OutsideProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<any>;
}
export interface BrowserWallet { id: string; name: string; icon?: string; provider: OutsideProvider }

const BASE_HEX = `0x${BASE_CHAIN_ID.toString(16)}`;

/** Every wallet extension in this browser that announces itself. */
export function findBrowserWallets(waitMs = 250): Promise<BrowserWallet[]> {
  return new Promise(resolve => {
    const found = new Map<string, BrowserWallet>();
    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.info?.uuid && detail.provider) {
        found.set(detail.info.rdns || detail.info.uuid, {
          id: detail.info.rdns || detail.info.uuid, name: detail.info.name, icon: detail.info.icon, provider: detail.provider,
        });
      }
    };
    window.addEventListener('eip6963:announceProvider', onAnnounce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    setTimeout(() => {
      window.removeEventListener('eip6963:announceProvider', onAnnounce);
      const plain = (window as any).ethereum as OutsideProvider | undefined;
      // A wallet's own in-app browser may not announce itself.
      if (!found.size && plain?.request) found.set('injected', { id: 'injected', name: 'Wallet', provider: plain });
      resolve([...found.values()]);
    }, waitMs);
  });
}

const PAIR_LINK_MS = 40_000;
/** Hardware wallets take a while to read a message out and sign it. */
const SIGN_MS = 5 * 60_000;
let session: any = null;

/**
 * An address the wallet approved, with a chain it approved it on. Read from the
 * session itself: the provider follows whichever network the wallet shows, and
 * when that is one it did not approve here it reports no address and refuses to
 * ask for a signature.
 */
function approvedAccount(provider: any): { chain: string; address: string } | null {
  const accounts: string[] = provider?.session?.namespaces?.eip155?.accounts ?? [];
  const [space, id, address] = accounts[0]?.split(':') ?? [];
  return address ? { chain: `${space}:${id}`, address: address.toLowerCase() } : null;
}

function askToSign(provider: any, params: unknown): Promise<string> {
  const chainId = approvedAccount(provider)?.chain;
  const client = provider?.signer?.client;
  if (!chainId || !client) return provider.request({ method: 'personal_sign', params });
  return client.request({ topic: provider.session.topic, chainId, request: { method: 'personal_sign', params } });
}

/** The linked wallet app's own link, to bring it forward on a phone. */
export function outsideWalletLink(): string | null {
  const redirect = session?.session?.peer?.metadata?.redirect;
  return redirect?.universal || redirect?.native || null;
}

/** Phone and hardware wallets. `onLink` gets the pairing link to show as a QR code. */
export async function connectByWalletConnect(onLink: (uri: string) => void): Promise<OutsideProvider> {
  const [{ EthereumProvider }, { WALLET_CONNECT_PROJECT_ID }] = await Promise.all([
    import('@walletconnect/ethereum-provider'), import('@/lib/wagmi'),
  ]);
  await forgetWalletConnect();
  session = await EthereumProvider.init({
    projectId: WALLET_CONNECT_PROJECT_ID,
    // Base, BNB Chain (where most people hold their tokens) and Ethereum.
    optionalChains: [BASE_CHAIN_ID, 56, 1],
    showQrModal: false,
    customStoragePrefix: 'riftn-cold',
    metadata: { name: 'Riftn', description: 'Riftn', url: window.location.origin, icons: [`${window.location.origin}/icon-192.png`] },
  });
  const mine = session;
  let stuck: ReturnType<typeof setTimeout> | undefined;
  // With no link after this long the pairing service can't be reached.
  const noLink = new Promise<never>((_, reject) => { stuck = setTimeout(() => reject(new Error('no-link')), PAIR_LINK_MS); });
  const linked = new Promise<void>(resolve => mine.on('display_uri', (uri: string) => { clearTimeout(stuck); onLink(uri); resolve(); }));
  const paired = mine.connect();
  const sleep = keepRelayAwake(mine);
  try {
    await Promise.race([Promise.race([linked, paired]), noLink]).finally(() => clearTimeout(stuck));
    await paired;
  } finally { sleep(); }
  return {
    request: async args => {
      if (args.method === 'eth_requestAccounts') {
        const own = approvedAccount(mine);
        return own ? [own.address] : mine.request(args);
      }
      if (!/^(personal_sign|eth_sendTransaction)$/.test(args.method)) return mine.request(args);
      await prepareWalletRelay(mine);
      if (args.method === 'personal_sign') return waitForWalletSignature(() => askToSign(mine, args.params), mine, SIGN_MS);
      // A payment never times out here: it may still go through.
      const awake = keepRelayAwake(mine);
      return mine.request(args).finally(awake);
    },
  };
}

export async function forgetWalletConnect(): Promise<void> {
  const old = session;
  session = null;
  await old?.disconnect?.().catch(() => {});
}

export async function outsideAddress(provider: OutsideProvider): Promise<string> {
  const accounts = await provider.request({ method: 'eth_requestAccounts' }) as string[];
  if (!accounts?.[0]) throw new Error('no-account');
  return accounts[0].toLowerCase();
}

const toHex = (text: string) => `0x${Array.from(new TextEncoder().encode(text), b => b.toString(16).padStart(2, '0')).join('')}`;

export function signOutside(provider: OutsideProvider, address: string, message: string): Promise<string> {
  return provider.request({ method: 'personal_sign', params: [toHex(message), address] });
}

/** Sign with the account's own wallet, whichever kind it is. */
export async function signAsAccount(message: string): Promise<string> {
  const { getActiveProvider } = await import('@/lib/contracts/aa-utils');
  const { provider } = await getActiveProvider(BASE_CHAIN_ID);
  if (provider) {
    const [address] = await provider.request({ method: 'eth_accounts' }) as string[];
    return provider.request({ method: 'personal_sign', params: [toHex(message), address] });
  }
  const [{ getAccount, signMessage }, { wagmiConfig }] = await Promise.all([import('@wagmi/core'), import('@/lib/wagmi')]);
  const { address } = getAccount(wagmiConfig);
  if (!address) throw new Error('no-account');
  return signMessage(wagmiConfig, { account: address, message });
}

/** paused() on a token that can be switched off; anything without it can move. */
export async function coinPaused(token: string): Promise<boolean> {
  try {
    return BigInt(await walletRpc(BASE_CHAIN_ID, 'eth_call', [{ to: token, data: '0x5c975abb' }, 'latest'])) === 1n;
  } catch { return false; }
}

export interface ColdCoin extends WalletToken { paused: boolean }

/** What a wallet holds on Base: ETH and our own token always, the rest when there is some. */
export async function readBaseCoins(address: string): Promise<ColdCoin[]> {
  const all = await getAllTokenBalances(address, BASE_CHAIN_ID);
  const shown = all.filter(coin => coin.isNative || coin.symbol === 'DHB' || coin.balance > 0n)
    .sort((a, b) => Number(!!b.isNative) - Number(!!a.isNative));
  return Promise.all(shown.map(async coin => ({
    ...coin, paused: !coin.isNative && coin.symbol === 'DHB' ? await coinPaused(coin.address) : false,
  })));
}

const erc20 = new Interface(['function transfer(address to, uint256 amount) returns (bool)']);

/** Move coins from the outside wallet. It asks its owner, and pays its own network fee. */
export async function sendFromOutside(provider: OutsideProvider, from: string, to: string, coin: WalletToken, amount: string): Promise<string> {
  const chain = await provider.request({ method: 'eth_chainId' });
  if (Number(chain) !== BASE_CHAIN_ID) {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: BASE_HEX }] });
    if (Number(await provider.request({ method: 'eth_chainId' })) !== BASE_CHAIN_ID) throw new Error('wrong-network');
  }
  const units = parseUnits(amount, coin.decimals);
  const tx = coin.isNative
    ? { from, to, value: `0x${units.toString(16)}` }
    : { from, to: coin.address, data: erc20.encodeFunctionData('transfer', [to, units]) };
  return provider.request({ method: 'eth_sendTransaction', params: [{ ...tx, chainId: BASE_HEX }] });
}
