import { useTranslation as _useCopy } from 'react-i18next';
import { PageEmpty, KitButton } from '@/components/app/page-kit/PageKit';
/**
 * Single Community Page
 * ======================
 * Header with banner/avatar, member-filtered feed, members tab, about tab, chat tab.
 */

import { lazy, Suspense, useState, useMemo, useEffect, useContext } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useHoldBottomNav } from '@/lib/bottom-nav-hold';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import Users from "@/components/ui/cut-icons/communities";
import SquarePen from "@/components/ui/cut-icons/edit";


import { useAuth } from '@/contexts/AuthContext';
import { useCommunity, useCommunityMembers, useIsCommunityMember, isMembershipLoading, useJoinCommunity, useLeaveCommunity } from '@/hooks/use-communities';
import { useChatPrefs, isMuted } from '@/hooks/use-chat-prefs';
import { roomChatId } from '@/lib/api/dehub/chat-prefs';
import { Switch } from '@/components/ui/switch';
import { useCommunityAbilities, isEffectivelyActive, isActivelyBanned } from '@/hooks/use-community-admin';
import { holderGateOf, holderGateMessage, runHolderCheck } from '@/hooks/use-holder-gate';
import { publicRoom } from '@/lib/community-sessions';
import type { Community } from '@/hooks/use-communities';
import { communityKindOf, entryPriceOf, entryStatus, isPublicChatCommunity, payCommunityEntry } from '@/lib/community-kinds';
import { adminErrorMessage } from '@/hooks/use-community-admin';
import { CommunityHeader } from '@/components/app/communities/CommunityHeader';
import { CommunityTopBar } from '@/components/app/communities/CommunityTopBar';
import { CommunitySidePanel } from '@/components/app/communities/CommunitySidePanel';
import '@/styles/community-club.css';
import { CommunityFeed } from '@/components/app/communities/CommunityFeed';
import { AddExistingPost } from '@/components/app/communities/AddExistingPost';
import { CommunityMembers } from '@/components/app/communities/CommunityMembers';
import { CommunityAbout } from '@/components/app/communities/CommunityAbout';
import { GroupBoost } from '@/components/app/communities/GroupBoost';
import { CommunityTabEmptyState, type CommunityTab } from '@/components/app/communities/CommunityTabEmptyState';
import { useAppTokensConfig } from '@/hooks/use-app-tokens';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { useGlobalDropZone } from '@/hooks/use-global-drop-zone';
import { setPostingCommunity } from '@/lib/posting-community';
import { LoadFailed } from '@/components/app/LoadFailed';
import { ChatLinesLoading } from '@/components/app/chat/ChatLoading';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { pageRowAhead } from '@/lib/page-posts';
import { useTranslation } from 'react-i18next';

/** Earned NFTs for this group or product; nothing renders unless one was made. */
// A tab's code comes with the tab. The posts are what most people open, and
// they stood behind both chats, the events and the owner's tools (400 KB).
const CommunityChat = lazyWithRetry(() => import('@/components/app/communities/CommunityChat').then(m => ({ default: m.CommunityChat })));
const PublicChat = lazyWithRetry(() => import('@/components/app/chat/PublicChat').then(m => ({ default: m.PublicChat })));
const CommunityEvents = lazyWithRetry(() => import('@/components/app/communities/CommunityEvents').then(m => ({ default: m.CommunityEvents })));
const CommunityManageSheet = lazyWithRetry(() => import('@/components/app/communities/manage/CommunityManageSheet').then(m => ({ default: m.CommunityManageSheet })));
const TokenEntryDrawer = lazyWithRetry(() => import('@/components/app/token-entry/TokenEntryDrawer').then(m => ({ default: m.TokenEntryDrawer })));
// A group or a channel opens on its chat: that code sets off as soon as the row says so.
void pageRowAhead<Community>()?.then(row => (row && communityKindOf(row) !== 'community' ? CommunityChat.preload() : undefined)).catch(() => undefined);
/** How long after the community is there its other tabs are fetched, so they open at once. */
const OTHER_TABS_MS = 2500;

const LazyEarnNftStrip = lazy(() => import('@/components/app/earn/EarnNft'));

type Tab = CommunityTab;

/** Side panel shows once the page itself is at least this wide. */
const WIDE_CLUB_PX = 1040;

