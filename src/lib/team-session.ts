/**
 * Team sessions on this browser.
 * ==============================
 * A team member opens someone's account from their own sign-in. The server
 * hands back a session for that account limited to the owner's switches; it is
 * saved as one more profile row (lib/profiles.ts) and opened with the ordinary
 * profile switch, so everything that already knows how to boot a saved
 * account (token refresh, the switcher, switching back) works unchanged.
 *
 * Lazily imported where possible: @/lib/profiles reaches the wallet vault.
 */
import { useEffect, useState } from 'react';
import { startTeamSession, type TeamPerm } from '@/lib/api/dehub/team';
import { PROFILES_CHANGED_EVENT, listProfiles, readLiveTeamSession, stageTeamProfile } from '@/lib/profiles';

export type LiveTeamSession = NonNullable<ReturnType<typeof readLiveTeamSession>>;

/**
 * Open the owner's account as a team member. `switchToProfile` is
 * AuthContext's; a successful switch reloads the page.
 */
export async function switchIntoTeam(
  owner: string,
  me: { address?: string | null; username?: string | null },
  switchToProfile: (id: string) => Promise<void>,
): Promise<void> {
  const session = await startTeamSession(owner);
  const id = stageTeamProfile({
    owner: session.address,
    actor: session.actor,
    actorUsername: me.username ?? null,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
    perms: session.perms,
    account: session.account,
  });
  await switchToProfile(id);
}

/** Go back to the member's own account from a team session. */
export async function switchBackFromTeam(switchToProfile: (id: string) => Promise<void>): Promise<boolean> {
  const live = readLiveTeamSession();
  if (!live) return false;
  const own = listProfiles().find((p) => !p.team && p.address.toLowerCase() === live.actor.toLowerCase());
  if (!own) return false;
  await switchToProfile(own.id);
  return true;
}

/** The live team session, kept current across switches. */
export function useLiveTeamSession(): LiveTeamSession | null {
  const [session, setSession] = useState(() => readLiveTeamSession());
  useEffect(() => {
    const sync = () => setSession(readLiveTeamSession());
    window.addEventListener(PROFILES_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROFILES_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return session;
}

/** Whether the live team session may do something (always true outside one). */
export function teamCan(session: LiveTeamSession | null, perm: TeamPerm): boolean {
  if (!session) return true;
  return session.perms?.[perm] === true;
}
