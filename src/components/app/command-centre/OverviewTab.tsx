import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getAccountInfo } from '@/lib/api/dehub';
import { parseBadgeLock } from '@/lib/staking-badges';
import { useSelfBadge, preferLiveBalance } from '@/hooks/use-self-badge-balance';
import { BadgeProgress } from '@/components/app/BadgeProgress';
import { BalanceCard } from './BalanceCard';
import { IncomeChart } from './IncomeChart';
import { EngagementChart } from './EngagementChart';
import { RecentTransactions } from './RecentTransactions';
import { SubscriptionsSummary } from './SubscriptionsSummary';
import { StatsBar } from './StatsBar';
import { EarningsComparison } from './EarningsComparison';
import { PageSection } from '@/components/app/page-kit/PageKit';

export function OverviewTab() {
  const { walletAddress, user } = useAuth();
  const self = useSelfBadge();
  // Account info refreshes Team Up and lent badges. Those can expire while
  // the sign-in snapshot and the wallet's own balance stay the same.
  const { data: badge, isLoading } = useQuery({
    queryKey: ['account', 'command-centre-badge', walletAddress],
    enabled: !!walletAddress,
    refetchOnMount: 'always',
    queryFn: async () => {
      const profile = await getAccountInfo(walletAddress!);
      return {
        balance: profile.badgeBalance ?? profile.balanceData?.reduce(
          (sum, row) => sum + (row.walletBalance || 0) + (row.staked || 0), 0,
        ),
        own: profile.ownBadgeBalance,
        lock: parseBadgeLock(profile.badgeLock) ?? null,
      };
    },
  });
  const balance = badge?.balance ?? user?.badgeBalance;

  return (
    <div className="space-y-4">

      {/* Main Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BalanceCard ownBalance={badge?.own ?? user?.ownBadgeBalance ?? balance} badgeLoading={isLoading} />
        <IncomeChart />
      </div>

      {(!isLoading || balance != null) && (
        <PageSection as="div"><BadgeProgress balance={preferLiveBalance(balance, self.balance)} lock={badge?.lock} /></PageSection>
      )}

      {/* Engagement Analytics (#14) */}
      <EngagementChart />

      {/* Earnings vs other platforms */}
      <EarningsComparison />

      {/* Bottom Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <RecentTransactions />
        <SubscriptionsSummary />
      </div>

      {/* Stats Bar */}
      <StatsBar />
    </div>
  );
}
