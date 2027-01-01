import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readGroups, writeGroups } from '@/lib/follow-groups';

const prefs = vi.hoisted(() => ({ hydrated: true, synced: true, setPref: vi.fn(), flushPref: vi.fn(async () => undefined) }));
const api = vi.hoisted(() => ({ getListInvites: vi.fn(), listChangesDone: vi.fn(async () => undefined) }));
vi.mock('@/contexts/UserPreferencesContext', () => ({ useUserPreferences: () => prefs }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xme', isAuthenticated: true }) }));
vi.mock('@/lib/api/dehub/list-invites', () => api);
import { applyListAnswers, useListInvites } from './use-list-invites';

const NOW = 1_800_000_000_000;
const list = (id: string, ...members: string[]) => ({ id, name: id, members });
const answer = (id: string, listId: string, address: string, joined: boolean, at = NOW - 1000) => ({ id, listId, address, joined, at });

describe('people who answered an invite link', () => {
  it('puts a yes on its list once and takes a goodbye off', () => {
    const { next, done, joined } = applyListAnswers([list('a', '0x1'), list('b', '0x1', '0x2')], [
      answer('1', 'a', '0x1', true), answer('2', 'a', '0x3', true), answer('3', 'b', '0x2', false),
    ], NOW);
    expect(next.map(g => g.members)).toEqual([['0x1', '0x3'], ['0x1']]);
    expect(done).toHaveLength(3);
    expect(joined).toBe(1);
  });

  it('waits a day for a list it does not know yet', () => {
    const fresh = answer('1', 'new', '0x1', true);
    const old = answer('2', 'gone', '0x1', true, NOW - 2 * 24 * 60 * 60 * 1000);
    expect(applyListAnswers([list('a')], [fresh, old], NOW).done).toEqual([old]);
  });
});

describe('opening your lists', () => {
  const yes = answer('1', 'a', '0x3', true, Date.now());
  const open = () => {
    const client = new QueryClient();
    renderHook(() => useListInvites(true), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  };
  beforeEach(() => {
    vi.clearAllMocks();
    writeGroups([list('a', '0x1')]);
    api.getListInvites.mockResolvedValueOnce({ links: [], changes: [yes] }).mockResolvedValue({ links: [], changes: [] });
  });

  it('saves who joined first and reports it after', async () => {
    prefs.synced = true;
    open();
    await waitFor(() => expect(api.listChangesDone).toHaveBeenCalledWith([yes]));
    expect(prefs.flushPref).toHaveBeenCalledExactlyOnceWith('followGroups', [list('a', '0x1', '0x3')]);
    expect(prefs.flushPref.mock.invocationCallOrder[0]).toBeLessThan(api.listChangesDone.mock.invocationCallOrder[0]);
  });

  it('touches nothing when the account settings could not be read', async () => {
    prefs.synced = false;
    open();
    await waitFor(() => expect(api.getListInvites).toHaveBeenCalled());
    await new Promise(done => setTimeout(done, 50));
    expect(prefs.flushPref).not.toHaveBeenCalled();
    expect(readGroups()[0].members).toEqual(['0x1']);
  });
});
