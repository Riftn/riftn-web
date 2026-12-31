import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BuySheet } from './BuySheet';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function show(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width: 639px') && phone, media: query,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  }));
  render(<BuySheet open onOpenChange={vi.fn()} title="Buy tokens"><p>Packs</p></BuySheet>);
  return screen.getByRole('dialog');
}

it('is a drawer that can be pulled down on a phone', async () => {
  show(true);
  await screen.findByText('Packs');
  expect(screen.getByRole('dialog').hasAttribute('data-vaul-drawer')).toBe(true);
});

it('stays a centred card on wider screens', () => {
  expect(show(false).hasAttribute('data-vaul-drawer')).toBe(false);
});
