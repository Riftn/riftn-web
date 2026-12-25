import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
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
