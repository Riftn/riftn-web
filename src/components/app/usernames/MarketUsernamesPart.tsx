/**
 * Usernames, as a part of the Market page
 * =======================================
 * The full Usernames view on /fractions?tab=usernames: the same Browse, Mine,
 * Sell and Offers parts as /usernames, with their own row of chips under the
 * Market tab bar. /usernames stays as its own page for links and search.
 *
 * Default export so the Market page can load it on first open.
 */
import { PageTabs } from '@/components/app/page-kit/PageKit';
import { UsernamesMarketBody, useUsernamesMarket } from '@/pages/app/UsernamesPage';

export default function MarketUsernamesPart() {
  const market = useUsernamesMarket();
  return (
    <div className="space-y-4" data-market-usernames>
      <PageTabs size="sm" value={market.tab} onChange={market.setTab} tabs={market.tabs} />
      <UsernamesMarketBody market={market} />
    </div>
  );
}
