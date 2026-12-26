import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { canFlyToPost, chatLineGem, wearPostGift } from '@/lib/post-gift';
import { ChatLineActions } from './ChatLineActions';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, o: { defaultValue: string }) => o.defaultValue }) }));

const names = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));

it('offers only what applies to the line', () => {
  const { rerender } = render(<ChatLineActions onReply={vi.fn()} onTip={vi.fn()} onTranslate={vi.fn()} onMore={vi.fn()} />);
  expect(names()).toEqual(['Reply', 'Tip', 'Translate', 'More']);
  // Your own line: no Tip, but what it received still shows.
  rerender(<ChatLineActions onReply={vi.fn()} tips={1500} onMore={vi.fn()} />);
  expect(names()).toEqual(['Reply', 'More']);
  expect(screen.getByText('1.5K')).toBeTruthy();
});

it('acts without also tapping the row it sits in', () => {
  const row = vi.fn();
  const tip = vi.fn();
  const more = vi.fn();
  render(<div onClick={row}><ChatLineActions onTip={tip} tips={50} onMore={more} /></div>);
  fireEvent.click(screen.getByLabelText('Tip, 50'));
  fireEvent.click(screen.getByLabelText('More'));
  expect(tip).toHaveBeenCalledTimes(1);
  expect(more).toHaveBeenCalledWith(screen.getByLabelText('More'));
  expect(row).not.toHaveBeenCalled();
});

it('takes the gift sent to this line, not to another', () => {
  const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 36, height: 24, top: 10, bottom: 34, left: 10, right: 46 } as DOMRect);
  const { container } = render(<>
    <ChatLineActions messageId="m1" onTip={vi.fn()} onMore={vi.fn()} />
    <ChatLineActions messageId="m2" onTip={vi.fn()} onMore={vi.fn()} />
  </>);
  expect(canFlyToPost(chatLineGem('m1'))).toBe(true);
  expect(canFlyToPost('m1')).toBe(false);
  act(() => wearPostGift(chatLineGem('m1'), 'rose'));
  expect(container.querySelectorAll('[data-tip-gift="rose"]')).toHaveLength(1);
  box.mockRestore();
});
