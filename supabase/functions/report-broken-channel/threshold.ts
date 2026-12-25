// How many viewer reports switch a TV channel off.
//
// tv-channel-health loads every channel on a schedule. When it has just seen a
// stream play, a few reports are more likely a country block or somebody's own
// connection than a dead channel, so it takes more of them.

const FRESH_MS = 24 * 60 * 60 * 1000;

export function reportsNeeded(
  channel: { check_status?: string | null; last_checked_at?: string | null },
  now = Date.now(),
): number {
  const checkedAt = Date.parse(channel.last_checked_at ?? "");
  return channel.check_status === "ok" && now - checkedAt < FRESH_MS ? 10 : 3;
}
