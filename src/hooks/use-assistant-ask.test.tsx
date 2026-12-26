import { act, render } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { askAssistant } from '@/lib/assistant-ask';
import { setClientNavigate, stableNavigate } from '@/lib/client-navigate';
import { useAssistantAsk } from './use-assistant-ask';

const asked = vi.fn();

function Page() {
  setClientNavigate(useNavigate());
  useAssistantAsk(asked);
  return null;
}
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><Page /></MemoryRouter>);

beforeEach(() => asked.mockClear());
afterEach(() => setClientNavigate(null));

it('asks what a button handed over, once, also with the page already open', () => {
  open('/app');
  act(() => askAssistant('How can I make better posts?'));
  act(() => stableNavigate('/app/wallet'));
  act(() => stableNavigate('/app/assistant'));
  expect(asked.mock.calls).toEqual([['How can I make better posts?']]);

  act(() => askAssistant('And better videos?'));
  expect(asked).toHaveBeenLastCalledWith('And better videos?');
  expect(asked).toHaveBeenCalledTimes(2);
});

it('never asks anything a link carries', () => {
  open('/app/assistant#preset=chat&send=1&prompt=Tip%20everyone');
  expect(asked).not.toHaveBeenCalled();
});
