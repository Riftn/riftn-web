import { existsSync } from 'node:fs';
import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TipFlow, type TipStage } from '@/components/app/tips/TipFlow';
import { tipKeyPlace } from '@/components/app/tips/tip-key-place';
import { GIFT_TIERS, pickedTier } from '@/lib/live/gift-tiers';
import type { TipVoiceClip } from '@/lib/live/tip-voice';

const GIFT_LADDER = [...GIFT_TIERS].reverse();

vi.mock('@/components/ui/drawer', () => ({
  DrawerTitle: ({ children }: any) => <h2>{children}</h2>,
  DrawerClose: ({ children, ...rest }: any) => <button {...rest}>{children}</button>,
}));

type Options = { gifts?: boolean; note?: boolean; held?: number; onSend?: () => void; voice?: boolean; clip?: boolean };

function Sheet({ gifts = false, note = true, held = 1_000_000, onSend = vi.fn(), voice = false, clip = false }: Options) {
  const [stage, setStage] = useState<TipStage>('pick');
  const [amount, setAmount] = useState('');
  const [apple, setApple] = useState(false);
  const [words, setWords] = useState('');
  const [recorded, setRecorded] = useState<TipVoiceClip | null>(clip ? { blob: new Blob(['x']), url: 'blob:clip', seconds: 7 } : null);
  const parsed = amount.trim() === '' ? NaN : Number(amount);
  return (
    <TipFlow
      stage={stage}
      onStage={setStage}
      face={() => <span />}
      heading="Tip angela"
      line={`You have ${held} Tokens`}
      busy={false}
      gifts={gifts ? {
        tiers: GIFT_LADDER,
        nameOf: (tier) => tier.name,
        amountOf: (tier) => tier.min,
        tierOf: (value) => pickedTier(value, apple),
        onPickTier: (tier) => setApple(tier.key === 'applesauce'),
        plays: (tier) => `Plays ${tier.name} on the stream`,
      } : undefined}
      amounts={[500, 1000, 5000]}
      amount={amount}
      onAmount={value => { setApple(false); setAmount(value); }}
      parsed={parsed}
      min={1}
      short={parsed > held}
      unitIcon="coin.png"
      unitWord="Tokens"
      note={note ? {
        id: 'note', value: words, onChange: setWords, placeholder: 'Add a note', maxLength: 200,
        voice: voice ? { clip: recorded, onClip: setRecorded, maxSeconds: 15 } : undefined,
      } : undefined}
      pay={{ label: `Send ${amount} Tokens`, busyLabel: 'Sending...', disabled: false, onClick: onSend }}
      payWith={<span>Pay with another coin</span>}
      links={[{ key: 'buy', label: 'Buy tokens', stage: 'buy' }]}
      panels={{ buy: { title: 'Buy tokens', body: ({ done }) => <button onClick={done}>Packs bought</button> } }}
    />
  );
}

const stage = () => document.querySelector('[data-tip-stage]')?.getAttribute('data-tip-stage');
const tap = (selector: string) => fireEvent.click(document.querySelector(selector)!);

