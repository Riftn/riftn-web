import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TipFlow, type TipStage } from '@/components/app/tips/TipFlow';
import { GIFT_TIERS, tierFromAmount } from '@/lib/live/gift-tiers';

const GIFT_LADDER = [...GIFT_TIERS].reverse();

vi.mock('@/components/ui/drawer', () => ({
  DrawerTitle: ({ children }: any) => <h2>{children}</h2>,
  DrawerClose: ({ children, ...rest }: any) => <button {...rest}>{children}</button>,
}));

type Options = { gifts?: boolean; note?: boolean; held?: number; onSend?: () => void };

function Sheet({ gifts = false, note = true, held = 1_000_000, onSend = vi.fn() }: Options) {
  const [stage, setStage] = useState<TipStage>('pick');
  const [amount, setAmount] = useState('');
  const [words, setWords] = useState('');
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
        tierOf: (value) => tierFromAmount(value),
        plays: (tier) => `Plays ${tier.name} on the stream`,
      } : undefined}
      amounts={[500, 1000, 5000]}
      amount={amount}
      onAmount={setAmount}
      parsed={parsed}
      min={1}
      short={parsed > held}
      unitIcon=""
      unitWord="Tokens"
      note={note ? { id: 'note', value: words, onChange: setWords, placeholder: 'Add a note', maxLength: 200 } : undefined}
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
});