function useWideClub(el: HTMLElement | null): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const read = () => setWide(el.getBoundingClientRect().width >= WIDE_CLUB_PX);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return wide;
}

export default function CommunityPage() {
  const { t: _copy } = _useCopy();
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const [searchParams] = useSearchParams();
  // ?tab=chat is where a chat notification lands.
  const initialTab: Tab = searchParams.get('tab') === 'chat' ? 'chat' : 'posts';
  const [tab, setTab] = useState<Tab>(initialTab);
  // Lazy-mount-then-keep: only the Posts tab mounts on arrival; the others
  // (chat = 200-message fetch + per-sender profile fan-out, events, members)
  // mount on first activation and then stay mounted CSS-hidden as before.
  const [visitedTabs, setVisitedTabs] = useState<Set<Tab>>(() => new Set<Tab>(['posts', initialTab]));
  const [manageOpen, setManageOpen] = useState(false);
  const [manageAsked, setManageAsked] = useState(false);
  if (manageOpen && !manageAsked) setManageAsked(true);
  // Desktop: the side panel mounts, and the chat's call/search buttons move up into the top bar.
  // Wide = room for chat plus the 340px side panel (Immersive desktop, big
  // screens). Narrower desktops (System with its right rail) and phones keep
  // one column and show the info card on top of About instead.
  const [clubEl, setClubEl] = useState<HTMLDivElement | null>(null);
  const wide = useWideClub(clubEl);
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  const activateTab = (next: Tab) => {
    setTab(next);
    setVisitedTabs(prev => (prev.has(next) ? prev : new Set(prev).add(next)));
  };
  const { t } = useTranslation();

  const { data: community, isLoading, isError, isFetching, refetch } = useCommunity(slug);
  const { data: members = [], isLoading: membersLoading, isLoadingError: membersFailed, refetch: refetchMembers } = useCommunityMembers(community?.id);
  const preferences = useChatPrefs();
  const membershipQuery = useIsCommunityMember(community?.id);
  const membership = membershipQuery.data;
  const membershipLoading = isMembershipLoading(membershipQuery);
  const joinMutation = useJoinCommunity();
  const [checkingHolder, setCheckingHolder] = useState(false);
  const [payingEntry, setPayingEntry] = useState(false);
  const { data: tokensConfig } = useAppTokensConfig(!!community && entryPriceOf(community) > 0);
  const entryWithTokens = tokensConfig?.enabled === true && tokensConfig.markets === true;
  const leaveMutation = useLeaveCommunity();

  // Membership resolves through the same helper the permission mirror uses, so
  // an elapsed timed ban reads as active here too -- the server already lets
  // that member post again, and it reuses the row rather than re-inserting.
  const isMember = isEffectivelyActive(membership);
  const { openPostModal } = useGlobalDropZone();
  const isPendingMember = !!membership && membership.status === 'pending';
  const isBanned = isActivelyBanned(membership);
  // Role alone no longer decides what an admin may do -- each control asks the
  // ability it actually needs, so a partially-privileged admin gets exactly the
  // subset of the panel the server would let them use.
  const abilities = useCommunityAbilities(community, membership);
  const memberAddresses = useMemo(() => new Set(members.map(m => m.wallet_address.toLowerCase())), [members]);

  // Groups and channels open on their chat, unless a link asked for a tab.
  const kind = communityKindOf(community);
  const chatId = community ? roomChatId(community.id) : '';
  const chatMuted = isMuted(preferences.byId.get(chatId));
  const askedTab = searchParams.get('tab');
  // A new community link can reuse the page while Chat is still selected.
  const askedManage = searchParams.get('manage');
  useEffect(() => {
    if (askedTab === 'chat' || askedTab === 'posts') {
      activateTab(askedTab);
    } else if (!askedTab && !askedManage) {
      activateTab(kind === 'community' ? 'posts' : 'chat');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, kind, askedTab, askedManage]);
  const communityId = community?.id;
  useEffect(() => {
    if (!communityId) return;
    const timer = setTimeout(() => {
      for (const part of [isPublicChatCommunity(communityId) ? PublicChat : CommunityChat, CommunityEvents]) void part.preload().catch(() => undefined);
    }, OTHER_TABS_MS);
    return () => clearTimeout(timer);
  }, [communityId]);
  const autoInvite = searchParams.get('invite') === '1';
  // A join request notification lands here with ?manage=members: open Manage
  // on Members, where requests wait (a group would otherwise open on its chat).
  useEffect(() => {
    if (askedManage && abilities.canManage) setManageOpen(true);
  }, [askedManage, abilities.canManage]);

  // Chat fills the phone screen with its own box (or Join bar) at the bottom,
  // so the phone bottom bar stands down on the Chat tab for visitors too.
  const pageOnScreen = useContext(CachedPageActiveContext);
  // Every way to start a post from this page files it here.
  const postsInto = pageOnScreen && isMember && community?.slug;
  useEffect(() => (postsInto ? setPostingCommunity(postsInto) : undefined), [postsInto]);
  useHoldBottomNav(tab === 'chat' && !!community && pageOnScreen);

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto px-3 py-4 space-y-4">
        <div className="h-32 rounded-xl theme-skeleton animate-pulse" />
        <div className="h-16 rounded-xl theme-skeleton animate-pulse" />
      </div>
    );
  }

  // A failed read is not a missing community: say it failed and offer a retry.
  if (!community && isError) {
    return (
      <div className="max-w-2xl mx-auto px-3 py-4">
        <SEOHead title={_copy("copy.62918f8e0390", { defaultValue: "{{value1}} - Riftn Community", value1: t('common.failedToLoad') })} description={t('common.somethingWentWrong')} noindex />
        <LoadFailed icon="communities" size="page" onRetry={refetch} busy={isFetching} />
      </div>
    );
  }

  if (!community) {
    return (
      <div data-empty-panes className="mx-auto max-w-2xl px-2 py-4">
        <SEOHead title={_copy("copy.62918f8e0390", { defaultValue: "{{value1}} - Riftn Community", value1: t('communities.communityNotFound') })} description={t('communities.communityNotFound')} noindex />
        <PageEmpty
          icon="communities"
          title={t('communities.communityNotFound')}
          action={<KitButton onClick={() => navigate('/app/communities')}>{t('communities.backButton')}</KitButton>}
        />
      </div>
    );
  }

  const handleJoinLeave = () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (isBanned) { toast.error(t('communities.bannedFromCommunity', { defaultValue: 'You are banned from this community' })); return; }
    if (isMember) {
      // The owner has to transfer or delete rather than walk away -- the
      // database refuses the delete, so do not offer it.
      if (abilities.isOwner) return;
      leaveMutation.mutate(community.id, {
        onSuccess: () => { toast.success(t('communities.leftCommunity')); },
      });
    } else if (isPendingMember) {
      leaveMutation.mutate(community.id, {
        onSuccess: () => { toast.success(t('communities.requestCancelled')); },
      });
    } else {
      const gate = holderGateOf(community);
      const price = abilities.isOwner ? 0 : entryPriceOf(community);
      const join = () => joinMutation.mutate({ communityId: community.id, isPrivate: community.is_private });
      // Holder groups: the database reads the wallet's balance first, and only
      // a passing read lets the membership row in.
      const holderThenJoin = async (then: () => void = join) => {
        if (!gate || abilities.isOwner) { then(); return; }
        const result = await runHolderCheck(community.id, walletAddress)
          .catch(() => ({ status: 'failed' as const }));
        if (result.status === 'open' || ('eligible' in result && result.eligible)) then();
        else toast.error(holderGateMessage(result, gate));
      };
      setCheckingHolder(true);
      (async () => {
        // From the Tokens balance: anything that would keep them out is checked
        // first, then one sheet asks for the yes.
        if (price > 0 && entryWithTokens) {
          const already = await entryStatus(community.id, walletAddress).catch(() => null);
          await holderThenJoin(already?.status === 'paid' || already?.status === 'free' ? join : () => setPayingEntry(true));
          return;
        }
        // Paid entry: tokens go straight to the owner, and the database reads
        // the transfer off the chain before it lets the member in.
        if (price > 0) {
          const paid = await payCommunityEntry(community, walletAddress);
          if (paid.status !== 'paid' && paid.status !== 'free') {
            toast.error(t('communities.entry.failed', { defaultValue: "We couldn't confirm your payment yet. If tokens left your wallet, tap Join again in a minute." }));
            return;
          }
        }
        await holderThenJoin();
      })()
        .catch((e: any) => toast.error(adminErrorMessage(e, e?.message || t('common.somethingWentWrong'))))
        .finally(() => setCheckingHolder(false));
    }
  };

  const chatTab = tab === 'chat';
  const tabs: { key: Tab; label: string }[] = [
    { key: 'posts', label: t('communities.posts') },
    { key: 'chat', label: t('communities.chatTab') },
    { key: 'events', label: _copy("copy.8d14f6e72de8", { defaultValue: "Events" }) },
    { key: 'members', label: t('communities.membersLabel') },
    { key: 'about', label: t('communities.about') },
  ];
  // Groups and channels are chats first, so Chat leads their tab row.
  if (kind !== 'community') tabs.unshift(tabs.splice(1, 1)[0]);
  const infoCard = (
    <CommunityHeader
      community={community}
      canEdit={abilities.can('change_info')}
      onOpenAbout={() => activateTab('about')}
    />
  );
  const locked = community.is_private && !isMember;

  return (
    // Club layout: one slim top bar, the tab row, then the tab filling the rest
    // of the screen. Desktop adds the info side panel on the right. Chat always
    // fills the screen exactly, so its box sits at the bottom like Messages.
    <div
      ref={setClubEl}
      data-community-club
      data-clears-top-bar
      data-community-tab={tab}
      data-wide={wide || undefined}
      className={cn('flex w-full lg:h-[calc(100dvh-var(--app-top-bar,0px))]', chatTab && 'max-lg:h-[calc(100dvh-var(--app-top-bar,0px))]')}
    >
      <SEOHead
        title={_copy("copy.62918f8e0390", { defaultValue: "{{value1}} - Riftn Community", value1: community.name })}
        description={community.description || _copy("copy.2dc2e3027208", { defaultValue: "Join {{value1}} on Riftn", value1: community.name })}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div data-community-head data-scene-pane="flush" className="shrink-0">
          <CommunityTopBar
            community={community}
            preferences={preferences}
            onOpenInfo={() => activateTab('about')}
            isMember={isMember}
            isPendingMember={isPendingMember}
            membershipLoading={membershipLoading}
            isOwner={abilities.isOwner}
            canManage={abilities.canManage}
            canInvite={!isMember || abilities.can('add_members')}
            onManage={() => setManageOpen(true)}
            isPending={checkingHolder || joinMutation.isPending || leaveMutation.isPending}
            onJoinLeave={handleJoinLeave}
            autoInvite={autoInvite}
            toolbarSlotRef={wide ? setToolbarHost : undefined}
          />

          {/* Tabs */}
          <div data-community-tabs className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.08] px-1 [scrollbar-width:none] lg:px-3">
            {tabs.map(tItem => (
              <button
                aria-pressed={tab === tItem.key}
                key={tItem.key}
                onClick={() => activateTab(tItem.key)}
                data-active={tab === tItem.key || undefined}
                className={cn(
                  'relative h-11 shrink-0 whitespace-nowrap px-3 text-sm font-semibold transition-colors',
                  tab === tItem.key ? 'text-white' : 'text-zinc-500 [@media(hover:hover)]:hover:text-white'
                )}
              >
                {tItem.label}
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-white transition-opacity duration-200',
                    tab === tItem.key ? 'opacity-100' : 'opacity-0'
                  )}
                />
              </button>
            ))}
          </div>
        </div>

        {abilities.canManage && manageAsked && (
          <Suspense fallback={null}>
            <CommunityManageSheet
              community={community}
              membership={membership}
              open={manageOpen}
              onOpenChange={setManageOpen}
              initialTab={askedManage}
            />
          </Suspense>
        )}

        <div
          data-community-body
          data-empty-panes
          className={cn('min-h-0 flex-1', chatTab ? 'flex flex-col' : 'overflow-y-auto px-3 py-4 lg:px-4')}
        >
          {community.is_private && !isMember && membershipLoading ? null : locked ? (
            <>
              {tab === 'about' && !wide && <div className="-mx-3 -mt-4">{infoCard}</div>}
              <CommunityTabEmptyState tab={tab} isPendingApproval={isPendingMember} />
            </>
          ) : (
            <>
              <div className={tab === 'posts' ? '' : 'hidden'}>
                <Suspense fallback={null}>
                  <LazyEarnNftStrip action="join_community" targetId={community.id} refreshKey={isMember} className="mb-3" />
                </Suspense>
                {walletAddress && isMember && (
                  <div className="mb-3 [&>button]:w-full">
                    <KitButton onClick={() => openPostModal(undefined, community.slug)}>
                      <SquarePen className="h-4 w-4" />{t('shareIn.newPost')}
                    </KitButton>
                  </div>
                )}
                {walletAddress && abilities.can('send_messages') && abilities.can('embed_links') && (
                  <AddExistingPost communityId={community.id} wallet={walletAddress} />
                )}
                <CommunityFeed
                  communityId={community.id}
                  wallet={walletAddress}
                  canModerate={abilities.can('delete_messages')}
                  communitySlug={community.slug}
                  memberAddresses={memberAddresses}
                  membersLoading={membersLoading}
                  isMember={isMember}
                  tickerSymbol={community.ticker_symbol}
                  tickerContractAddress={community.ticker_contract_address}
                  tickerChainId={community.ticker_chain_id}
                  tickerPairAddress={community.ticker_pair_address}
                />
              </div>
              {visitedTabs.has('chat') && (
                <div className={chatTab ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
                  <Suspense fallback={<ChatLinesLoading size="room" />}>
                  {isPublicChatCommunity(community.id) ? (
                    // The official Riftn community's chat is Public Chat.
                    <div data-community-public-chat className="min-h-0 flex-1">
                      <PublicChat embedded onBack={() => activateTab('posts')} />
                    </div>
                  ) : (
                  <CommunityChat
                    fill
                    toolbarHost={wide ? toolbarHost : null}
                    active={chatTab}
                    communityId={community.id}
                    community={community}
                    membership={membership}
                    isMember={isMember}
                    membershipLoading={membershipLoading}
                    onJoin={handleJoinLeave}
                    joining={joinMutation.isPending || checkingHolder}
                  />
                  )}
                  </Suspense>
                </div>
              )}
              {visitedTabs.has('events') && (
                <div className={tab === 'events' ? '' : 'hidden'}>
                  <Suspense fallback={<div className="space-y-3">{[1, 2].map(i => <div key={i} className="h-48 animate-pulse rounded-xl theme-skeleton" />)}</div>}>
                    <CommunityEvents
                      communityId={community.id}
                      allowExport={publicRoom(community)}
                      canCreate={abilities.can('create_events')}
                    />
                  </Suspense>
                </div>
              )}
              {visitedTabs.has('members') && (
                <div className={tab === 'members' ? '' : 'hidden'}>
                  <CommunityMembers
                    showPresence={tab === 'members' && kind === 'group'}
                    members={members}
                    loading={membersLoading}
                    onRetry={membersFailed ? refetchMembers : undefined}
                    community={community}
                    membership={membership}
                    onManage={() => setManageOpen(true)}
                  />
                </div>
              )}
              {visitedTabs.has('about') && (
                <div className={tab === 'about' ? '' : 'hidden'}>
                  {!wide && <div className="-mx-3 -mt-4 mb-2">{infoCard}</div>}
                  {kind === 'group' && walletAddress && (isMember || abilities.isOwner) && !isPublicChatCommunity(community.id) && (
                    <GroupBoost key={community.id+walletAddress} id={community.id} name={community.name}/>
                  )}
                  <CommunityAbout community={community} canManageSettings={abilities.canManageSettings} />
                  {kind === 'group' && walletAddress && (isMember || abilities.isOwner) && !isPublicChatCommunity(community.id) && (
                    <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-between gap-3">
                      <span className="text-sm font-medium text-white">
                        {t('communities.muteChat')}
                      </span>
                      <Switch
                        checked={chatMuted}
                        onCheckedChange={muted => void preferences.update(chatId, { mutedUntil: muted ? 'forever' : null })}
                      />
                    </label>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {wide && (
      <CommunitySidePanel
        community={community}
        members={members}
        card={infoCard}
        onOpenEvents={() => activateTab('events')}
        onOpenMembers={() => activateTab('members')}
      />
      )}
      {entryWithTokens && (
        <Suspense fallback={null}>
          <TokenEntryDrawer
            open={payingEntry}
            onOpenChange={setPayingEntry}
            kind="community"
            id={community.id}
            name={community.name}
            price={entryPriceOf(community)}
            onPaid={() => joinMutation.mutate({ communityId: community.id, isPrivate: community.is_private })}
          />
        </Suspense>
      )}
    </div>
  );
}
