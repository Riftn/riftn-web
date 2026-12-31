import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import EncoderLiveHost from '@/components/app/live/EncoderLiveHost';
import { clearEncoderLive, encoderWindowOpen, readEncoderLive, saveEncoderLive } from '@/lib/encoder-live';

const api = vi.hoisted(() => ({ getLiveStream: vi.fn(), getStreamKey: vi.fn() }));
vi.mock('@/lib/api/dehub/livestream', () => api);
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xABC' }) }));
vi.mock('react-i18next', async (load) => ({ ...(await load<object>()), useTranslation: () => ({ t: (key: string) => key }) }));
const modal = vi.hoisted(() => vi.fn());
vi.mock('@/components/app/modals/GoLiveModal', () => ({ GoLiveModal: (props: { initialStream: unknown; onClose: () => void }) => { modal(props.initialStream); return <button data-testid="window" onClick={props.onClose} />; } }));

const live = { streamId: 's1', tokenId: '7', playbackId: 'pb', provider: 'mediamtx', address: '0xabc' };
const back = 'arcade.goLive.showStream';

beforeEach(() => {
  localStorage.clear();
  api.getLiveStream.mockResolvedValue({ result: { status: 'LIVE' } });
  api.getStreamKey.mockResolvedValue({ result: { streamKey: 'k', ingestUrl: 'i' } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('goes back to the window of a live sent from OBS, and offers it again once closed', async () => {
  saveEncoderLive(live);
  expect(localStorage.getItem('riftn.encoder-live')).not.toMatch(/key/i);
  render(<EncoderLiveHost />);
  fireEvent.click(screen.getByText(back));
  fireEvent.click(await screen.findByTestId('window'));
  expect(modal.mock.calls[0][0]).toMatchObject({ streamId: 's1', tokenId: '7', streamKey: 'k', encoder: { isPrivate: false } });
  expect(await screen.findByText(back)).toBeInTheDocument();
});

it('stays out of the way while that window is open', () => {
  saveEncoderLive(live);
  const close = encoderWindowOpen();
  render(<EncoderLiveHost />);
  expect(screen.queryByText(back)).toBeNull();
  act(close);
  expect(screen.getByText(back)).toBeInTheDocument();
});

it('goes once the live has ended', async () => {
  api.getLiveStream.mockResolvedValue({ result: { status: 'LIVE', settings: { status: 'ended' } } });
  saveEncoderLive(live);
  render(<EncoderLiveHost />);
  await waitFor(() => expect(readEncoderLive()).toBeNull());
  expect(screen.queryByText(back)).toBeNull();
});

it("shows nothing for another account's live, and only clears its own", () => {
  saveEncoderLive({ ...live, address: '0xdef' });
  render(<EncoderLiveHost />);
  expect(screen.queryByText(back)).toBeNull();
  clearEncoderLive('other');
  expect(readEncoderLive()?.streamId).toBe('s1');
});
