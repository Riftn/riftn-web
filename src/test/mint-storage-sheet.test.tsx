import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { MintChainSheet } from '@/components/app/mint/MintChainSheet';

const { getMintStorage } = vi.hoisted(() => ({ getMintStorage: vi.fn() }));
vi.mock('@/lib/api/dehub/content', async importOriginal => ({
  ...await importOriginal<object>(), getMintStorage, getMintFee: async () => null,
}));

const quote = { chargeable: true, tokens: 224, averageBytes: 1e9, days: 365, enough: true };
const Where = () => <i data-testid="where">{useLocation().pathname}</i>;
function sheet(postType: string) {
  const onConfirm = vi.fn();
  render(
    <MemoryRouter><QueryClientProvider client={new QueryClient()}>
      <Where />
      <MintChainSheet open hideEdition hideAllowance onOpenChange={() => {}} defaultChainId={8453} sponsored postType={postType} onConfirm={onConfirm} />
    </QueryClientProvider></MemoryRouter>,
  );
  return onConfirm;
}
const confirm = () => fireEvent.click(screen.getByRole('button', { name: /Mint on/ }));

beforeEach(() => getMintStorage.mockReset().mockResolvedValue(quote));

it('shows a live its storage price and terms, and mints at that price', async () => {
  const onConfirm = sheet('live');
  await screen.findByText('224 tokens');
  expect(screen.getByText(/Pays for 1 year/)).toBeTruthy();
  confirm();
  expect(onConfirm).toHaveBeenCalledWith(8453, expect.objectContaining({ storageTokens: 224 }));
});

it('never charges or prices a photo post', () => {
  const onConfirm = sheet('feed-images');
  confirm();
  expect(getMintStorage).not.toHaveBeenCalled();
  expect(onConfirm.mock.calls[0][1].storageTokens).toBeUndefined();
});

it('says nothing while the charge is switched off', async () => {
  getMintStorage.mockResolvedValue({ ...quote, chargeable: false });
  const onConfirm = sheet('video');
  await waitFor(() => { confirm(); expect(onConfirm).toHaveBeenCalled(); });
  expect(screen.queryByText(/Pays for 1 year/)).toBeNull();
  expect(onConfirm.mock.calls[0][1].storageTokens).toBeUndefined();
});

it('never mints for free when the price fails to load, and lets you try again', async () => {
  getMintStorage.mockResolvedValue(null);
  const onConfirm = sheet('live');
  const retry = await screen.findByRole('button', { name: 'Retry' });
  getMintStorage.mockResolvedValue(quote);
  fireEvent.click(retry);
  await screen.findByText('224 tokens');
  expect(onConfirm).not.toHaveBeenCalled();
  confirm();
  expect(onConfirm).toHaveBeenCalledWith(8453, expect.objectContaining({ storageTokens: 224 }));
});

it('offers tokens instead of a mint that would be refused', async () => {
  getMintStorage.mockResolvedValue({ ...quote, enough: false });
  const onConfirm = sheet('video');
  fireEvent.click(await screen.findByRole('button', { name: /^get tokens$/i }));
  expect(onConfirm).not.toHaveBeenCalled();
  expect(screen.getByTestId('where').textContent).toBe('/buy');
});
