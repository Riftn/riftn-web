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
  GoLiveBroadcaster: ({ cameraEnabled, cameraSide, micEnabled, onLive, onEnd }: { cameraEnabled: boolean; cameraSide: string; micEnabled: boolean; onLive: () => void; onEnd: () => void }) =>
    <div data-testid="on-air" data-side={cameraSide} onClick={onLive} onDoubleClick={onEnd}>{`${cameraEnabled}:${micEnabled}`}</div>,
}));
const api = vi.hoisted(() => ({ getLiveStream: vi.fn(async () => ({ result: { address: '0xabc' } as { address: string; startedAt?: string } })), endStreamNow: vi.fn(), endLiveStream: vi.fn(() => Promise.resolve({ result: true })), deletePost: vi.fn(() => Promise.resolve({ result: true })) }));
vi.mock('@/lib/api/dehub/stream-presence', async (load) => ({ ...(await load<object>()), endStreamNow: api.endStreamNow }));
vi.mock('@/lib/api/dehub/livestream', async (load) => ({ ...(await load<object>()), endLiveStream: api.endLiveStream, getLiveStream: api.getLiveStream }));
vi.mock('@/lib/api/dehub/content', async (load) => ({ ...(await load<object>()), deletePost: api.deletePost }));
vi.mock('@/lib/api/dehub', async (load) => ({ ...(await load<object>()), deletePost: api.deletePost }));
vi.mock('@/components/app/cards/LivePostChat', () => ({ LivePostChat: () => null }));

const stream = {
  tokenId: '1', streamId: 's1', streamKey: 'k', ingestUrl: 'https://i.example', playbackUrl: 'https://p.example', provider: 'mediamtx',
};
const open = (devices?: { camera: boolean; mic: boolean; side?: 'front' | 'back' }) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><GoLiveModal isOpen onClose={() => undefined} initialStream={{ ...stream, devices }} /></MemoryRouter>
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('goes straight on air with the devices picked in the composer', async () => {
  open({ camera: false, mic: true });
  expect(await screen.findByTestId('on-air')).toHaveTextContent('false:true');
  expect(screen.queryByText('goLive.devices')).toBeNull();
});

it('opens on the camera picked in the composer, the front one unless told otherwise', async () => {
  open({ camera: true, mic: true, side: 'back' });
  expect(await screen.findByTestId('on-air')).toHaveAttribute('data-side', 'back');
  cleanup();
  open({ camera: true, mic: true });
  expect(await screen.findByTestId('on-air')).toHaveAttribute('data-side', 'front');
});

const marks = () => invoke.mock.calls.filter(([name]: unknown[]) => name === 'mark-stream-live');

it('reads as live only once it is really on air, and is marked once', async () => {
  open({ camera: true, mic: true });
  const broadcast = await screen.findByTestId('on-air');
  expect(marks()).toHaveLength(0);
  fireEvent.click(broadcast);
  fireEvent.click(broadcast); // back after a drop
  expect(marks()).toHaveLength(1);
});

it('ends for the room at once', async () => {
  open({ camera: true, mic: true });
  const broadcast = await screen.findByTestId('on-air');
  fireEvent.click(broadcast);
  fireEvent.doubleClick(broadcast);
  await waitFor(() => expect(api.endStreamNow).toHaveBeenCalledWith('s1'));
  expect(api.deletePost).not.toHaveBeenCalled();
});

it('takes the post down when it never got on air', async () => {
  open({ camera: true, mic: true });
  fireEvent.doubleClick(await screen.findByTestId('on-air'));
  await waitFor(() => expect(api.deletePost).toHaveBeenCalledWith('1'));
  expect(api.endStreamNow).not.toHaveBeenCalled();
});

it('keeps the post when the server saw it on air, whatever this screen thinks', async () => {
  api.getLiveStream.mockResolvedValueOnce({ result: { address: '0xabc', startedAt: '2026-12-26T15:08:00Z' } });
  open({ camera: true, mic: true });
  fireEvent.doubleClick(await screen.findByTestId('on-air'));
  await waitFor(() => expect(api.endStreamNow).toHaveBeenCalledWith('s1'));
  expect(api.deletePost).not.toHaveBeenCalled();
});

it('keeps the post of a live continued after a refresh, even if it never gets back on air', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <GoLiveModal isOpen onClose={() => undefined} initialStream={{ ...stream, devices: { camera: false, mic: false }, resume: { screen: { getTracks: () => [] } as unknown as MediaStream, capture: false, startedAt: 1 } }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.doubleClick(await screen.findByTestId('on-air'));
  await waitFor(() => expect(api.endLiveStream).toHaveBeenCalledWith('s1'));
  expect(api.deletePost).not.toHaveBeenCalled();
});

it('still asks first when no devices were picked (a scheduled stream)', async () => {
  open();
  expect(await screen.findByText('goLive.devices')).toBeInTheDocument();
  expect(screen.queryByTestId('on-air')).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
  // Nothing is on until it is tapped, and Go Live waits for it.
  const go = () => screen.getAllByText('goLive.goLive').at(-1)!;
  expect(screen.getByLabelText('goLive.sourceCamera')).not.toBeChecked();
  expect(screen.getByLabelText('goLive.microphone')).not.toBeChecked();
  fireEvent.click(go());
  expect(screen.queryByTestId('on-air')).toBeNull();
  fireEvent.click(screen.getByLabelText('goLive.microphone'));
  // The footer button comes last; the title above it carries the same words.
  fireEvent.click(go());
  await waitFor(() => expect(screen.getByTestId('on-air')).toHaveTextContent('false:true'));
});

it('asks first when both devices were off', async () => {
  open({ camera: false, mic: false });
  expect(await screen.findByText('goLive.devices')).toBeInTheDocument();
  expect(screen.queryByTestId('on-air')).toBeNull();
});
