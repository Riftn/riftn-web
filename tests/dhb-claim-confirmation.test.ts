import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hash = '0x' + 'a'.repeat(64);
const wallet = '0x' + 'b'.repeat(40);
const stored = { purpose: 'social', wallet_address: wallet, chain: 'App', dhb: 25 };
const duplicate = { status: 409, error: { code: '23505' } };
const unavailable = { status: 503, error: { code: 'unavailable' } };

function ledger() {
  const insert = vi.fn().mockResolvedValue(duplicate);
  const maybeSingle = vi.fn().mockResolvedValue({ data: stored, error: null });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ insert, select });
  const submit = async () => {
    const { claimDhbPayment } = await import('../supabase/functions/_shared/dhb-transfer');
    return claimDhbPayment(hash, wallet, 25, 'social', { from });
  };
  return { submit, insert, maybeSingle, eq, from };
}

describe('payment claim confirmation', () => {
  beforeEach(() => {
    vi.stubGlobal('Deno', { env: { get: () => undefined } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ paid: true, purpose: 'social', amount: 25 }),
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('accepts a confirmed write without a second request to the ledger', async () => {
    const db = ledger();
    db.insert.mockResolvedValueOnce({ status: 201, error: null });
    await expect(db.submit()).resolves.toMatchObject({ ok: true, hash });
    expect(db.from).toHaveBeenCalledWith('dhb_payment_claims');
    expect(db.insert).toHaveBeenCalledWith({ tx_hash: hash, ...stored });
    expect(db.maybeSingle).not.toHaveBeenCalled();
  });

  it('reuses the original receipt after a missing claim and recovery', async () => {
    const db = ledger();
    db.insert.mockResolvedValueOnce(unavailable).mockResolvedValueOnce({ status: 201, error: null });
    db.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(db.submit()).resolves.toMatchObject({ ok: false });
    await expect(db.submit()).resolves.toMatchObject({ ok: true, hash });
    expect(db.insert.mock.calls[0]).toEqual(db.insert.mock.calls[1]);
    expect(db.eq).toHaveBeenCalledWith('tx_hash', hash);
  });

  it('allows the same confirmed claim after a lost response or a duplicate', async () => {
    const db = ledger();
    db.insert.mockRejectedValueOnce(new Error('timeout'));
    await expect(db.submit()).resolves.toMatchObject({ ok: true, hash });
    await expect(db.submit()).resolves.toMatchObject({ ok: true, hash });
  });

  it('stops when the claim cannot be confirmed', async () => {
    const db = ledger();
    db.insert.mockResolvedValueOnce(unavailable).mockRejectedValueOnce(new Error('timeout'));
    db.maybeSingle.mockResolvedValueOnce({ data: stored, error: unavailable.error })
      .mockRejectedValueOnce(new Error('timeout'));
    await expect(db.submit()).resolves.toMatchObject({ ok: false });
    await expect(db.submit()).resolves.toMatchObject({ ok: false });
  });

  it.each([{ purpose: 'ads' }, { wallet_address: 'other' }, { chain: 'Base' }, { dhb: 26 }])(
    'refuses a mismatch in the existing claim %o', async change => {
      const db = ledger();
      db.maybeSingle.mockResolvedValueOnce({ data: { ...stored, ...change }, error: null });
      await expect(db.submit()).resolves.toMatchObject({ ok: false });
    },
  );
});
