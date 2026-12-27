import { getAccountInfo } from "@/lib/api/dehub/users";
import { getPremiumAmong } from "@/lib/api/dehub/premium";
import { badgeHoverArt } from "@/lib/badge-hover-art";
import { PREMIUM_TICK_URL } from "@/lib/name-badge-layout";
import { getBadgeName, getBadgeUrl, parseBadgeLock, riftnGoldBadge } from "@/lib/staking-badges";
import { outroUsername } from "./brandOutro";

/** The badge the site draws beside this creator's name. No badge, a hidden one or a slow lookup never blocks the video. */
export async function outroBadgeUrl(value?: string | null, signal?: AbortSignal): Promise<string | null> {
  const username = outroUsername(value);
  if (!username || signal?.aborted) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  try {
    const account = await Promise.race([
      getAccountInfo(username),
      new Promise<null>(resolve => {
        stop = () => resolve(null);
        timer = setTimeout(stop, 2500);
        signal?.addEventListener("abort", stop, { once: true });
      }),
    ]);
    if (!account) return null;
    // The blue tick takes the animal badge's place, and is not hidden with it.
    if (account.address && (await getPremiumAmong([account.address]).catch(() => [])).length) return PREMIUM_TICK_URL;
    if (account.hideBadgeAndBalance) return null;
    const context = { lock: parseBadgeLock(account.badgeLock) };
    const url = getBadgeUrl(account.badgeBalance, username, context);
    if (!url || url === riftnGoldBadge) return url;
    const tier = getBadgeName(account.badgeBalance, username, context);
    // Killer Whale keeps its original still, as it does beside names.
    return tier === "Killer Whale" ? url : badgeHoverArt(tier)?.poster ?? url;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (stop) signal?.removeEventListener("abort", stop);
  }
}
