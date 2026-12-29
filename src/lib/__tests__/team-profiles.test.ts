import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/lib/smart-wallet', () => ({ lockWallet: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })) } },
}));

import {
  beginProfileSwitch,
  canAddProfile,
  currentProfileId,
  listProfiles,
  readLiveTeamSession,
  stageTeamProfile,
  teamProfileId,
} from '@/lib/profiles';

const ME = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const OWNER = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

function signInAs(address: string) {
  localStorage.setItem('dehub_token', 'member-token');
  localStorage.setItem('dehub_refresh_token', 'member-refresh');
  localStorage.setItem('dehub_wallet', address);
  localStorage.setItem('dehub_user', JSON.stringify({ username: 'mal' }));
}

const stage = () => stageTeamProfile({
  owner: OWNER,
  actor: ME,
  actorUsername: 'mal',
  accessToken: 'team-token',
  refreshToken: 'team-refresh',
  expiresIn: 900,
  perms: { post: true },
  account: { username: 'nightshift', displayName: 'Night Shift', avatarImageUrl: null },
});

describe('team sessions as profiles', () => {
  beforeEach(() => localStorage.clear());

  it('team rows never use up the device profile allowance', () => {
    signInAs(ME);
    stage();
    const before = canAddProfile(listProfiles().filter((p) => !p.team));
    expect(canAddProfile(listProfiles())).toBe(before);
  });
  it('saves the member first, then a team row that switches into the owner', () => {
    signInAs(ME);
    const id = stage();
    expect(id).toBe(teamProfileId(OWNER, ME));
    const rows = listProfiles();
    expect(rows.some((p) => !p.team && p.address === ME)).toBe(true);
    expect(rows.find((p) => p.id === id)?.team).toEqual({ owner: OWNER, actor: ME, actorUsername: 'mal' });

    expect(beginProfileSwitch(id)).not.toBeNull();
    expect(localStorage.getItem('dehub_wallet')).toBe(OWNER);
    expect(localStorage.getItem('dehub_token')).toBe('team-token');
    expect(readLiveTeamSession()?.ownerUsername).toBe('nightshift');
    expect(currentProfileId()).toBe(id);

    // Switching back (a real switch reloads; here the guard just carries on).
    const own = listProfiles().find((p) => !p.team)!;
    beginProfileSwitch(own.id);
    expect(readLiveTeamSession()).toBeNull();
    expect(localStorage.getItem('dehub_wallet')).toBe(ME);
    expect(localStorage.getItem('dehub_token')).toBe('member-token');
  });

});
