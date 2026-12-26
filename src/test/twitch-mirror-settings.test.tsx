import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TwitchMirrorSettings } from '@/components/app/settings/TwitchMirrorSettings';

const mocks = vi.hoisted(() => ({ address: '0xcreator', authenticated: true, reveal: vi.fn(), status: vi.fn(), enable: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), ok: vi.fn(), bad: vi.fn() }));
vi.mock('@/lib/api/dehub/twitch-mirror', () => ({ twitchMirror: mocks }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { address: mocks.address }, isAuthenticated: mocks.authenticated }) }));
vi.mock('@/lib/settings-search', () => ({ revealSettingAnchor: mocks.reveal }));
vi.mock('sonner', () => ({ toast: { success: mocks.ok, error: mocks.bad } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function show() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <TwitchMirrorSettings />
  </QueryClientProvider>);
}

describe('Twitch mirroring controls', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    mocks.address = '0xcreator';
    mocks.authenticated = true;
    onlineManager.setOnline(true);
    window.history.replaceState(null, '', '/');
  });
  it('lets a creator stop mirroring even when the relay becomes unavailable', async () => {
    mocks.status.mockResolvedValue({ available: false, connected: true, enabled: true, state: 'error' });
    mocks.enable.mockResolvedValue({});
    show();
    const toggle = await screen.findByRole('switch');
    expect(toggle).not.toBeDisabled();
    fireEvent.click(toggle);
    await waitFor(() => expect(mocks.enable).toHaveBeenCalledWith(false));
  });
  it('leaves the row out while there is nothing to connect to', async () => {
    mocks.status.mockResolvedValue({ available: false, connected: false, enabled: false });
    show();
    expect(screen.getByText('twitchMirror.title')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('twitchMirror.title')).toBeNull());
    expect(screen.queryByRole('button', { name: 'twitchMirror.connect' })).toBeNull();
  });
  it('hides cached live status and playback after a failed refresh', async () => {
    mocks.status.mockResolvedValueOnce({ available: true, connected: true, enabled: true, live: true, postUrl: '/live' })
      .mockRejectedValueOnce(new Error('offline'));
    show();
    await screen.findByText('twitchMirror.live');
    fireEvent.click(screen.getByText('twitchMirror.refresh'));
    await screen.findByRole('alert');
    expect(screen.queryByText('twitchMirror.live')).toBeNull();
    expect(screen.queryByText('twitchMirror.open')).toBeNull();
  });

  it('gives a relay error priority over the live flag', async () => {
    mocks.status.mockResolvedValue({ available: true, connected: true, enabled: true, live: true, state: 'error', postUrl: '/live' });
    show();
    await screen.findByText('twitchMirror.error');
    expect(screen.queryByText('twitchMirror.live')).toBeNull();
    expect(screen.queryByText('twitchMirror.open')).toBeNull();
  });

  it('does not claim readiness when the relay is unavailable', async () => {
    mocks.status.mockResolvedValue({ available: false, connected: true, enabled: true, state: 'idle' });
    show();
    await screen.findByText('twitchMirror.unavailable');
    expect(screen.queryByText('twitchMirror.waiting')).toBeNull();
    expect(screen.getByRole('switch')).not.toBeDisabled();
  });

  it('reports a failed link even without a connected account', async () => {
    mocks.status.mockResolvedValue({ available: true, connected: false, state: 'error' });
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent('twitchMirror.failed');
    expect(screen.getByText('twitchMirror.connect')).toBeEnabled();
  });

  it('waits for fresh confirmation once in Strict Mode and preserves navigation state', async () => {
    let finish!: (value: unknown) => void;
    const pending = new Promise(resolve => { finish = resolve; });
    mocks.status.mockReturnValue(pending);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['twitch-mirror', '0xcreator'], { available: true, connected: true });
    window.history.replaceState({ idx: 3 }, '', '/app/settings?tab=profile&twitch=connected&x=1#other');
    render(<StrictMode><QueryClientProvider client={client}><TwitchMirrorSettings /></QueryClientProvider></StrictMode>);
    expect(mocks.ok).not.toHaveBeenCalled();
    expect(window.location.search + window.location.hash).toBe('?tab=profile&x=1#other');
    expect(window.history.state).toEqual({ idx: 3 });
    expect(mocks.status).toHaveBeenCalledTimes(1);
    expect(mocks.reveal).toHaveBeenCalledExactlyOnceWith('twitch-mirror');
    await act(async () => finish({ available: true, connected: true }));
    await waitFor(() => expect(mocks.ok).toHaveBeenCalledExactlyOnceWith('twitchMirror.connected'));
    expect(mocks.bad).not.toHaveBeenCalled();
  });

  it.each(['unavailable', 'error'])('handles a redirect when the fresh status is %s', async reason => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['twitch-mirror', '0xcreator'], { available: true, connected: true });
    mocks.status.mockResolvedValue({ available: false, connected: false, state: reason });
    window.history.replaceState(null, '', '/app/settings?tab=profile&twitch=connected#twitch-mirror');
    render(<StrictMode><QueryClientProvider client={client}><TwitchMirrorSettings /></QueryClientProvider></StrictMode>);

    await waitFor(() => expect(mocks.bad).toHaveBeenCalledExactlyOnceWith('twitchMirror.failed'));
    expect(mocks.ok).not.toHaveBeenCalled();
    expect(mocks.reveal).toHaveBeenCalledExactlyOnceWith('twitch-mirror');
    expect(window.location.search + window.location.hash).toBe('?tab=profile#twitch-mirror');
    if (reason === 'error') {
      expect(await screen.findByRole('alert')).toHaveTextContent('twitchMirror.failed');
    } else {
      await waitFor(() => expect(screen.queryByText('twitchMirror.title')).toBeNull());
    }
    expect(screen.queryByText('common.loading')).toBeNull();
    expect(screen.queryByText('twitchMirror.unavailable')).toBeNull();
  });

  it.each(['disconnected', 'rejected', 'failed'])('does not announce a link when %s', async reason => {
    if (reason === 'rejected') mocks.status.mockRejectedValue(new Error('offline'));
    else mocks.status.mockResolvedValue({ available: true, connected: reason === 'failed' });
    window.history.replaceState(null, '', '/app/settings?twitch=' + (reason === 'failed' ? 'failed' : 'connected'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['twitch-mirror', '0xcreator'], { available: true, connected: true });
    render(<QueryClientProvider client={client}><TwitchMirrorSettings /></QueryClientProvider>);
    await waitFor(() => expect(mocks.bad).toHaveBeenCalledExactlyOnceWith('twitchMirror.failed'));
    expect(mocks.ok).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });

  it.each(['signed out', 'offline'])('ignores cached confirmation while %s', async reason => {
    mocks.authenticated = reason !== 'signed out';
    onlineManager.setOnline(reason !== 'offline');
    const client = new QueryClient();
    client.setQueryData(['twitch-mirror', '0xcreator'], { available: true, connected: true });
    window.history.replaceState(null, '', '/app/settings?twitch=connected');
    await act(async () => {
      render(<QueryClientProvider client={client}><TwitchMirrorSettings /></QueryClientProvider>);
    });
    expect(window.location.search).toBe('');
    expect(mocks.ok).not.toHaveBeenCalled();
    expect(mocks.status).not.toHaveBeenCalled();
  });

  it('does not show a delayed success after unmount', async () => {
    let finish!: (value: unknown) => void;
    mocks.status.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    window.history.replaceState(null, '', '/app/settings?twitch=connected');
    const view = show();
    expect(mocks.status).toHaveBeenCalled();
    view.unmount();
    await act(async () => finish({ available: true, connected: true }));
    expect(mocks.ok).not.toHaveBeenCalled();
    expect(mocks.bad).not.toHaveBeenCalled();
  });

  it('discards confirmation after the signed-in account changes', async () => {
    let finish!: (value: unknown) => void;
    const pending = new Promise(resolve => { finish = resolve; });
    mocks.status.mockReturnValueOnce(pending).mockResolvedValue({ available: true, connected: true });
    window.history.replaceState(null, '', '/app/settings?twitch=connected');
    const client = new QueryClient();
    const tree = () => <QueryClientProvider client={client}><TwitchMirrorSettings /></QueryClientProvider>;
    const view = render(tree());
    await waitFor(() => expect(mocks.status).toHaveBeenCalled());
    mocks.address = '0xother';
    view.rerender(tree());
    await screen.findByRole('switch');
    await act(async () => finish({ available: true, connected: true }));
    expect(mocks.ok).not.toHaveBeenCalled();
    expect(mocks.bad).not.toHaveBeenCalled();
  });
});
