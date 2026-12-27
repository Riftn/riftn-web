import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { MintChainSheet } from '@/components/app/mint/MintChainSheet';

const { getMintStorage } = vi.hoisted(() => ({ getMintStorage: vi.fn() }));
vi.mock('@/lib/api/dehub/content', async importOriginal => ({
  ...await importOriginal<object>(), getMintStorage, getMintFee: async () => null,
}));

const quote = { chargeable: true, tokens: 224, averageBytes: 1e9, days: 365, enough: true };
function sheet(postType: string) {
  const onConfirm = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MintChainSheet open hideEdition hideAllowance onOpenChange={() => {}} defaultChainId={8453} sponsored postType={postType} onConfirm={onConfirm} />
    </QueryClientProvider>,
  );
  return onConfirm;
}
const confirm = () => fireEvent.click(screen.getByRole('button', { name: /Mint on/ }));

beforeEach(() => getMintStorage.mockReset().mockResolvedValue(quote));

it('shows a live its storage price and terms, and mints at that price', async () => {
  const onConfirm = sheet('live');
  await screen.findByText('224 tokens');
  expect(screen.getByText(/After 1 year/)).toBeTruthy();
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
  expect(screen.queryByText(/After 1 year/)).toBeNull();
  expect(onConfirm.mock.calls[0][1].storageTokens).toBeUndefined();
});
