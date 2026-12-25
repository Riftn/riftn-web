/**
 * Link that opens Team up on a given team (Requests 17c8bcf7: the badge card's
 * "Team: <name>" line). SuperPowersPage reads `?team=` and opens the Team up
 * drawer searching for that name. Same param in the app.
 */
export const TEAM_UP_PARAM = 'team';

export function teamUpLink(name: string): string {
  return `/app/superpowers?${TEAM_UP_PARAM}=${encodeURIComponent(name)}`;
}
