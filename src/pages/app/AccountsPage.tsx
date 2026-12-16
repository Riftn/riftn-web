import { translateCopy as _translateCopy } from '@/i18n/copy';
/**
 * Accounts Page
 * =============
 * The account marketplace: browse established accounts for sale, or put
 * yours up.
 *
 * Shares the shell the Usernames page uses — the sticky bento, the swallow
 * clip, the two glass tabs — because it is the same kind of surface and a
 * marketplace that looks like a different product for no reason is just noise.
 */

import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { PageBody, PageIsland, PageTabs, type PageTab } from '@/components/app/page-kit/PageKit';
import { BrowseTab } from '@/components/app/accounts/BrowseTab';
import { SellTab } from '@/components/app/accounts/SellTab';

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'Riftn Account Marketplace',
  get description() { return _translateCopy("copy.a0e52889552f", { defaultValue: "Buy and sell established Riftn accounts with tokens. Browse accounts by followers, uploads and age, or list your own — payment goes wallet-to-wallet." }); },
  url: 'https://riftn.com/accounts',
};

export type AccountsTab = 'browse' | 'sell';

/**
 * Which part of the marketplace is open. Shared by this page and the Accounts
 * part of the Market page (/fractions?tab=accounts), so both behave the same.
 */
export function useAccountsMarket() {
  const { t } = useTranslation();
  // The Market page keeps the part in `?sub=` (its own `?tab=` is taken).
  const [params] = useSearchParams();
  const [tab, setTab] = useState<AccountsTab>(() => (params.get('sub') === 'sell' ? 'sell' : 'browse'));
  const tabs: PageTab<AccountsTab>[] = [
    { id: 'browse', label: t('accounts.tabBrowse'), icon: 'search' },
    { id: 'sell', label: t('accounts.tabSell'), icon: 'accounts' },
  ];
  return { tab, setTab, tabs };
}

export function AccountsMarketBody({ market }: { market: ReturnType<typeof useAccountsMarket> }) {
  // Browse fills the column; Sell is a form, and a text input stretched
  // across a wide desktop column is unreadable, so it keeps a measure.
  return market.tab === 'browse' ? <BrowseTab /> : (
    <div className="max-w-2xl">
      <SellTab />
    </div>
  );
}

export default function AccountsPage() {
  const { t } = useTranslation();
  const market = useAccountsMarket();
  const [linkedParams] = useSearchParams();
  const handle = linkedParams.get('handle')?.replace(/^@/, '') || '';
  const { setTab } = market;
  useEffect(() => {
    if (handle) setTab('browse');
  }, [handle, setTab]);

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('accounts.seoTitle')}
        description={t('accounts.seoDescription')}
        image="https://riftn.com/og/accounts.jpg"
        url={handle ? `https://riftn.com/app/accounts?handle=${encodeURIComponent(handle)}` : "https://riftn.com/accounts"}
        jsonLd={JSON_LD}
      />

      <PageIsland
        icon="accounts"
        title={t('accounts.title')}
        subtitle={t('accounts.subtitle')}
        tabs={<PageTabs value={market.tab} onChange={market.setTab} tabs={market.tabs} />}
      />

      <PageBody>
        <AccountsMarketBody market={market} />
      </PageBody>
    </div>
  );
}
