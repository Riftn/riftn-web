/**
 * Loaded only when "Bottom bar colour: My badge colour" is picked: paints the
 * bar's colour variables (styles/nav-gold.css) with the signed-in person's
 * badge tier. Gold until they hold a badge.
 */
import { useContext, useEffect } from 'react';
import { AuthContext } from '@/contexts/AuthContext';
import { useSelfBadge, preferLiveBalance } from '@/hooks/use-self-badge-balance';
import { useBadgeScale } from '@/hooks/use-badge-scale';
import { getBadgeName } from '@/lib/staking-badge-rules';
import { GOLD_TINT, navTintFor } from '@/lib/nav-badge-colours';

export default function NavBadgeTint() {
  const auth = useContext(AuthContext);
  const self = useSelfBadge();
  const scale = useBadgeScale();
  const balance = preferLiveBalance(auth?.user?.badgeBalance, self.balance);
  const tier = auth?.user ? getBadgeName(balance, auth.user.username, { scale, lock: self.lock }) : null;
  const tint = navTintFor(tier);

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--nav-ink', tint.ink);
    root.setProperty('--nav-hi', tint.hi);
    root.setProperty('--nav-glow', tint.glow);
    // Gold keeps its warm bar; other tiers sit on a neutral dark one.
    if (tint.ink !== GOLD_TINT.ink) root.setProperty('--nav-fill', 'rgba(9, 10, 12, 0.84)');
    else root.removeProperty('--nav-fill');
    return () => {
      root.removeProperty('--nav-fill');
      root.removeProperty('--nav-ink');
      root.removeProperty('--nav-hi');
      root.removeProperty('--nav-glow');
    };
  }, [tint.ink, tint.hi, tint.glow]);

  return null;
}
