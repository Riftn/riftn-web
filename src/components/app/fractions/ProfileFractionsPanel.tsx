/**
 * Profile Cards Panel
 * ===================
 * The Cards tab on a profile (route key `fractions`): every post this account
 * holds fractions of, drawn as a trading card.
 *
 * - Rarity comes from how many of the post's fractions are out in the world,
 *   so a post with 8 out is Legendary and one with 600 out is Common.
 * - A creator's posts with fractions out make up their set. Holding one card
 *   of each earns the set badge, shown at the top.
 * - On someone else's profile every card has Trade: offer one of yours for
 *   it, card for card, no money. On your own, every card keeps Sell, and your
 *   trades (offers to you, offers you sent) sit above the cards.
 *
 * Holdings, rarity and sets come from the API (riftn-backend src/cards), which
 * reads every balance on-chain.
 */

import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageEmpty, KitButton } from '@/components/app/page-kit/PageKit';
import { useContext, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Award, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthContext } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useMyListings } from '@/hooks/use-fraction-marketplace';
import { fractionsListed } from '@/lib/market/my-asks';
import { useCardBinder } from '@/hooks/use-card-binder';
import { useHiddenCards } from '@/hooks/use-hidden-cards';
import { cardKey } from '@/lib/hidden-cards';
import { formatCount } from '@/lib/format-count';
import { CoAuthorFace } from '@/components/app/cards/CoAuthorByline';
import { TradingCard, personName } from '@/components/app/cards-game/TradingCard';
import { CardTradeDrawer } from '@/components/app/cards-game/CardTradeDrawer';
import { CardTradesList } from '@/components/app/cards-game/CardTradesList';
import type { CardBinder, CardPerson, CardSetData, CardTrade, TradingCardData } from '@/lib/cards/card-data';
import { SellFractionsDrawer } from './SellFractionsDrawer';
import { SendFractionsDrawer } from './SendFractionsDrawer';
import { CardActionsDrawer } from './CardActionsDrawer';
import Send from '@/components/ui/cut-icons/send';
import Sort from '@/components/ui/cut-icons/sort';

interface ProfileFractionsPanelProps {
  profileAddress: string | undefined;
  /** The profile's handle, for "Offer trade to @name". */
  profileName?: string;
  /** State gallery: fixed cards and trades instead of the API. */
  preview?: { binder: CardBinder; own: boolean; trades?: CardTrade[] };
}

const face = (p: CardPerson) => ({
  address: p.address,
  username: p.username ?? undefined,
  displayName: p.displayName ?? undefined,
  avatarImageUrl: p.avatarImageUrl ?? undefined,
});

