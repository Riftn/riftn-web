import type { BitcoinNetwork } from './request';
import { openBitcoin } from './wallet';

export type PayOutcome = 'waiting' | 'done' | 'failed';

/** One payment. The id is made before anything is sent, so asking again never pays twice. */
export interface Payment {
  id: string;
  kind: 'invoice' | 'spark';
  to: string;
  sats: number;
  /** The invoice left the amount to the payer. */
  open?: boolean;
  maxFee: number;
  /** What the member typed, for the screen. */
  label: string;
  requestId?: string;
}

const PAID = ['LIGHTNING_PAYMENT_SUCCEEDED', 'PREIMAGE_PROVIDED', 'PREIMAGE_PROVIDING_FAILED', 'TRANSFER_COMPLETED'];
const NOT_PAID = ['LIGHTNING_PAYMENT_FAILED', 'USER_TRANSFER_VALIDATION_FAILED', 'PENDING_USER_SWAP_RETURN', 'USER_SWAP_RETURNED', 'USER_SWAP_RETURN_FAILED'];

export function lightningOutcome(status: string): PayOutcome {
  return PAID.includes(status) ? 'done' : NOT_PAID.includes(status) ? 'failed' : 'waiting';
}

const key = (owner: string, network: BitcoinNetwork) => `riftn.bitcoin.pending.${network}.${owner.toLowerCase()}`;

/** A payment whose end was never seen, kept across reloads. */
export function pendingPayment(owner: string, network: BitcoinNetwork): Payment | null {
  try { return JSON.parse(localStorage.getItem(key(owner, network)) ?? 'null'); } catch { return null; }
}

function keep(owner: string, network: BitcoinNetwork, payment: Payment | null) {
  if (payment) localStorage.setItem(key(owner, network), JSON.stringify(payment));
  else localStorage.removeItem(key(owner, network));
}

export async function estimateFee(owner: string, network: BitcoinNetwork, invoice: string, sats?: number): Promise<number> {
  const wallet = await openBitcoin(owner, network);
  return wallet.getLightningSendFeeEstimate({ encodedInvoice: invoice, amountSats: sats });
}

export async function pay(owner: string, network: BitcoinNetwork, payment: Payment): Promise<PayOutcome> {
  const wallet = await openBitcoin(owner, network);
  // Written down first. Without it a reload could not tell this was ever sent.
  keep(owner, network, payment);
  try {
    if (payment.kind === 'spark') {
      await wallet.transfer({ receiverSparkAddress: payment.to, amountSats: payment.sats, transferId: payment.id });
      keep(owner, network, null);
      return 'done';
    }
    const request = await wallet.payLightningInvoice({
      invoice: payment.to, maxFeeSats: payment.maxFee, transferId: payment.id,
      amountSatsToSend: payment.open ? payment.sats : undefined,
    });
    if (!('encodedInvoice' in request)) { keep(owner, network, null); return 'done'; }
    keep(owner, network, { ...payment, requestId: request.id });
    return settle(owner, network, lightningOutcome(request.status));
  } catch (error) {
    // Refused before anything was signed: too little bitcoin, a broken invoice.
    if ((error as Error)?.name === 'SparkValidationError') { keep(owner, network, null); throw error; }
    // Any other error is not proof that nothing left. Only Spark can say so.
    const outcome = await checkPayment(owner, network, payment).catch((): PayOutcome => 'waiting');
    if (outcome === 'failed') throw error;
    return outcome;
  }
}

function settle(owner: string, network: BitcoinNetwork, outcome: PayOutcome): PayOutcome {
  if (outcome !== 'waiting') keep(owner, network, null);
  return outcome;
}

/** What became of a payment. 'failed' means it did not leave and may be made again. */
export async function checkPayment(owner: string, network: BitcoinNetwork, payment: Payment): Promise<PayOutcome> {
  const wallet = await openBitcoin(owner, network);
  if (payment.requestId) {
    const request = await wallet.getLightningSendRequest(payment.requestId);
    return settle(owner, network, request ? lightningOutcome(request.status) : 'waiting');
  }
  const result = await wallet.resolveSendOutcome(payment.id);
  if (result.kind === 'notSent') return settle(owner, network, 'failed');
  if (result.kind === 'unknown') return 'waiting';
  if (payment.kind === 'spark') return settle(owner, network, 'done');
  // The bitcoin left for Lightning, which can still hand it back.
  const sent = result.transfer.userRequest as { id?: string; status?: string } | undefined;
  if (!sent?.id || !sent.status) return 'waiting';
  keep(owner, network, { ...payment, requestId: sent.id });
  return settle(owner, network, lightningOutcome(sent.status));
}
