import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { NumberInput } from './NumberInput';

function Box({ start, min, max, spy }: { start: number; min: number; max: number; spy: (v: number) => void }) {
  const [value, setValue] = useState(start);
  return <NumberInput aria-label="box" value={value} min={min} max={max} onValue={(v) => { spy(v); setValue(v); }} />;
}
const box = () => screen.getByLabelText('box') as HTMLInputElement;
const type = (value: string) => fireEvent.change(box(), { target: { value } });

it('can be emptied, then takes a new number', () => {
  const spy = vi.fn();
  render(<Box start={1} min={1} max={1e12} spy={spy} />);
  type('');
  expect(box().value).toBe('');
  expect(spy).not.toHaveBeenCalled();
  type('2000');
  expect(spy).toHaveBeenLastCalledWith(2000);
});

it('lets 15 be typed when the least is 2, and tidies up on the way out', () => {
  const spy = vi.fn();
  render(<Box start={5} min={2} max={20} spy={spy} />);
  type('1');
  expect(box().value).toBe('1');
  type('15');
  expect(spy).toHaveBeenLastCalledWith(15);
  type('99');
  expect(box().value).toBe('20');
  type('');
  fireEvent.blur(box());
  expect(box().value).toBe('20');
});
