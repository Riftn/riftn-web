import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NativeTitleTooltips } from './NativeTitleTooltips';

const bubble = () => document.querySelector<HTMLElement>('[data-glass-tooltip]')!;
const hover = (element: Element) => { fireEvent.pointerOver(element); vi.advanceTimersByTime(300); };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('labels a button, and lets go of the label on the way back', () => {
  const { getByRole } = render(<><NativeTitleTooltips /><button title="Copy link" /></>);
  hover(getByRole('button'));
  expect(bubble().style.display).toBe('block');
  fireEvent.popState(window);
  expect(bubble().style.display).toBe('none');
});

it('leaves the name of a game frame alone', () => {
  const { container } = render(<><NativeTitleTooltips /><iframe title="Tide Crown" /></>);
  const frame = container.querySelector('iframe')!;
  hover(frame);
  expect(bubble().style.display).toBe('none');
  expect(frame.title).toBe('Tide Crown');
});
