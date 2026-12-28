import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NameBadgePicker } from './NameBadgePicker';

const api = vi.hoisted(() => ({ me: undefined as unknown, wear: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { username: 'mira' }, walletAddress: '0xAB' }) }));
vi.mock('@/hooks/use-badge-balance', () => ({ useBadgeVisual: () => ({ url: '/crab.png', name: 'Crab' }) }));
vi.mock('@/hooks/use-self-badge-balance', () => ({ preferLiveBalance: () => 1, useSelfBadge: () => ({ balance: null, lock: null }) }));
vi.mock('@/lib/api/dehub/premium', () => ({ wearBlueTick: api.wear }));
vi.mock('@/hooks/use-premium', () => ({
  usePremium: () => ({
    me: api.me,
    change: { isPending: false, mutate: (act: () => unknown, done: { onSuccess: () => void }) => { act(); done.onSuccess(); } },
  }),
}));

const draw = (client = new QueryClient()) => {
  render(<QueryClientProvider client={client}><NameBadgePicker /></QueryClientProvider>);
  return client;
};

describe('NameBadgePicker', () => {
  beforeEach(() => api.wear.mockClear());

  it('shows only when there are two badges to choose from', () => {
    for (const tick of [undefined, null, { worn: true, canPick: false }]) {
      api.me = { tick };
      draw();
      expect(screen.queryByRole('radiogroup')).toBeNull();
    }
  });

  it('puts the tick on by the name at once', () => {
    api.me = { tick: { worn: false, canPick: true } };
    const client = draw();
    const [animal, tick] = screen.getAllByRole('radio');
    expect(animal.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(animal);
    expect(api.wear).not.toHaveBeenCalled();
    fireEvent.click(tick);
    expect(api.wear).toHaveBeenCalledWith(true);
    expect(client.getQueryData(['premium-status', '0xab'])).toBe(true);
  });
});
