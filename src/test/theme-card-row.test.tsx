import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { expect, it, vi } from 'vitest';
import { CardRow } from '@/components/app/settings/CardRow';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, o: { defaultValue: string }) => o.defaultValue }) }));

it('fades only the sides with hidden cards, and the arrows move the row', async () => {
  const ref = createRef<HTMLDivElement>();
  render(<CardRow rowRef={ref} arrows><i /></CardRow>);
  const row = ref.current!;
  Object.defineProperties(row, { scrollWidth: { value: 1000 }, clientWidth: { value: 400 } });
  row.scrollBy = vi.fn();
  const at = async (left: number) => {
    row.scrollLeft = left;
    await act(async () => { fireEvent.scroll(row); await new Promise(done => setTimeout(done, 40)); });
  };
  const next = screen.getByLabelText('Next');
  const previous = screen.getByLabelText('Previous');

  await at(0);
  expect(row.style.maskImage).toContain('#000 0px, #000 calc(100% - 48px)');
  expect(previous.tabIndex).toBe(-1);
  fireEvent.click(next);
  expect(row.scrollBy).toHaveBeenCalledWith({ left: 304, behavior: 'smooth' });

  await at(590);
  expect(row.style.maskImage).toContain('#000 48px, #000 calc(100% - 10px)');

  await at(600);
  expect(row.style.maskImage).toContain('#000 48px, #000 calc(100% - 0px)');
  expect(next.tabIndex).toBe(-1);
});

it('has no scroll bar class that a computer could show', () => {
  const ref = createRef<HTMLDivElement>();
  render(<CardRow rowRef={ref}><i /></CardRow>);
  expect(ref.current!.className).toContain('scrollbar-hide');
  expect(ref.current!.className).not.toContain('scrollbar-width');
});
