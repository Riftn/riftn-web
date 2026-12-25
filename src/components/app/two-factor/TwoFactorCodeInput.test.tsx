import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TwoFactorCodeInput } from './TwoFactorCodeInput';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(initial: string, disabled = false) {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  const complete = vi.fn();
  function Field() {
    const [value, setValue] = useState(initial);
    return <TwoFactorCodeInput value={value} onChange={setValue} onComplete={complete} disabled={disabled} />;
  }
  render(<Field />);
  const input = screen.getByRole('textbox') as HTMLInputElement;
  const paste = (text: string) => fireEvent.paste(input, { clipboardData: { getData: () => text } });
  return { input, paste, complete };
}

it.each([0, 1, 2, 3, 4, 5])('replaces earlier digits at position %i once', (position) => {
  const { input, paste, complete } = setup('98765');
  input.setSelectionRange(position, position);
  paste('012345');
  expect(input.value).toBe('012345');
  expect(complete).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledWith('012345');
});

it('does not complete invalid or oversized pastes', () => {
  const { input, paste, complete } = setup('98');
  for (const text of ['0123456', '12345a']) expect(paste(text)).toBe(false);
  expect(input.value).toBe('98');
  expect(complete).not.toHaveBeenCalled();
});

it('leaves a busy field alone', () => {
  const { input, paste, complete } = setup('98', true);
  paste('012345');
  expect(input.value).toBe('98');
  expect(complete).not.toHaveBeenCalled();
});

it('still completes ordinary typing only on the sixth digit', () => {
  const { input, complete } = setup('');
  fireEvent.change(input, { target: { value: '01234' } });
  expect(complete).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '012345' } });
  expect(complete).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledWith('012345');
});
