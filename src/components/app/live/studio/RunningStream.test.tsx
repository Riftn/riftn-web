import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const { apiCall, endLiveStream } = vi.hoisted(() => ({ apiCall: vi.fn(), endLiveStream: vi.fn(async () => ({ result: true })) }));
vi.mock('@/lib/api/dehub/core', () => ({ apiCall, getAuthToken: () => null }));
vi.mock('@/lib/api/dehub/livestream', () => ({ endLiveStream }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (key: string) => key }) }));

import { getRunningStream } from '@/lib/api/dehub/stream-recap';
import { RunningStream } from './RunningStream';

const ID = '6b350474d11a1e935d865d1f';
const show = () => render(<QueryClientProvider client={new QueryClient()}><RunningStream address="0xabc" /></QueryClientProvider>);

beforeEach(() => { apiCall.mockReset(); endLiveStream.mockClear(); });

it('finds the live on air, not one already ended by hand', async () => {
  apiCall.mockResolvedValue({ result: [{ _id: 'a', status: 'LIVE', settings: { status: 'ended' } }, { _id: ID, status: 'LIVE', tokenId: 7 }] });
  expect(await getRunningStream('0xabc')).toEqual({ id: ID, tokenId: 7 });
  apiCall.mockResolvedValue([{ _id: ID, status: 'ENDED' }]);
  expect(await getRunningStream('0xabc')).toBeNull();
});

it('ends the live after a yes, and leaves', async () => {
  apiCall.mockResolvedValue([{ _id: ID, status: 'LIVE' }]);
  show();
  fireEvent.click(await screen.findByText('goLive.endStream'));
  expect(endLiveStream).not.toHaveBeenCalled();
  fireEvent.click(document.querySelector('[data-golive-end-confirm]')!);
  await waitFor(() => expect(endLiveStream).toHaveBeenCalledWith(ID));
  await waitFor(() => expect(screen.queryByText('goLive.youAreLive')).toBeNull());
});
