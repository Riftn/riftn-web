/**
 * Accounts, as a part of the Market page
 * ======================================
 * The full account marketplace on /fractions?tab=accounts: the same Browse
 * and Sell parts as /accounts, with their own row of chips under the Market
 * tab bar. /accounts stays as its own page for links and search.
 *
 * Default export so the Market page can load it on first open.
 */
import { PageTabs } from '@/components/app/page-kit/PageKit';
import { AccountsMarketBody, useAccountsMarket } from '@/pages/app/AccountsPage';

export default function MarketAccountsPart() {
  const market = useAccountsMarket();
  return (
    <div className="space-y-4" data-market-accounts>
      <PageTabs size="sm" value={market.tab} onChange={market.setTab} tabs={market.tabs} />
      <AccountsMarketBody market={market} />
    </div>
  );
}
