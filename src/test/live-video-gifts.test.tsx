import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StreamGiftBroadcast, StreamPaidGift } from '@/lib/api/dehub/stream-presence';
import type { GiftCelebration } from '@/components/app/live/GiftAnimationOverlay';

const room: { streamId?: string | null; on?: boolean; gift?: (gift: StreamGiftBroadcast) => void; paid?: (gift: StreamPaidGift) => void } = {};
let overlay: unknown;

vi.mock('@/hooks/use-stream-gifts', () => ({
  useStreamGifts: (streamId: string, on: boolean, gift: (g: StreamGiftBroadcast) => void, paid: (g: StreamPaidGift) => void) => {
    Object.assign(room, { streamId, on, gift, paid });
  },
}));
vi.mock('@/hooks/use-stream-overlay', () => ({ useStreamOverlay: () => ({ data: overlay }) }));
vi.mock('@/lib/live/gift-engine', () => ({ warmGiftEngine: vi.fn(), loadGiftEngine: vi.fn() }));
vi.mock('@/components/app/live/GiftShow', () => ({
  GiftShow: ({ items }: { items: GiftCelebration[] }) => <ul>{items.map((item) => <li key={item.id}>{`${item.username ?? 'someone'} ${item.amount} ${item.message ?? ''}`.trim()}</li>)}</ul>,
}));

import LiveVideoGifts from '@/components/app/live/LiveVideoGifts';
import { noteSentGift, playSentGift } from '@/lib/live/sent-gifts';

const CREATOR = '0x00000000000000000000000000000000000000Aa';
const inView = () => vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 100, right: 390, bottom: 320, width: 390, height: 220, x: 0, y: 100, toJSON: () => ({}) });

describe('gifts on a live video in the feed', () => {
  beforeEach(() => { overlay = undefined; });

  it('plays the room\'s gifts on the picture while it is watched', () => {
    render(<LiveVideoGifts streamId="s1" creatorId={CREATOR} watching onTop />);
    expect(room).toMatchObject({ streamId: 's1', on: true });
    act(() => room.gift?.({ amount: 10000, username: 'mal', message: 'gg', transactionHash: 'app:send:0xbb:w-other' }));
    expect(screen.getByText('mal 10000 gg')).toBeTruthy();
  });

  it('plays a gift sent from this tab on the video, once: the room\'s copy of it is dropped', () => {
    inView();
    render(<LiveVideoGifts streamId="s1" creatorId={CREATOR} watching onTop />);
    noteSentGift('w-mine-1');
    act(() => playSentGift({ amount: 25000, username: 'You' }, CREATOR.toLowerCase()));
    act(() => room.gift?.({ amount: 25000, username: 'mal', transactionHash: 'app:send:0xbb:w-mine-1' }));
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['You 25000']);
    vi.restoreAllMocks();
  });

  it('leaves the gift to the whole window when the live\'s own page covers the card', () => {
    inView();
    render(<LiveVideoGifts streamId="s1" creatorId={CREATOR} watching={false} onTop={false} />);
    act(() => playSentGift({ amount: 1000, username: 'You' }, CREATOR));
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    vi.restoreAllMocks();
  });

  it('keeps the creator\'s alert rules for the room\'s gifts', () => {
    overlay = { renderIn: 'app', controls: { alertsPaused: false }, widgets: [{ id: '1', kind: 'tip_alert', enabled: true, settings: { minAmount: 5000, showMessage: false, confirmedOnly: true } }] };
    render(<LiveVideoGifts streamId="s1" creatorId={CREATOR} watching onTop />);
    // Too small for this creator's alert, and not yet paid.
    act(() => room.gift?.({ amount: 1000, username: 'small', transactionHash: 't1' }));
    act(() => room.paid?.({ paidAmount: 1000, transactionHash: 't1' }));
    act(() => room.gift?.({ amount: 9000, username: 'big', message: 'hidden words', transactionHash: 't2' }));
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    act(() => room.paid?.({ paidAmount: 9000, transactionHash: 't2' }));
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['big 9000']);
  });
});
