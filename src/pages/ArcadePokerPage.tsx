/**
 * Riftn Poker
 * ===========
 * `/arcade/poker` lists the rooms, `?table=<id>` is a table. Free chips only:
 * nothing here is bought, sold or won, and nothing touches Tokens.
 *
 * The server deals (riftn-backend src/games/poker). The rules, the hand ranks
 * and the shuffle everyone can check are in src/lib/poker, under MIT.
 */
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { ArcadeHead } from '@/components/app/arcade/ArcadeHead';
import { PokerLobby } from '@/components/app/poker/PokerLobby';
import { PokerTableView } from '@/components/app/poker/PokerTableView';
import { useAuth } from '@/contexts/AuthContext';

const PAGE_URL = 'https://riftn.com/arcade/poker';
const IMAGE = 'https://riftn.com/og/arcade-poker.jpg';

export default function ArcadePokerPage() {
  const { t } = useTranslation();
  const wallet = useAuth().walletAddress?.toLowerCase() ?? null;
  const tableId = useSearchParams()[0].get('table');
  return (
    <div data-glass-page data-theme-page-surface className="relative z-[1] min-h-screen bg-black">
      <SEOHead
        title={t('games.poker.seoTitle', { defaultValue: 'Free poker with friends | Riftn Arcade' })}
        description={t('games.poker.seoDescription', { defaultValue: "Play Hold'em and Omaha with friends in your browser. Free chips, table chat, tournaments and a shuffle you can check yourself." })}
        image={IMAGE}
        url={PAGE_URL}
        noindex={!!tableId}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'VideoGame',
          name: 'Riftn Poker',
          url: PAGE_URL,
          image: IMAGE,
          applicationCategory: 'Game',
          gamePlatform: 'Web browser',
          playMode: 'MultiPlayer',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        }}
      />
      {tableId ? (
        <div className="mx-auto max-w-[1240px] px-4 pb-24 pt-6"><PokerTableView key={tableId} id={tableId} wallet={wallet} /></div>
      ) : (
        <div className="mx-auto max-w-3xl px-4 pb-24 pt-6">
          <ArcadeHead title={t('games.poker.title', { defaultValue: 'Poker' })} line={t('games.poker.intro', { defaultValue: 'Free chips, just for fun' })} />
          <PokerLobby wallet={wallet} />
        </div>
      )}
    </div>
  );
}