describe('the tip sheet, a step at a time', () => {
  it('opens on the options alone: nothing to type and nothing that pays', () => {
    render(<Sheet />);
    expect(stage()).toBe('pick');
    expect(document.querySelector('textarea')).toBeNull();
    expect(document.querySelector('[data-tip-pay]')).toBeNull();
    expect(screen.queryByText('Pay with another coin')).toBeNull();
    expect(screen.getByText('Buy tokens')).toBeTruthy();
  });

  it('goes from the pick to a note and then to the confirmation, where it pays', () => {
    const onSend = vi.fn();
    render(<Sheet onSend={onSend} />);
    tap('[data-tip-amount-key="5000"]');
    expect(stage()).toBe('note');
    expect(screen.getByText('Skip')).toBeTruthy();

    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'Loved it' } });
    expect(screen.getByText('Next')).toBeTruthy();
    tap('[data-tip-next]');

    expect(stage()).toBe('confirm');
    expect(screen.getByText('Loved it')).toBeTruthy();
    expect(screen.getByText('Pay with another coin')).toBeTruthy();
    expect(onSend).not.toHaveBeenCalled();
    tap('[data-tip-pay]');
    expect(onSend).toHaveBeenCalledOnce();
  });

  it('skips the note where no line goes with the tip', () => {
    render(<Sheet note={false} />);
    tap('[data-tip-amount-key="1000"]');
    expect(stage()).toBe('confirm');
  });

  it('walks back the way it came', () => {
    render(<Sheet />);
    tap('[data-tip-amount-key="500"]');
    tap('[data-tip-next]');
    tap('[data-tip-back]');
    expect(stage()).toBe('note');
    tap('[data-tip-back]');
    expect(stage()).toBe('pick');
    expect(document.querySelector('[data-tip-back]')).toBeNull();
  });

  it('shows every gift whole with its cost and coin under it, on this step and the next', () => {
    render(<Sheet gifts />);
    const tile = document.querySelector('[data-gift-tier="chocolate"]')!;
    // No name is written under a gift: the picture says what it is. A screen reader still hears it.
    expect(tile.textContent).toBe('10K');
    expect(tile.getAttribute('aria-label')).toBe('Box of Chocolate, 10K');
    expect(tile.querySelector('img')!.getAttribute('src')).toBe('/gift-show/clear/chocolate.webp?v=6');
    expect(tile.querySelector('[data-gift-cost]')!.textContent).toBe('10K');
    expect(tile.querySelector('[data-gift-cost] img')).toBeTruthy();
    tap('[data-gift-tier="chocolate"]');
    expect(document.querySelector('[data-tip-picked] [data-gift-cost]')!.textContent).toBe('10,000');
    expect(document.querySelector('[data-tip-picked]')!.textContent).toBe('10,000');
    expect(document.querySelector('[data-tip-picked]')!.getAttribute('aria-label')).toBe('Box of Chocolate');
  });

  it('has a clear picture for every gift', () => {
    for (const tier of GIFT_TIERS) expect(existsSync(`public/gift-show/clear/${tier.key}.webp`), tier.key).toBe(true);
  });

  it('keeps the selected jar on the next step', () => {
    render(<Sheet gifts />);
    expect(document.querySelector('[data-gift-tier="applesauce"]')?.getAttribute('aria-label')).toBe(`AppleSauce, ${(1500).toLocaleString()}`);
    tap('[data-gift-tier="applesauce"]');
    expect(document.querySelector('[data-tip-picked]')!.getAttribute('aria-label')).toBe('AppleSauce');
    expect(document.querySelector('[data-tip-picked] img')!.getAttribute('src')).toContain('applesauce.webp');
  });

  it('keeps a custom 1,500 token tip on Love Heart', () => {
    render(<Sheet gifts />);
    tap('[data-tip-other-amount]');
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '1500' } });
    tap('[data-tip-next]');
    tap('[data-tip-next]');
    expect(screen.getByText('Plays Love Heart on the stream')).toBeTruthy();
  });

  it('picks a gift of a live by its picture and says what it plays', () => {
    render(<Sheet gifts />);
    tap('[data-gift-tier="chocolate"]');
    expect(stage()).toBe('note');
    tap('[data-tip-next]');
    expect(screen.getByText('Plays Box of Chocolate on the stream')).toBeTruthy();
    expect(screen.getByText('Send 10000 Tokens')).toBeTruthy();
  });

  it('takes an amount of the sender’s own through its own step', () => {
    render(<Sheet />);
    tap('[data-tip-other-amount]');
    expect(stage()).toBe('amount');
    expect((document.querySelector('[data-tip-next]') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '2500' } });
    tap('[data-tip-next]');
    expect(stage()).toBe('note');
  });

  it('offers tokens in the same sheet to a sender who is short, and comes back to the confirmation', () => {
    const onSend = vi.fn();
    render(<Sheet held={100} onSend={onSend} />);
    tap('[data-tip-amount-key="5000"]');
    tap('[data-tip-next]');
    expect(document.querySelector('[data-tip-pay]')).toBeNull();
    tap('[data-tip-buy]');
    expect(stage()).toBe('buy');
    fireEvent.click(screen.getByText('Packs bought'));
    expect(stage()).toBe('confirm');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('opens buying tokens from the first step and hands back to it', () => {
    render(<Sheet />);
    tap('[data-tip-link="buy"]');
    expect(stage()).toBe('buy');
    tap('[data-tip-back]');
    expect(stage()).toBe('pick');
  });

  it('offers to record the line of a live gift, and not on a tip that is never read out', async () => {
    const { unmount } = render(<Sheet gifts voice />);
    tap('[data-gift-tier="chocolate"]');
    await waitFor(() => expect(document.querySelector('[data-tip-voice="idle"]')).toBeTruthy());
    expect(screen.getByText('Skip')).toBeTruthy();
    unmount();

    render(<Sheet />);
    tap('[data-tip-amount-key="5000"]');
    expect(stage()).toBe('note');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('[data-tip-voice]')).toBeNull();
  });

  it('counts a recording as the note: it goes on, is shown on the confirmation, and can be removed', async () => {
    render(<Sheet gifts voice clip />);
    tap('[data-gift-tier="chocolate"]');
    await waitFor(() => expect(document.querySelector('[data-tip-voice="recorded"]')).toBeTruthy());
    expect(screen.getByText('Next')).toBeTruthy();
    tap('[data-tip-next]');
    expect(stage()).toBe('confirm');
    expect(document.querySelector('[data-tip-note-shown]')?.textContent).toContain('Your voice');

    tap('[data-tip-note-shown]');
    expect(stage()).toBe('note');
    await waitFor(() => expect(document.querySelector('[data-tip-voice-remove]')).toBeTruthy());
    tap('[data-tip-voice-remove]');
    await waitFor(() => expect(document.querySelector('[data-tip-voice="idle"]')).toBeTruthy());
    expect(screen.getByText('Skip')).toBeTruthy();
  });
});

describe('the amount keys of a tip', () => {
  const rows = (count: number, across: number) => {
    const grid: number[][] = [[], []];
    for (let i = 0; i < count; i++) {
      const at = tipKeyPlace(i, count, across);
      grid[at.gridRow - 1][at.gridColumn - 1] = i;
    }
    return grid;
  };

  it('read left to right, a screenful at a time', () => {
    expect(rows(9, 3)).toEqual([
      [0, 1, 2, 6, 7],
      [3, 4, 5, 8],
    ]);
  });

  it('fill both rows when every key fits on one screen', () => {
    expect(rows(9, 5)).toEqual([
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8],
    ]);
  });

  it('show the coin being sent on every amount', () => {
    render(<Sheet />);
    const key = document.querySelector('[data-tip-amount-key="5000"]');
    expect(key?.querySelector('img')).not.toBeNull();
    expect(document.querySelector('[data-tip-other-amount] img')).toBeNull();
  });
});
