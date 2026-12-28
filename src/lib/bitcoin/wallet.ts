import type { SparkWallet } from '@buildonspark/spark-sdk';
import { WALLET_LOCK_CHANGED_EVENT, getDerivedBitcoinWords, isWalletUnlocked } from '@/lib/smart-wallet';
import { BITCOIN_ACCOUNT } from './derive';
import type { BitcoinNetwork } from './request';

/** Spending money only: new requests stop once the wallet would hold more. */
export const MOST_SATS = 100_000;

let opened: { key: string; wallet: Promise<SparkWallet> } | null = null;

function close() {
  const last = opened;
  opened = null;
  void last?.wallet.then(wallet => wallet.cleanupConnections()).catch(() => undefined);
}

if (typeof window !== 'undefined') {
  window.addEventListener(WALLET_LOCK_CHANGED_EVENT, () => { if (!isWalletUnlocked()) close(); });
}

/** The member's Spark wallet. Loaded on first use only: the package is large. */
export async function openBitcoin(owner: string, network: BitcoinNetwork): Promise<SparkWallet> {
  const words = await getDerivedBitcoinWords();
  const key = `${network}:${owner.toLowerCase()}`;
  if (opened?.key === key) return opened.wallet;
  close();
  const wallet = import('@buildonspark/spark-sdk')
    .then(({ SparkWallet: Spark }) => Spark.initialize({ mnemonicOrSeed: words, accountNumber: BITCOIN_ACCOUNT, options: { network } }))
    .then(result => result.wallet);
  opened = { key, wallet };
  wallet.catch(() => { if (opened?.wallet === wallet) opened = null; });
  return wallet;
}

const balanceKey = (owner: string, network: BitcoinNetwork) => `riftn.bitcoin.balance.${network}.${owner.toLowerCase()}`;

/** The balance last seen on this device, shown until Spark answers. */
export function lastBalance(owner: string, network: BitcoinNetwork): number | null {
  try {
    const saved = localStorage.getItem(balanceKey(owner, network));
    return saved === null ? null : Number(saved);
  } catch {
    return null;
  }
}

export async function readBalance(owner: string, network: BitcoinNetwork): Promise<number> {
  const wallet = await openBitcoin(owner, network);
  const sats = Number((await wallet.getBalance()).satsBalance.available);
  try { localStorage.setItem(balanceKey(owner, network), String(sats)); } catch { /* storage may be full */ }
  return sats;
}

export async function makeInvoice(owner: string, network: BitcoinNetwork, sats: number, memo?: string) {
  const wallet = await openBitcoin(owner, network);
  const request = await wallet.createLightningInvoice({ amountSats: sats, memo: memo || undefined, expirySeconds: 86_400 });
  return { id: request.id, invoice: request.invoice.encodedInvoice };
}

export async function invoicePaid(owner: string, network: BitcoinNetwork, id: string): Promise<boolean> {
  const wallet = await openBitcoin(owner, network);
  const status = (await wallet.getLightningReceiveRequest(id))?.status;
  return status === 'TRANSFER_COMPLETED' || status === 'LIGHTNING_PAYMENT_RECEIVED' || status === 'PAYMENT_PREIMAGE_RECOVERED';
}
