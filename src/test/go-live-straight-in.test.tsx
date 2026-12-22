import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { GoLiveModal } from '@/components/app/modals/GoLiveModal';

const invoke = vi.hoisted(() => vi.fn(() => Promise.resolve({ error: null })));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/lib/api/dehub/core', async (load) => ({ ...(await load<object>()), getAuthToken: () => 'token' }));
vi.mock('@/contexts/AuthContext', async (load) => ({ ...(await load<object>()), useAuth: () => ({ walletAddress: '0xabc', user: null }) }));
vi.mock('react-i18next', async (load) => ({
  ...(await load<object>()),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('@/components/app/modals/GoLiveBroadcaster', () => ({
  GoLiveBroadcaster: ({ cameraEnabled, micEnabled }: { cameraEnabled: boolean; micEnabled: boolean }) =>
    <div data-testid="on-air">{`${cameraEnabled}:${micEnabled}`}</div>,
}));
vi.mock('@/components/app/cards/LivePostChat', () => ({ LivePostChat: () => null }));

const stream = {
  tokenId: '1', streamId: 's1', streamKey: 'k', ingestUrl: 'https://i.example', playbackUrl: 'https://p.example', provider: 'mediamtx',
};
const open = (devices?: { camera: boolean; mic: boolean }) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><GoLiveModal isOpen onClose={() => undefined} initialStream={{ ...stream, devices }} /></MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('goes straight on air with the devices picked in the composer', async () => {
  open({ camera: false, mic: true });
  expect(await screen.findByTestId('on-air')).toHaveTextContent('false:true');
  expect(screen.queryByText('goLive.devices')).toBeNull();
  expect(invoke.mock.calls.filter(([name]: unknown[]) => name === 'mark-stream-live')).toHaveLength(1);
});

it('still asks first when no devices were picked (a scheduled stream)', async () => {
  open();
  expect(await screen.findByText('goLive.devices')).toBeInTheDocument();
  expect(screen.queryByTestId('on-air')).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
  // The footer button comes last; the title above it carries the same words.
  fireEvent.click(screen.getAllByText('goLive.goLive').at(-1)!);
  await waitFor(() => expect(screen.getByTestId('on-air')).toHaveTextContent('true:true'));
});

it('asks first when both devices were off', async () => {
  open({ camera: false, mic: false });
  expect(await screen.findByText('goLive.devices')).toBeInTheDocument();
  expect(screen.queryByTestId('on-air')).toBeNull();
});
