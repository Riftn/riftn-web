import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkPayment, pay, pendingPayment, type Payment } from '../pay';

const wallet = vi.hoisted(() => ({
  payLightningInvoice: vi.fn(), transfer: vi.fn(), resolveSendOutcome: vi.fn(), getLightningSendRequest: vi.fn(),
}));
vi.mock('../wallet', () => ({ openBitcoin: async () => wallet }));

const me = '0xAb';
const invoice: Payment = { id: 'one', kind: 'invoice', to: 'lnbc1', sats: 500, maxFee: 3, label: 'lnbc1' };
const spark: Payment = { ...invoice, kind: 'spark', to: 'spark1' };
const named = (name: string) => Object.assign(new Error(name), { name });

beforeEach(() => { localStorage.clear(); Object.values(wallet).forEach(fn => fn.mockReset()); });

describe('a payment', () => {
  it('goes out under its own id and is forgotten once paid', async () => {
    wallet.payLightningInvoice.mockImplementation(async () => {
      expect(pendingPayment(me, 'MAINNET')?.id).toBe('one');
      return { id: 'r', encodedInvoice: 'lnbc1', status: 'LIGHTNING_PAYMENT_SUCCEEDED' };
    });
    await expect(pay(me, 'MAINNET', invoice)).resolves.toBe('done');
    expect(wallet.payLightningInvoice).toHaveBeenCalledWith({ invoice: 'lnbc1', maxFeeSats: 3, transferId: 'one', amountSatsToSend: undefined });
    expect(pendingPayment(me, 'MAINNET')).toBeNull();
  });
  it('stays on record while Lightning works on it', async () => {
    wallet.payLightningInvoice.mockResolvedValue({ id: 'r', encodedInvoice: 'lnbc1', status: 'CREATED' });
    await expect(pay(me, 'MAINNET', invoice)).resolves.toBe('waiting');
    const kept = pendingPayment(me, 'MAINNET')!;
    expect(kept.requestId).toBe('r');
    wallet.getLightningSendRequest.mockResolvedValue({ status: 'LIGHTNING_PAYMENT_FAILED' });
    await expect(checkPayment(me, 'MAINNET', kept)).resolves.toBe('failed');
    expect(pendingPayment(me, 'MAINNET')).toBeNull();
  });
  it('is never offered again when an error leaves its end unknown', async () => {
    wallet.transfer.mockRejectedValue(named('SparkSendOutcomeUnknownError'));
    wallet.resolveSendOutcome.mockResolvedValue({ kind: 'unknown' });
    await expect(pay(me, 'MAINNET', spark)).resolves.toBe('waiting');
    wallet.resolveSendOutcome.mockRejectedValue(new Error('offline'));
    await expect(pay(me, 'MAINNET', spark)).resolves.toBe('waiting');
    expect(pendingPayment(me, 'MAINNET')?.id).toBe('one');
  });
  it('may be made again once Spark says it did not leave', async () => {
    wallet.transfer.mockRejectedValue(new Error('refused'));
    wallet.resolveSendOutcome.mockResolvedValue({ kind: 'notSent' });
    await expect(pay(me, 'MAINNET', spark)).rejects.toThrow('refused');
    expect(pendingPayment(me, 'MAINNET')).toBeNull();
  });
  it('that was refused before signing leaves nothing behind', async () => {
    wallet.payLightningInvoice.mockRejectedValue(named('SparkValidationError'));
    await expect(pay(me, 'MAINNET', invoice)).rejects.toThrow();
    expect(wallet.resolveSendOutcome).not.toHaveBeenCalled();
    expect(pendingPayment(me, 'MAINNET')).toBeNull();
  });
  it('is found again after a reload', async () => {
    wallet.resolveSendOutcome.mockResolvedValue({ kind: 'committed', transfer: { userRequest: { id: 'r', status: 'TRANSFER_COMPLETED' } } });
    await expect(checkPayment(me, 'MAINNET', invoice)).resolves.toBe('done');
  });
});
