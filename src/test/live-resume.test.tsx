import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import LiveResumeHost from '@/components/app/live/LiveResumeHost';
import { clearLiveResume, LIVE_RESUME_MS, readLiveResume, saveLiveResume } from '@/lib/live-resume';

const api = vi.hoisted(() => ({ getLiveStream: vi.fn(), getStreamKey: vi.fn(), endLiveStream: vi.fn(() => Promise.resolve({ result: true })), endStreamNow: vi.fn() }));
vi.mock('@/lib/api/dehub/livestream', () => api);
vi.mock('@/lib/api/dehub/stream-presence', () => ({ endStreamNow: api.endStreamNow }));
vi.mock('@/lib/api/dehub/core', () => ({ getAuthToken: () => 'token' }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn(() => Promise.resolve({})) } } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xABC' }) }));
vi.mock('react-i18next', async (load) => ({ ...(await load<object>()), useTranslation: () => ({ t: (key: string) => key }) }));
const picked = vi.hoisted(() => ({ screen: { getTracks: () => [] } }));
const pick = vi.hoisted(() => vi.fn());
vi.mock('@/lib/livepeer/display-capture', () => ({ requestDisplayCapture: pick }));
const modal = vi.hoisted(() => vi.fn());
vi.mock('@/components/app/modals/GoLiveModal', () => ({ GoLiveModal: (props: { initialStream: unknown }) => { modal(props.initialStream); return <div data-testid="studio" />; } }));

const live = { streamId: 's1', tokenId: '7', source: 'camera' as const, camera: true, mic: false, startedAt: 1000 };
const room = (over = {}) => ({ result: { address: '0xabc', status: 'PAUSED', settings: { status: 'live' }, playbackId: 'pb', provider: 'mediamtx', ...over } });

beforeEach(() => {
  api.getLiveStream.mockResolvedValue(room());
  api.getStreamKey.mockResolvedValue({ result: { streamKey: 'k', ingestUrl: 'i' } });
  pick.mockResolvedValue(picked.screen);
});
afterEach(() => { cleanup(); clearLiveResume(); vi.clearAllMocks(); });

it('is only good while the server holds the live open, and never keeps the key', () => {
  saveLiveResume(live, 0);
  expect(readLiveResume(LIVE_RESUME_MS - 1)?.streamId).toBe('s1');
  expect(readLiveResume(LIVE_RESUME_MS)).toBeNull();
  expect(JSON.stringify(sessionStorage)).not.toMatch(/key/i);
});

it('goes back on the same live with the camera and mic as they were', async () => {
  saveLiveResume(live);
  render(<LiveResumeHost />);
  fireEvent.click(await screen.findByText('goLive.resumeCta'));
  await screen.findByTestId('studio');
  expect(modal.mock.calls[0][0]).toMatchObject({ streamId: 's1', tokenId: '7', streamKey: 'k', playbackId: 'pb', devices: { camera: true, mic: false }, resume: { screen: null, startedAt: 1000 } });
  expect(pick).not.toHaveBeenCalled();
});

it('asks for the screen again when a screen was shared, and stays open if that is cancelled', async () => {
  saveLiveResume({ ...live, source: 'screen', camera: false });
  pick.mockRejectedValueOnce(new Error('cancelled'));
  render(<LiveResumeHost />);
  fireEvent.click(await screen.findByText('goLive.resumeCta'));
  await waitFor(() => expect(pick).toHaveBeenCalledTimes(1));
  expect(screen.queryByTestId('studio')).toBeNull();
  await waitFor(() => expect(screen.getByText('goLive.resumeCta').closest('button')).toBeEnabled());
  fireEvent.click(screen.getByText('goLive.resumeCta'));
  await screen.findByTestId('studio');
  expect(modal.mock.calls[0][0].resume.screen).toBe(picked.screen);
});

it.each([['ended', { status: 'ENDED' }], ['ended by its host', { settings: { status: 'ended' } }], ["someone else's", { address: '0xdef' }]])('asks nothing when the live is %s', async (_name, over) => {
  api.getLiveStream.mockResolvedValue(room(over));
  saveLiveResume(live);
  render(<LiveResumeHost />);
  await waitFor(() => expect(readLiveResume()).toBeNull());
  expect(screen.queryByText('goLive.resumeCta')).toBeNull();
});

it('can end it instead', async () => {
  saveLiveResume(live);
  render(<LiveResumeHost />);
  fireEvent.click(await screen.findByText('goLive.endStream'));
  await waitFor(() => expect(api.endStreamNow).toHaveBeenCalledWith('s1'));
  expect(readLiveResume()).toBeNull();
});
