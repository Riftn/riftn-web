import { beforeEach, describe, expect, it, vi } from 'vitest';

const tip = vi.fn();
let made = 0;
vi.mock('@/lib/api/dehub/app-tokens', () => ({
  tipWithAppTokens: (input: unknown) => tip(input),
  newAppTokenKey: () => `key-${++made}`,
}));

import { payInChat, settleChatPayment } from './chat-token-pay';

const buy = (ref: string, amount = 100) => payInChat({ ref, to: '0xabc', amount });
const keys = () => tip.mock.calls.map(([input]) => input.key);

beforeEach(() => { tip.mockReset(); tip.mockResolvedValue({ receipt: 'app:r', balance: '5' }); });

describe('paying in a chat', () => {
  it('sends the exact amount to the other person', async () => {
    expect(await buy('a', 0.29)).toEqual({ receipt: 'app:r', balance: '5' });
    expect(tip).toHaveBeenCalledWith(expect.objectContaining({ to: '0xabc', amount: '0.29' }));
    await buy('a2', 5000);
    expect(tip).toHaveBeenLastCalledWith(expect.objectContaining({ amount: '5000' }));
  });

  it('reuses the key when the answer never came', async () => {
    tip.mockRejectedValueOnce(new Error('Failed to fetch'));
    await expect(buy('b')).rejects.toThrow();
    await buy('b');
    expect(keys()[0]).toBe(keys()[1]);
  });

  it('starts over after the server refused', async () => {
    tip.mockRejectedValueOnce(Object.assign(new Error('Not enough'), { httpStatus: 402 }));
    await expect(buy('c')).rejects.toThrow('Not enough');
    await buy('c');
    expect(keys()[0]).not.toBe(keys()[1]);
  });

  it('never pays twice for one thing, and pays again once it is settled', async () => {
    await buy('d');
    await buy('d');
    expect(tip).toHaveBeenCalledTimes(1);
    settleChatPayment('d');
    await buy('d');
    expect(tip).toHaveBeenCalledTimes(2);
  });
});
