import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NameBadgePicker } from './NameBadgePicker';

const api = vi.hoisted(() => ({ me: undefined as unknown, wear: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { username: 'mira' }, walletAddress: '0xAB' }) }));
vi.mock('@/hooks/use-badge-balance', () => ({ useBadgeVisual: () => ({ url: '/crab.png', name: 'Crab' }) }));
vi.mock('@/hooks/use-self-badge-balance', () => ({ preferLiveBalance: () => 1, useSelfBadge: () => ({ balance: null, lock: null }) }));
vi.mock('@/lib/api/dehub/premium', () => ({ wearPremiumMark: api.wear }));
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

  it('stays away from people who pay for no plan', () => {
    for (const tick of [undefined, null]) {
      api.me = { tick };
      draw();
      expect(document.querySelector('[data-name-badge-picker]')).toBeNull();
    }
  });

  it('lets a member with no animal badge wear nothing', () => {
    api.me = { tick: { worn: true, canPick: false } };
    const client = draw();
    const [none, tick] = screen.getAllByRole('radio');
    expect(none.textContent).toBe('None');
    expect(tick.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(none);
    expect(api.wear).toHaveBeenCalledWith(null);
    expect(client.getQueryData(['premium-status', '0xab'])).toBeNull();
  });

  it('puts the tick or the crown on by the name at once', () => {
    api.me = { tick: { worn: false, canPick: true } };
    const client = draw();
    const [animal, tick, crown] = screen.getAllByRole('radio');
    expect(animal.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(animal);
    expect(api.wear).not.toHaveBeenCalled();
    fireEvent.click(tick);
    expect(api.wear).toHaveBeenCalledWith('tick');
    fireEvent.click(crown);
    expect(api.wear).toHaveBeenCalledWith('crown');
    expect(client.getQueryData(['premium-status', '0xab'])).toBe('crown');
  });

  it('marks the crown as the one worn', () => {
    api.me = { tick: { worn: true, canPick: true, crown: true } };
    draw();
    expect(screen.getByRole('radio', { checked: true }).textContent).toBe('Crown');
  });
});
