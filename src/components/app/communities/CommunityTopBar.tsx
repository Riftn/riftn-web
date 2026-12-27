import { Suspense, useEffect, useRef, useState } from 'react';
import { RollingCount } from '@/components/ui/rolling-count';
import { ConfirmTick } from '@/components/ui/confirm-tick';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Crown, Pin, PinOff, FileText, MessageSquarePlus, Bell, BellOff, Code, LogIn } from 'lucide-react';
import Users from '@/components/ui/cut-icons/communities';
import ArrowLeft from '@/components/ui/cut-icons/back';
import LogOut from '@/components/ui/cut-icons/sign-out';
import Check from '@/components/ui/cut-icons/check';
import Link2 from '@/components/ui/cut-icons/link';
import X from '@/components/ui/cut-icons/close';
import Share2 from '@/components/ui/cut-icons/feedshare';
import Send from '@/components/ui/cut-icons/send';
import Settings2 from '@/components/ui/cut-icons/settings';
import More from '@/components/ui/cut-icons/more';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useAuth } from '@/contexts/AuthContext';
import { useGlobalDropZone } from '@/hooks/use-global-drop-zone';
import { usePinnedCommunities, usePinCommunity, useUnpinCommunity } from '@/hooks/use-communities';
import type { Community } from '@/hooks/use-communities';
import { type useChatPrefs, isMuted } from '@/hooks/use-chat-prefs';
import { roomChatId } from '@/lib/api/dehub/chat-prefs';
import { communityKindOf, isPublicChatCommunity, entryPriceOf } from '@/lib/community-kinds';
import { dehubLinkFor } from '@/lib/dehub-links';
import { storageImage, deviceWidth } from '@/lib/media-url';
import { viewerShareUrl } from '@/lib/share-url';
import { trackShare } from '@/lib/analytics';
import { copyChatEmbedCode } from '@/lib/chat-embed-code';
import { memberCountLabel } from '@/lib/member-count';
import dehubCoin from '@/assets/dehub-coin.png';

// Writing to somebody brings the private chat and the wallet along: only once an invite is asked for.
const NewConversationModal = lazyWithRetry(() =>
  import('@/components/app/chat/NewConversationModal').then(({ NewConversationModal }) => ({ default: NewConversationModal })),
);
const InviteFollowers = lazyWithRetry(() => import('./InviteFollowers').then(({ InviteFollowers }) => ({ default: InviteFollowers })));

/*
 * The community page's one slim top row: back, photo, name, a short line of
 * facts, then the actions as icons. Everything that used to be a row of big
 * buttons under the banner lives here or in the More menu, so the chat gets
 * the screen. The banner, description and editing live in the info card.
 */

interface CommunityTopBarProps {
  community: Community;
  isMember: boolean;
  isPendingMember: boolean;
  membershipLoading?: boolean;
  isOwner: boolean;
  canManage: boolean;
  canInvite: boolean;
  onManage: () => void;
  onOpenInfo: () => void;
  preferences: ReturnType<typeof useChatPrefs>;
  isPending: boolean;
  onJoinLeave: () => void;
  autoInvite?: boolean;
  /** Desktop: the chat's own buttons (call, search, text size, +) portal into this slot. */
  toolbarSlotRef?: (el: HTMLDivElement | null) => void;
}

const MENU_ROW = 'flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-sm text-white';
const ICON_BTN = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white [@media(hover:hover)]:hover:bg-white/[0.08] active:scale-[0.97] transition';

/** How long "Joined" stands where Join was. */
const WELCOME_MS = 1800;

/** True for a moment after the reader joins the community they are looking at. */
function useJustJoined(id: string, isMember: boolean, loading: boolean) {
  const last = useRef<{ id: string; isMember: boolean } | null>(null);
  const [joined, setJoined] = useState<string | null>(null);
  useEffect(() => {
    if (loading) return;
    if (last.current?.id === id && !last.current.isMember && isMember) setJoined(id);
    last.current = { id, isMember };
  }, [id, isMember, loading]);
  useEffect(() => {
    if (!joined) return;
    const timer = window.setTimeout(() => setJoined(null), WELCOME_MS);
    return () => clearTimeout(timer);
  }, [joined]);
  return isMember && joined === id;
}

