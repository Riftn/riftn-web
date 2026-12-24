import { isBigBadge } from "./staking-badges";
import { getBadgeName } from "./staking-badge-rules";

interface Person {
  address: string;
  displayName?: string | null;
  username?: string | null;
  avatarImageUrl?: string | null;
  reaction?: string;
  badgeBalance?: number | string;
  hideBadgeAndBalance?: boolean;
}

/** Use only named rows in the existing preview, never aggregate counts. */
export function photoLikeBubbles(people: readonly Person[]) {
  const seen = new Set<string>();
  const bubbles: { address: string; avatar: string; label: string }[] = [];
  for (const person of people) {
    if (person.reaction !== "like" || person.hideBadgeAndBalance || !person.avatarImageUrl?.trim()) continue;
    const id = person.address?.trim().toLowerCase();
    if (!id || seen.has(id) || person.badgeBalance == null) continue;
    if (!isBigBadge(person.badgeBalance, person.username) &&
        getBadgeName(person.badgeBalance, person.username) !== "Megalodon") continue;
    seen.add(id);
    bubbles.push({
      address: person.address,
      avatar: person.avatarImageUrl,
      label: person.displayName || person.username || person.address.slice(0, 6) + "…" + person.address.slice(-4),
    });
    if (bubbles.length === 3) break;
  }
  return bubbles;
}
