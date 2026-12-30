import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConnectionLostError, sendAgainWhenLost } from '../send-again';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('sends again after a dropped connection', async () => {
  const send = vi.fn().mockRejectedValueOnce(new ConnectionLostError('lost')).mockResolvedValue('posted');
  const done = sendAgainWhenLost(send);
  await vi.advanceTimersByTimeAsync(3_000);
  await expect(done).resolves.toBe('posted');
  expect(send).toHaveBeenCalledTimes(2);
});

it('gives up after three more tries', async () => {
  const send = vi.fn().mockImplementation(async () => { throw new ConnectionLostError('lost'); });
  const done = expect(sendAgainWhenLost(send)).rejects.toThrow('lost');
  await vi.advanceTimersByTimeAsync(31_000);
  await done;
  expect(send).toHaveBeenCalledTimes(4);
});

it('waits for the signal to come back', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const send = vi.fn().mockRejectedValueOnce(new ConnectionLostError('lost')).mockResolvedValue('posted');
  const done = sendAgainWhenLost(send);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(send).toHaveBeenCalledTimes(1);
  online.mockReturnValue(true);
  await vi.advanceTimersByTimeAsync(500);
  await expect(done).resolves.toBe('posted');
});

it('never repeats a refusal from the server', async () => {
  const send = vi.fn().mockRejectedValue(new Error('Too big'));
  await expect(sendAgainWhenLost(send)).rejects.toThrow('Too big');
  expect(send).toHaveBeenCalledTimes(1);
});