export function CommunityTopBar({ community, isMember, isPendingMember, membershipLoading = false, isOwner, canManage, canInvite, onManage, onOpenInfo, preferences, isPending, onJoinLeave, autoInvite, toolbarSlotRef }: CommunityTopBarProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress } = useAuth();
  const { openPostModal } = useGlobalDropZone();
  const [inviteOpen, setInviteOpen] = useState(false);
  // Stays once it has been open, so it can close the way it opened.
  const [inviteAsked, setInviteAsked] = useState(false);
  if (inviteOpen && !inviteAsked) setInviteAsked(true);
  const [followersOpen, setFollowersOpen] = useState(!!autoInvite);
  const [followersAsked, setFollowersAsked] = useState(followersOpen);
  if (followersOpen && !followersAsked) setFollowersAsked(true);
  const { data: pinned = [] } = usePinnedCommunities(walletAddress);
  const pinMutation = usePinCommunity();
  const unpinMutation = useUnpinCommunity();
  const isPinned = pinned.some(p => p.community_id === community.id);
  const kind = communityKindOf(community);
  const entryPrice = isOwner ? 0 : entryPriceOf(community);
  const holdJoin = membershipLoading && !isOwner && !isMember;
  const joinPrimary = !holdJoin && !isOwner && !isMember && !isPendingMember;
  const welcome = useJustJoined(community.id, isMember, membershipLoading);
  const { byId: chatPrefs, update: updateChatPref } = preferences;
  const canAddToMessages = !!walletAddress && (isMember || isOwner) && kind === 'community' && !isPublicChatCommunity(community.id);
  const inMessages = !!chatPrefs.get(roomChatId(community.id))?.listedAt;
  const canMuteChat = !!walletAddress && (isMember || isOwner) && !isPublicChatCommunity(community.id);
  const chatMuted = isMuted(chatPrefs.get(roomChatId(community.id)));
  const avatarSrc = storageImage(community.avatar_url, deviceWidth(48));
  const shareUrl = () => viewerShareUrl(dehubLinkFor.community(community.slug));

  const handlePinToggle = () => {
    if (isPinned) unpinMutation.mutate(community.id);
    else if (pinned.length < 3) pinMutation.mutate({ communityId: community.id, displayOrder: pinned.length });
    else toast.error(t('communities.maxPins'));
  };

  const kindLabel = kind === 'channel'
    ? t('communities.newChat.channel', { defaultValue: 'Channel' })
    : kind === 'group'
    ? t('communities.newChat.group', { defaultValue: 'Group' })
    : null;

  return (
    <div data-community-topbar className="flex h-16 shrink-0 items-center gap-1.5 border-b border-white/[0.08] pl-1 pr-2 lg:h-[72px] lg:gap-2 lg:pl-3 lg:pr-4">
      <button
        type="button"
        onClick={() => navigate('/app/communities')}
        aria-label={t('communities.backToCommunities')}
        title={t('communities.backToCommunities')}
        className={ICON_BTN}
      >
        <ArrowLeft className="h-5 w-5" />
      </button>

      <button
        type="button"
        data-community-topbar-identity
        onClick={onOpenInfo}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[10px] py-1 pr-2 text-left"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-avatar bg-white/[0.06] lg:h-11 lg:w-11">
          {avatarSrc
            ? <img src={avatarSrc} alt="" className="h-full w-full object-cover" />
            : <Users className="h-5 w-5 text-zinc-500" />}
        </span>
        <span className="min-w-0">
          <span data-community-topbar-name className="block truncate text-[15px] font-bold leading-tight text-white lg:text-lg">{community.name}</span>
          <span className="mt-0.5 block truncate text-xs text-zinc-400 lg:text-[13px]">
            {kindLabel && <>{kindLabel} · </>}
            <RollingCount className="tabular-nums" value={community.member_count} format={(n) => memberCountLabel(t, n)} />
          </span>
        </span>
      </button>

      {joinPrimary && (
        <Button
          size="sm"
          disabled={isPending}
          onClick={onJoinLeave}
          data-community-join
          className="h-9 shrink-0 gap-1.5 rounded-[10px] bg-white px-4 font-semibold text-black hover:bg-white/90"
        >
          <LogIn className="h-4 w-4" />
          {t('communities.join')}
          {entryPrice > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">· <img src={dehubCoin} alt="" className="h-3.5 w-3.5" />{entryPrice.toLocaleString()}</span>
          )}
        </Button>
      )}
      {welcome && (
        <span role="status" data-community-joined className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-white px-4 text-sm font-semibold text-black">
          <ConfirmTick cheer={1} />{t('communities.joined')}
        </span>
      )}
      {isPendingMember && !isMember && (
        <Button
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={onJoinLeave}
          className="h-9 shrink-0 gap-1.5 rounded-[10px] border border-white/[0.12] bg-white/[0.06] px-3 text-white"
        >
          <X className="h-3.5 w-3.5" />
          {t('communities.requested')}
        </Button>
      )}

      {toolbarSlotRef && <div ref={toolbarSlotRef} data-community-topbar-slot className="flex shrink-0 items-center empty:hidden" />}

      <Popover>
        <PopoverTrigger asChild>
          <button type="button" data-community-share aria-label={t('communities.share')} title={t('communities.share')} className={ICON_BTN}>
            <Share2 className="h-[18px] w-[18px]" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-52 p-1.5">
          {isMember && canInvite && walletAddress && (
            <button onClick={() => setFollowersOpen(true)} className={`w-full hover:bg-white/10 ${MENU_ROW}`}>
              <Users className="h-4 w-4 text-zinc-400" />{t('communities.followerInvites.title')}
            </button>
          )}
          <button onClick={() => openPostModal(dehubLinkFor.community(community.slug), community.slug.toLowerCase())} className={`w-full hover:bg-white/10 ${MENU_ROW}`}>
            <FileText className="h-4 w-4 text-zinc-400" />{t('communities.post')}
          </button>
          {canInvite && (
            <button onClick={() => setInviteOpen(true)} className={`w-full hover:bg-white/10 ${MENU_ROW}`}>
              <Send className="h-4 w-4 text-zinc-400" />{t('communities.sendInMessage', { defaultValue: 'Send invite' })}
            </button>
          )}
          <button
            onClick={() => {
              navigator.clipboard.writeText(shareUrl());
              trackShare('copy_link', { kind: 'community' });
              toast.success(t('communities.linkCopied'));
            }}
            className={`w-full hover:bg-white/10 ${MENU_ROW}`}
          >
            <Link2 className="h-4 w-4 text-zinc-400" />{t('communities.copyLink')}
          </button>
          {kind !== 'community' && (
            <button type="button" onClick={() => void copyChatEmbedCode(t, community.slug)} className={`w-full hover:bg-white/10 ${MENU_ROW}`}>
              <Code className="h-4 w-4 text-zinc-400" />{t('postOptions.copyEmbedCode')}
            </button>
          )}
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              onClick={() => {
                navigator.share({ title: community.name, url: shareUrl() }).then(() => trackShare('native', { kind: 'community' })).catch(() => {});
              }}
              className={`w-full hover:bg-white/10 ${MENU_ROW}`}
            >
              <Share2 className="h-4 w-4 text-zinc-400" />{t('communities.shareLink')}
            </button>
          )}
        </PopoverContent>
      </Popover>

      {canMuteChat && (
        <button
          type="button"
          data-community-mute={chatMuted ? 'on' : 'off'}
          aria-pressed={chatMuted}
          onClick={() => updateChatPref(roomChatId(community.id), { mutedUntil: chatMuted ? null : 'forever' })}
          aria-label={chatMuted ? t('communities.mutedChat', { defaultValue: 'Muted' }) : t('communities.muteChat', { defaultValue: 'Mute' })}
          title={chatMuted
            ? t('communities.unmuteChatHint', { defaultValue: "Get alerts from this community's chat again" })
            : t('communities.muteChatHint', { defaultValue: "Stop alerts from this community's chat. You can still read it" })}
          className={`${ICON_BTN} max-sm:hidden`}
        >
          {chatMuted ? <BellOff className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />}
        </button>
      )}

      {(isMember || isOwner || canManage) && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button type="button" data-community-more aria-label={t('communities.club.more', { defaultValue: 'More' })} title={t('communities.club.more', { defaultValue: 'More' })} className={ICON_BTN}>
              <More className="h-5 w-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} data-glass-menu className="z-[150] min-w-[13rem] rounded-2xl p-1.5">
            {canMuteChat && (
              <DropdownMenuItem className={`sm:hidden ${MENU_ROW}`} onSelect={() => updateChatPref(roomChatId(community.id), { mutedUntil: chatMuted ? null : 'forever' })}>
                {chatMuted ? <BellOff className="h-4 w-4 text-zinc-400" /> : <Bell className="h-4 w-4 text-zinc-400" />}
                {chatMuted ? t('communities.mutedChat', { defaultValue: 'Muted' }) : t('communities.muteChat', { defaultValue: 'Mute' })}
              </DropdownMenuItem>
            )}
            {isMember && (
              <DropdownMenuItem className={MENU_ROW} disabled={pinMutation.isPending || unpinMutation.isPending} onSelect={handlePinToggle}>
                {isPinned ? <PinOff className="h-4 w-4 text-zinc-400" /> : <Pin className="h-4 w-4 text-zinc-400" />}
                {isPinned ? t('communities.unpin') : t('communities.pin')}
              </DropdownMenuItem>
            )}
            {canAddToMessages && (
              <DropdownMenuItem
                data-show-in-chats={inMessages ? 'on' : 'off'}
                className={MENU_ROW}
                onSelect={() => updateChatPref(roomChatId(community.id), inMessages ? { listed: false, pinned: false } : { listed: true })}
              >
                {inMessages ? <Check className="h-4 w-4 text-zinc-400" /> : <MessageSquarePlus className="h-4 w-4 text-zinc-400" />}
                {inMessages ? t('communities.inMessages', { defaultValue: 'In Messages' }) : t('communities.addToMessages', { defaultValue: 'Add to Messages' })}
              </DropdownMenuItem>
            )}
            {(canManage || isOwner) && (
              <DropdownMenuItem className={MENU_ROW} onSelect={onManage}>
                {isOwner ? <Crown className="h-4 w-4 text-zinc-400" /> : <Settings2 className="h-4 w-4 text-zinc-400" />}
                {t('communities.manageButton', { defaultValue: 'Manage' })}
              </DropdownMenuItem>
            )}
            {isMember && !isOwner && (
              <>
                <DropdownMenuSeparator className="my-1 bg-white/[0.08]" />
                <DropdownMenuItem data-community-leave className={`${MENU_ROW} text-red-400 focus:text-red-400`} disabled={isPending} onSelect={onJoinLeave}>
                  <LogOut className="h-4 w-4" />
                  {t('communities.leave')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {inviteAsked && (
        <Suspense fallback={null}>
          <NewConversationModal
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            title={t('communities.inviteToCommunity', { defaultValue: 'Invite to community' })}
            initialMessage={dehubLinkFor.community(community.slug)}
            onConversationCreated={() => {
              setInviteOpen(false);
              toast.success(t('communities.inviteSent', { defaultValue: 'Invite sent' }));
            }}
          />
        </Suspense>
      )}
      {followersAsked && isMember && canInvite && walletAddress && (
        <Suspense fallback={null}>
          <InviteFollowers open={followersOpen} onOpenChange={setFollowersOpen} communityId={community.id} slug={community.slug} wallet={walletAddress} />
        </Suspense>
      )}
    </div>
  );
}
