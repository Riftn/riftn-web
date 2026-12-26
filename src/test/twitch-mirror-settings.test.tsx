import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TwitchMirrorSettings } from '@/components/app/settings/TwitchMirrorSettings';

const mocks = vi.hoisted(() => ({ status: vi.fn(), enable: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), ok: vi.fn(), bad: vi.fn() }));
vi.mock('@/lib/api/dehub/twitch-mirror', () => ({ twitchMirror: mocks }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { address: '0xcreator' } }) }));
vi.mock('sonner', () => ({ toast: { success: mocks.ok, error: mocks.bad } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function show() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <TwitchMirrorSettings />
  </QueryClientProvider>);
}

describe('Twitch mirroring controls', () => {
  beforeEach(() => vi.clearAllMocks());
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

  it.each([['connected', 'ok', 'twitchMirror.connected'], ['failed', 'bad', 'twitchMirror.failed']] as const)(
    'says once that the Twitch sign-in %s and tidies the address', async (result, tone, message) => {
      mocks.status.mockResolvedValue({ available: true, connected: false });
      window.history.replaceState(null, '', `/app/settings?tab=profile&twitch=${result}#twitch-mirror`);
      show();
      await waitFor(() => expect(mocks[tone]).toHaveBeenCalledWith(message));
      expect(window.location.search).toBe('?tab=profile');
    });
});
