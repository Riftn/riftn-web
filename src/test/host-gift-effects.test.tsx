import { act, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { IncomingGift } from '@/hooks/use-gift-animations';

let tip: (gift: IncomingGift & { transactionHash?: string }) => void = () => {};
vi.mock('@/hooks/use-stream-gifts', () => ({ useStreamGifts: (_id: string, _on: boolean, onGift: typeof tip) => { tip = onGift; } }));
vi.mock('@/lib/live/gift-engine', () => ({ warmGiftEngine: () => {} }));
vi.mock('@/components/app/live/GiftShow', () => ({ GiftShow: () => null }));
vi.mock('@/components/app/live/TipCoinFlight', () => ({ TipCoinFlight: ({ items }: { items: { amount: number }[] }) => <p>{items.map((i) => i.amount).join(' ')}</p> }));
import { HostGiftEffects } from '@/components/app/live/HostGiftEffects';

const away = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
};
afterEach(() => { delete (document as unknown as { hidden?: boolean }).hidden; });

it('keeps the newest gifts for a streamer who is in another window', () => {
  const { container } = render(<HostGiftEffects streamId="s" lift="0" />);
  act(() => tip({ amount: 100, transactionHash: 'a' }));
  expect(container.textContent).toBe('100');
  act(() => { away(true); tip({ amount: 200, transactionHash: 'b' }); tip({ amount: 300, transactionHash: 'c' }); tip({ amount: 500, transactionHash: 'd' }); });
  expect(container.textContent).toBe('100');
  act(() => away(false));
  expect(container.textContent).toBe('300 500');
});