function SetRow({ set, active, onPick }: { set: CardSetData; active: boolean; onPick: () => void }) {
  const { t } = useTranslation();
  const pct = Math.round((set.held / Math.max(1, set.size)) * 100);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      data-card-set
      data-complete={set.complete ? 'true' : undefined}
      className="flex w-full items-center gap-3 rounded-[10px] px-1 py-2 text-left transition-colors [@media(hover:hover)]:hover:bg-white/5"
    >
      <CoAuthorFace user={face(set.creator)} className="h-9 w-9 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-white">
            {t('cards.setOf', { name: personName(set.creator), defaultValue: "{{name}}'s set" })}
          </p>
          {set.complete && (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-400">
              <Award className="h-3 w-3" />
              {t('cards.complete', { defaultValue: 'Complete' })}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 text-xs tabular-nums text-zinc-400">
            {t('cards.setProgress', { held: formatCount(set.held), size: formatCount(set.size), defaultValue: '{{held}} of {{size}}' })}
          </span>
        </div>
      </div>
      {active && <span className="shrink-0 text-xs font-medium text-white">{t('cards.showing', { defaultValue: 'Showing' })}</span>}
    </button>
  );
}

const SORT_KEY = 'riftn.cardSort';
type CardSort = 'rarest' | 'newest';
function readSort(): CardSort {
  try { return localStorage.getItem(SORT_KEY) === 'newest' ? 'newest' : 'rarest'; } catch { return 'rarest'; }
}

export function ProfileFractionsPanel({ profileAddress, profileName, preview }: ProfileFractionsPanelProps) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const walletAddress = auth?.walletAddress ?? null;
  const isAuthenticated = !!auth?.isAuthenticated;
  const navigate = useNavigate();
  const [selling, setSelling] = useState<TradingCardData | null>(null);
  const [trading, setTrading] = useState<TradingCardData | null>(null);
  const [sending, setSending] = useState<TradingCardData | null>(null);
  // Your own card tapped: List / Transfer sheet.
  const [acting, setActing] = useState<TradingCardData | null>(null);
  const [shelf, setShelf] = useState<'all' | 'created' | 'collected'>('all');
  const [setFilter, setSetFilter] = useState<string | null>(null);

  const live = useCardBinder(preview ? null : profileAddress);
  const data = preview?.binder ?? live.data;
  const { isLoading, isLoadingError, refetch } = preview ? { isLoading: false, isLoadingError: false, refetch: () => undefined } : live;
  const isOwnProfile = preview ? preview.own : !!profileAddress && profileAddress.toLowerCase() === walletAddress?.toLowerCase();
  // Cards the owner took off this list stay owned, just not shown. The owner
  // can show them again (and bring each back from its menu).
  const { hidden, setHidden } = useHiddenCards(preview ? null : profileAddress);
  const [showHidden, setShowHidden] = useState(false);
  const { data: listings = [] } = useMyListings(isOwnProfile && !preview ? walletAddress : null);
  const listed = useMemo(() => fractionsListed(listings), [listings]);
  const stuckNote = (card: TradingCardData) => {
    const count = listed.get(cardKey(card)) ?? 0;
    return count > 0 && count >= (card.balance ?? 0) ? t('fractions.giftListedNote', { count }) : undefined;
  };
  // The server sends the rarest first; newest is by post.
  const [sort, setSort] = useState<CardSort>(readSort);
  const flipSort = () => {
    const next: CardSort = sort === 'newest' ? 'rarest' : 'newest';
    setSort(next);
    try { localStorage.setItem(SORT_KEY, next); } catch { /* private window: this visit only */ }
  };
  const allCards = useMemo(() => {
    const list = data?.cards ?? [];
    return sort === 'newest' ? [...list].sort((a, b) => Number(b.tokenId) - Number(a.tokenId)) : list;
  }, [data, sort]);
  const hiddenCount = useMemo(() => allCards.filter((c) => hidden.has(cardKey(c))).length, [allCards, hidden]);
  const everything = useMemo(
    () => (isOwnProfile && showHidden ? allCards : allCards.filter((c) => !hidden.has(cardKey(c)))),
    [allCards, hidden, isOwnProfile, showHidden],
  );
  const created = everything.filter((c) => c.isCreator);
  const collected = everything.filter((c) => !c.isCreator);
  const shelved = shelf === 'created' ? created : shelf === 'collected' ? collected : everything;
  const activeSet = setFilter ? data?.sets.find((s) => `${s.chainId}:${s.creator.address}` === setFilter) ?? null : null;
  const cards = activeSet ? everything.filter((c) => c.chainId === activeSet.chainId && activeSet.tokenIds.includes(c.tokenId)) : shelved;

  if (isLoading) {
    return (
      <PageRowsLoading rows={5} className="py-3" />
    );
  }

  if (isLoadingError) {
    return (
      <LoadFailed icon="fractions" onRetry={refetch} size="section" />
    );
  }

  if (everything.length === 0) {
    return (
      <div className="px-3" data-empty-panes>
        {isOwnProfile && <div className="py-3"><CardTradesList preview={preview?.trades} /></div>}
        <PageEmpty
          icon="fractions"
          title={t('cards.emptyTitle', { defaultValue: 'No cards yet' })}
          body={isOwnProfile ? t('cards.emptyOwn', { defaultValue: 'Every fraction you hold becomes a trading card. Buy one on the market to start your collection.' }) : undefined}
          action={isOwnProfile ? <KitButton onClick={() => navigate('/app/fractions')}>{t('fractions.browseTheMarket')}</KitButton> : undefined}
        />
      </div>
    );
  }

  const sets = data?.sets ?? [];
  const badges = data?.badges ?? [];
  const canTrade = !isOwnProfile && (!!preview || (!!isAuthenticated && !!walletAddress));

  return (
    <div className="p-3 space-y-4" data-card-binder>
      {selling && (
        <SellFractionsDrawer
          tokenId={selling.tokenId}
          chainId={selling.chainId}
          post={{ title: selling.title || undefined, imageUrl: selling.imageUrl || undefined, type: selling.postType || undefined }}
          held={selling.balance}
          open
          onOpenChange={(v) => { if (!v) setSelling(null); }}
        />
      )}
      {sending && (
        <SendFractionsDrawer
          tokenId={sending.tokenId}
          chainId={sending.chainId}
          post={{ title: sending.title || undefined, imageUrl: sending.imageUrl || undefined, type: sending.postType || undefined }}
          open
          onOpenChange={(v) => { if (!v) setSending(null); }}
        />
      )}
      {isOwnProfile && (
        <CardActionsDrawer
          card={acting}
          onClose={() => setActing(null)}
          onList={(c) => { setActing(null); setSelling(c); }}
          onTransfer={(c) => { setActing(null); setSending(c); }}
          onOpenPost={(c) => { setActing(null); navigate(`/app/post/${c.tokenId}/info`); }}
          hidden={!!acting && hidden.has(cardKey(acting))}
          onToggleHidden={(c, hide) => { setActing(null); void setHidden(c, hide); }}
        />
      )}
      <CardTradeDrawer want={trading} owner={profileAddress || ''} ownerName={profileName} onClose={() => setTrading(null)} />

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-xs text-zinc-400">
          {t('cards.cardCount', { count: everything.length, value: formatCount(everything.length), defaultValue: '{{value}} cards' })}
          {sets.length > 0 && (
            <>
              {' · '}
              {t('cards.setsComplete', {
                count: badges.length,
                value: formatCount(badges.length),
                defaultValue: '{{value}} sets complete',
              })}
            </>
          )}
        </p>
        {everything.length > 1 && (
          <button
            type="button"
            onClick={flipSort}
            data-card-sort={sort}
            className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-white"
          >
            <Sort className="h-4 w-4" />
            {sort === 'newest' ? t('cards.sortNewest', { defaultValue: 'Newest' }) : t('cards.sortRarest', { defaultValue: 'Rarest' })}
          </button>
        )}
        </div>
        {badges.length > 0 && (
          <div className="flex flex-wrap gap-x-3 gap-y-1" data-card-badges>
            {badges.slice(0, 6).map((b) => (
              <span
                key={`${b.chainId}:${b.creator.address}`}
                title={t('cards.badgeTitle', { name: personName(b.creator), defaultValue: "Completed {{name}}'s set" })}
                className="inline-flex items-center gap-1 text-xs text-zinc-300"
              >
                <Award className="h-3 w-3" />
                {personName(b.creator)}
              </span>
            ))}
          </div>
        )}
      </div>

      {isOwnProfile && <CardTradesList preview={preview?.trades} />}

      {sets.length > 0 && (
        <section className="flex flex-col" data-card-sets>
          <h3 className="text-sm font-semibold text-white">{t('cards.setsTitle', { defaultValue: 'Sets' })}</h3>
          {sets.slice(0, 6).map((s) => {
            const key = `${s.chainId}:${s.creator.address}`;
            return <SetRow key={key} set={s} active={setFilter === key} onPick={() => setSetFilter((v) => (v === key ? null : key))} />;
          })}
        </section>
      )}

      {!activeSet && created.length > 0 && collected.length > 0 && (
        <div className="flex gap-2" role="tablist" data-fraction-shelves>
          {([
            ['all', t('collect.shelfAll', { defaultValue: 'All' })],
            ['created', t('collect.shelfCreated', { defaultValue: 'Created' })],
            ['collected', t('collect.shelfCollected', { defaultValue: 'Collected' })],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={shelf === id}
              data-kit-chip
              data-size="sm"
              data-active={shelf === id ? 'true' : undefined}
              onClick={() => setShelf(id)}
            >
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {isOwnProfile && hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setShowHidden((v) => !v)}
          data-hidden-cards-toggle
          className="text-xs font-medium text-zinc-400 transition-colors [@media(hover:hover)]:hover:text-white"
        >
          {showHidden
            ? t('cards.hideRemoved', { defaultValue: 'Hide removed cards' })
            : t('cards.showRemoved', { count: hiddenCount, value: formatCount(hiddenCount), defaultValue: 'Show {{value}} removed' })}
        </button>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {cards.map((card) => (
          <div key={`${card.chainId}-${card.tokenId}`} className={hidden.has(cardKey(card)) ? 'flex flex-col gap-2 opacity-50' : 'flex flex-col gap-2'} data-card-removed={hidden.has(cardKey(card)) ? true : undefined}>
            <button
              type="button"
              onClick={() => (isOwnProfile ? setActing(card) : navigate(`/app/post/${card.tokenId}/info`))}
              aria-haspopup={isOwnProfile ? 'dialog' : undefined}
              data-own-card={isOwnProfile ? true : undefined}
              className="block w-full rounded-xl text-left transition-transform active:scale-[0.97]"
            >
              <TradingCard {...card} count={card.balance} />
            </button>
            {isOwnProfile ? (
              <div className="flex gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setSelling(card)} className="h-8 min-w-0 flex-1 rounded-lg px-2 text-xs" data-card-list-button>
                  <Tag className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                  <span className="truncate">{t('nftMarket.list', { defaultValue: 'List' })}</span>
                </Button>
                <Button size="sm" variant="secondary" onClick={() => { const note = stuckNote(card); if (note) toast.message(note); else setSending(card); }} aria-disabled={!!stuckNote(card) || undefined} title={stuckNote(card)} className={cn('h-8 min-w-0 flex-1 rounded-lg px-2 text-xs', stuckNote(card) && 'opacity-40')} data-card-transfer-button>
                  <Send className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                  <span className="truncate">{t('copy.dde8bef78cbb', { defaultValue: 'Transfer' })}</span>
                </Button>
              </div>
            ) : canTrade ? (
              <Button size="sm" variant="secondary" onClick={() => setTrading(card)} className="h-8 w-full rounded-lg text-xs" data-card-trade-button>
                <ArrowLeftRight className="w-3.5 h-3.5 mr-1.5" />
                {t('cards.trade', { defaultValue: 'Trade' })}
              </Button>
            ) : null}
          </div>
        ))}
        {activeSet?.missing.map((m) => (
          <button
            key={`missing-${m.tokenId}`}
            type="button"
            onClick={() => navigate(`/app/post/${m.tokenId}/info`)}
            className="block w-full rounded-xl text-left"
            aria-label={t('cards.missingCard', { defaultValue: 'Missing from the set' })}
          >
            <TradingCard {...m} creator={activeSet.creator} rarity={null} missing />
          </button>
        ))}
      </div>
    </div>
  );
}
