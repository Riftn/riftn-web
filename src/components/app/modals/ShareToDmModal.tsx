import { cn } from '@/lib/utils';
import { MessageField } from '@/components/ui/growing-field';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Share To DM Modal
 * =================
 * Lets a user send anything in Riftn into a direct message — a post, a shop
 * item, a store, a community, an event, a profile. Opened from that thing's
 * Share drawer ("Send in a message"), and as "Share to" for something shared
 * in from another app. Lists existing conversations, groups + user search.
 *
 * A tap picks a person or a group (another tap lets go), several can be
 * picked, and the button at the bottom sends to all of them at once (see
 * lib/share-send). The link renders as a rich card on the recipient's side.
 *
 * It takes a URL rather than a post id. The sheet is identical for every kind
 * of thing being shared and only the link and the preview above it vary;
 * hard-coding a tokenId is the reason "send in a message" existed on posts and
 * nowhere else.
 *
 * Rows with an arrow are not picked, they open: a new post, Public chat (sent
 * from its own box), and people who charge per message, whose chat holds the
 * payment. They rest while others are picked, so a pick is never lost.
 *
 * Groups, channels the viewer runs and communities shown in Chats are listed
 * too: there the link goes in as a normal line in the room, which shows its
 * card, the same as the app's share sheet.
 */

import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { DhbCoin } from '@/components/app/DhbAmount';
import { openDmDock } from '@/hooks/use-dm-dock';
import { ChevronDown, ChevronRight, Globe, SquarePen } from "lucide-react";

import Search from "@/components/ui/cut-icons/search";

import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input, INPUT_CLASS } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DehubLinkEmbed } from '@/components/app/cards/DehubLinkEmbed';
import { MessagePickTick } from '@/components/app/chat/MessageSelectBar';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import { messagesKeys, useConversations, useUserSearchForDM } from '@/hooks/use-messages';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { type DeHubUser, type DeHubConversation } from '@/lib/api/dehub';
import { buildAvatarUrl, extractAvatarPath } from '@/lib/media-url';
import { parseDehubLink, dehubLinkLabel } from '@/lib/dehub-links';
import { AppState } from '@/components/app/AppState';
import { BadgedName } from '@/components/app/BadgedName';
import { useAuth } from '@/contexts/AuthContext';
import { useUserCommunities, type Community } from '@/hooks/use-communities';
import { useChatPrefs } from '@/hooks/use-chat-prefs';
import { roomChatId } from '@/lib/api/dehub/chat-prefs';
import { chatsFromMemberships, communityKindOf } from '@/lib/community-kinds';
import { prepareShareFiles, sendShare, shareTargetKey, ShareFileError, ShareProgress, type ShareTarget } from '@/lib/share-send';
import { storageImage, deviceWidth } from '@/lib/media-url';
import { groupCanTake, isBareShareUrl, postCanTake, type SharedIn } from '@/lib/shared-in';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';

/** Where something shared from another app should go. */
export type SharePick =
  | { to: 'post' }
  | { to: 'public' }
  | { to: 'group'; id: string; slug: string }
  | { to: 'chat'; address: string; username?: string };

type ShareToDmModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  aboveMoment?: boolean;
} & (
  /** Absolute URL of the thing being shared — build it with `dehubLinkFor`. */
  | { url: string; incoming?: never; onPick?: never }
  /** Shared from another app: `onPick` opens a place with everything waiting in its box. */
  | { url?: never; incoming: SharedIn; onPick: (pick: SharePick) => void }
);

/**
 * Extract a per-message DM fee (DHB) from a user's dmSettings, if any.
 * `perMessageFee` / `dmSetting` are present at runtime but not on the DeHubUser
 * type, so we narrow through `unknown` rather than widening to `any`.
 */
function perMessageFeeOf(user: DeHubUser | undefined): number {
  const holder = user as { dmSettings?: unknown; dmSetting?: unknown } | undefined;
  const raw = holder?.dmSettings ?? holder?.dmSetting;
  const settings = (Array.isArray(raw) ? raw[0] : raw) as { perMessageFee?: number } | undefined;
  return Number(settings?.perMessageFee) || 0;
}

/** A chosen row, and the person behind it when it is one. */
type Picked = { to: ShareTarget; user?: DeHubUser };

function conversationFeeOf(conv: DeHubConversation): number {
  // The server's access decision takes precedence over the creator's public fee.
  if (conv.dmFee) return conv.dmFee.required && !conv.dmFee.hasFreeAccess ? conv.dmFee.fee : 0;
  return perMessageFeeOf(conv.otherUser);
}

export function ShareToDmModal({ open, onOpenChange, url = '', aboveMoment, incoming, onPick }: ShareToDmModalProps) {
  const { t: _copy } = _useCopy();
  const [caption, setCaption] = useSurfaceDraft("components/app/modals/ShareToDmModal.tsx:caption", '', url);
  const [captionOpen, setCaptionOpen] = useState(false);
  const captionLabel = _copy("copy.0e4633fab693", { defaultValue: "Add a message (optional)" });
  const [searchInput, setSearchInput] = useSurfaceDraft("components/app/modals/ShareToDmModal.tsx:searchInput", '', url);
  const search = useDebouncedValue(searchInput, 300);
  const [picked, setPicked] = useState<Map<string, Picked>>(() => new Map());
  const [sending, setSending] = useState(false);
  const progress = useRef(new ShareProgress());
  const queryClient = useQueryClient();

  const { conversations, isLoading: convosLoading, isError: convosFailed, refetch: refetchConvos } = useConversations('', open);
  const { data: userSearchResults, isLoading: isSearchingUsers } = useUserSearchForDM(search, open);
  const { walletAddress, user } = useAuth();
  const { data: memberships } = useUserCommunities();
  const { byId: chatPrefs } = useChatPrefs();
  const navigate = useNavigate();

  // Reset transient state whenever the modal opens.
  useEffect(() => {
    if (open) {
      setCaptionOpen(false);
      setCaption.initialize('');
      setSearchInput.initialize('');
      setPicked(new Map());
      progress.current = new ShareProgress();
    }
  }, [open, setCaption, setSearchInput]);

  const sharedLink = useMemo(() => parseDehubLink(url), [url]);
  // Capitalised for the toast: "Item sent to Ana", "Community sent to Ana".
  const noun = dehubLinkLabel(sharedLink ? sharedLink.kind : 'link');
  const sentLabel = noun.charAt(0).toUpperCase() + noun.slice(1);

  const buildContent = () => {
    const c = caption.trim();
    return c ? `${c}\n${url}` : url;
  };

  // Filter existing conversations by the search term (client-side).
  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    const oneToOne = conversations.filter(c => !c.isGroup && !c.groupInfo && c.otherUser?.address);
    if (!q) return oneToOne;
    return oneToOne.filter(c => {
      const u = c.otherUser;
      return (
        u?.displayName?.toLowerCase().includes(q) ||
        u?.username?.toLowerCase().includes(q) ||
        u?.address?.toLowerCase().includes(q)
      );
    });
  }, [conversations, search]);

  // Users from search who don't already have a conversation.
  const existingAddresses = useMemo(
    () => new Set(conversations.map(c => c.otherUser?.address?.toLowerCase()).filter(Boolean)),
    [conversations]
  );
  const newUserResults: DeHubUser[] = useMemo(() => {
    // Someone picked from a search stays in reach once the search is cleared.
    if (search.trim().length < 2) {
      return [...picked.values()].flatMap(({ user: u }) => (u?.address && !existingAddresses.has(u.address.toLowerCase()) ? [u] : []));
    }
    return (userSearchResults?.items || []).filter(
      (u: DeHubUser) => u.address && !existingAddresses.has(u.address.toLowerCase())
    );
  }, [userSearchResults, existingAddresses, search, picked]);

  // Rooms the viewer can post in: every group, channels they own or admin,
  // and communities they chose to show in Chats.
  const groups = useMemo(() => {
    const canPost = new Set(
      (memberships ?? [])
        .filter(m => communityKindOf(m.communities) !== 'channel' || m.role === 'owner' || m.role === 'admin')
        .map(m => m.community_id),
    );
    if (incoming && !groupCanTake(incoming)) return [];
    const q = search.trim().toLowerCase();
    return chatsFromMemberships(memberships, id => !!chatPrefs.get(roomChatId(id))?.listedAt)
      .filter(c => canPost.has(c.id) && (!q || c.name.toLowerCase().includes(q)));
  }, [memberships, chatPrefs, search, incoming]);

  const toggle = (to: ShareTarget, person?: DeHubUser) => {
    if (sending) return;
    const key = shareTargetKey(to);
    setPicked((now) => {
      const next = new Map(now);
      if (!next.delete(key)) next.set(key, { to, user: person });
      return next;
    });
  };
  const isPicked = (to: ShareTarget) => picked.has(shareTargetKey(to));

  const openWithShare = (person: DeHubUser | undefined) => {
    if (person?.address) onPick?.({ to: 'chat', address: person.address, username: person.username?.replace('@', '') });
  };

  /** Route fee-gated recipients into the chat where the payment flow lives. */
  const openPaidChat = (person: DeHubUser | undefined) => {
    if (!person?.address) return;
    if (onPick) return openWithShare(person);
    openDmDock({ address: person.address, username: person.username?.replace('@', ''), autoSendBody: buildContent() });
    onOpenChange(false);
  };

  const conversationTarget = (conv: DeHubConversation): ShareTarget => {
    const u = conv.otherUser!;
    // A row for someone never written to has no chat behind it yet.
    const isVirtual = conv.id.startsWith('new_') || /^0x[0-9a-fA-F]{40}$/i.test(conv.id);
    return { ...userTarget(u), ...(isVirtual ? {} : { conversationId: conv.id }) };
  };
  const userTarget = (u: DeHubUser) => ({
    kind: 'person' as const,
    address: u.address!,
    name: u.displayName || u.display_name || u.username || _copy('dehubLinks.recipientUser'),
    username: u.username ?? undefined,
    userId: u._id || u.id || undefined,
  });

  const sendToPicked = async () => {
    if (sending || !walletAddress || !picked.size) return;
    const chosen = [...picked.values()];
    const targets = chosen.map(({ to }) => to);
    const me = user as { _id?: string; username?: string; displayName?: string; avatarImageUrl?: string; avatarUrl?: string } | null;
    setSending(true);
    // Closed and opened again for something else meanwhile: say how it went, leave the new one alone.
    const run = progress.current;
    const here = () => progress.current === run;
    try {
      const { outcomes, chatIds } = await sendShare({
        words: incoming ? incoming.text : buildContent(),
        files: incoming ? await prepareShareFiles(incoming.files) : [],
        targets,
        me: {
          wallet: walletAddress,
          userId: me?._id || walletAddress,
          profile: { username: me?.username, displayName: me?.displayName, avatarUrl: me?.avatarImageUrl ?? me?.avatarUrl },
        },
        progress: run,
      });
      for (const id of chatIds) void queryClient.invalidateQueries({ queryKey: messagesKeys.messages(id) });
      if (chatIds.length) void queryClient.invalidateQueries({ queryKey: messagesKeys.conversations() });

      const left = chosen.filter(({ to }) => outcomes.get(shareTargetKey(to)) !== 'sent');
      const ok = chosen.length - left.length;
      if (!left.length) {
        toast.success(ok > 1
          ? _copy('chatBulk.sent', { defaultValue: 'Sent to {{count}} chats', count: ok })
          : _copy('tip.sentTo', { defaultValue: 'Sent to {{name}}', name: targets[0].name }));
        if (here()) onOpenChange(false);
        return;
      }
      // Whoever it did not reach stays picked, so the same button tries again.
      if (here()) setPicked(new Map(left.map((one) => [shareTargetKey(one.to), one])));
      if (ok > 0) toast.error(_copy('chatBulk.partSent', { defaultValue: 'Sent to {{ok}} of {{total}} chats', ok, total: chosen.length }));
      const [only] = left;
      if (here() && left.length === 1 && only.user && outcomes.get(shareTargetKey(only.to)) === 'paid') openPaidChat(only.user);
      else if (!ok) toast.error(_copy('chatBulk.notSent', { defaultValue: 'Could not send. Try again.' }));
    } catch (err) {
      console.error('[ShareToDm] send failed:', err);
      toast.error(err instanceof ShareFileError ? err.message : _copy('chatBulk.notSent', { defaultValue: 'Could not send. Try again.' }));
    } finally {
      setSending(false);
    }
  };

  /**
   * Public chat sits first: it opens the room with the link typed in the
   * composer (caption above it), and the sender posts it from there.
   */
  const publicChatName = _copy('publicChat.title', { defaultValue: 'Public chat' });
  const showPublicChat = !search.trim() || publicChatName.toLowerCase().includes(search.trim().toLowerCase());
  const sendToPublicChat = () => {
    if (onPick) return onPick({ to: 'public' });
    onOpenChange(false);
    navigate('/app/messages?chat=public', { state: { shareText: buildContent() } });
  };

  const newPostName = _copy('shareIn.newPost', { defaultValue: 'New post' });
  const showNewPost = !!incoming && postCanTake(incoming)
    && (!search.trim() || newPostName.toLowerCase().includes(search.trim().toLowerCase()));

  const hasResults = showNewPost || showPublicChat || groups.length > 0 || filteredConversations.length > 0 || newUserResults.length > 0;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column
        glass
        className={aboveMoment ? "max-h-[85dvh] z-[2147482010]" : "max-h-[85dvh]"}
        overlayClassName={aboveMoment ? "z-[2147482009]" : undefined}
        data-no-navigate
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        onPointerDown={(e: React.PointerEvent) => e.stopPropagation()}
      >
        <DrawerHeader>
          <DrawerTitle className="text-white/90 font-semibold">{incoming ? _copy('shareIn.title', { defaultValue: 'Share to' }) : _copy("copy.20e392c29da3", { defaultValue: "Send in a message" })}</DrawerTitle>
        </DrawerHeader>

        <div className="px-4 pb-2 space-y-3 overflow-y-auto overscroll-contain flex-1">
          {/* What's being shared */}
          {sharedLink && <DehubLinkEmbed link={sharedLink} compact />}
          {incoming && <IncomingPreview share={incoming} />}

          {/* Optional caption: something shared in gets its words in the chat itself */}
          {!incoming && <div>
            <button
              type="button"
              aria-expanded={captionOpen}
              aria-label={!captionOpen && caption.trim() ? `${captionLabel}: ${caption.trim()}` : captionLabel}
              onClick={() => setCaptionOpen(open => !open)}
              className="flex w-full items-center gap-2 min-h-6 text-sm text-zinc-400 hover:text-white"
            >
              <ChevronDown className={`h-4 w-4 shrink-0 ${captionOpen ? 'rotate-180' : ''}`} />
              <span className="truncate">{captionOpen ? captionLabel : caption.trim() || captionLabel}</span>
            </button>
            {captionOpen && (
              <MessageField
                autoFocus
                aria-label={captionLabel}
                value={caption}
                onValue={(words) => setCaption(words.slice(0, 500))}
                placeholder={captionLabel}
                className={cn(INPUT_CLASS, "mt-2 bg-white/5 border-white/10 text-white placeholder:text-zinc-600 rounded-xl")}
                growClassName="h-auto min-h-10 leading-5"
              />
            )}
          </div>}

          {/* Recipient search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={_copy("copy.73913e8faf3f", { defaultValue: "Search people" })}
              className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-600 rounded-xl"
            />
          </div>

          {/* Recipient list */}
          <div className="space-y-1">
            {convosLoading && filteredConversations.length === 0 && (
              <PageRowsLoading rows={5} className="px-2 py-2" />
            )}

            {showNewPost && (
              <RecipientRow
                icon={<SquarePen className="h-5 w-5" />}
                name={newPostName}
                resting={picked.size > 0}
                onOpen={() => onPick?.({ to: 'post' })}
              />
            )}
            {showPublicChat && (
              <RecipientRow
                icon={<Globe className="h-5 w-5" />}
                name={publicChatName}
                resting={picked.size > 0}
                onOpen={sendToPublicChat}
              />
            )}
            {groups.length > 0 && (
              <p className="text-zinc-500 text-xs font-medium px-1 pb-1 pt-2">{_copy('dm.shareGroups', { defaultValue: 'Groups' })}</p>
            )}
            {groups.map((group) => {
              const to: ShareTarget = { kind: 'group', id: group.id, name: group.name };
              const kind = communityKindOf(group);
              return (
                <RecipientRow
                  key={shareTargetKey(to)}
                  avatarUrl={group.avatar_url ? storageImage(group.avatar_url, deviceWidth(40)) : undefined}
                  name={group.name}
                  subtitle={kind === 'channel'
                    ? _copy('dm.shareKindChannel', { defaultValue: 'Channel' })
                    : kind === 'group'
                      ? undefined
                      : _copy('dm.shareKindCommunity', { defaultValue: 'Community' })}
                  picked={isPicked(to)}
                  onToggle={() => toggle(to)}
                />
              );
            })}
            {(groups.length > 0 || showPublicChat) && filteredConversations.length > 0 && (
              <p className="text-zinc-500 text-xs font-medium px-1 pt-3 pb-1">{_copy('explore.people', { defaultValue: 'People' })}</p>
            )}

            {filteredConversations.map((conv) => {
              const u = conv.otherUser;
              const avatarUrl = buildAvatarUrl(u?.address || '', u?.avatarImageUrl || u?.avatarUrl);
              const name = u?.displayName || u?.username ||
                _copy("copy.b512d97e7cbf", { defaultValue: "User" });
              const fee = conversationFeeOf(conv);
              const to = conversationTarget(conv);
              return (
                <RecipientRow
                  key={conv.id}
                  avatarUrl={avatarUrl}
                  name={name}
                  username={u?.username ?? undefined}
                  badgeBalance={u?.hideBadgeAndBalance ? 0 : (u as { badgeBalance?: number } | undefined)?.badgeBalance}
                  badgeLookupId={u?.hideBadgeAndBalance ? null : (u?.username || u?.address)}
                  verified={u?.isVerified || u?.is_verified}
                  fee={fee}
                  resting={picked.size > 0}
                  picked={isPicked(to)}
                  onToggle={() => toggle(to, u)}
                  onOpen={fee > 0 ? () => openPaidChat(u) : undefined}
                />
              );
            })}

            {/* New users from search */}
            {newUserResults.length > 0 && (
              <p className="text-zinc-500 text-xs font-medium px-1 pt-3 pb-1">{_copy("copy.5460ee7363b2", { defaultValue: "Other people" })}</p>
            )}
            {newUserResults.map((user) => {
              const to = userTarget(user);
              const fee = perMessageFeeOf(user);
              const avatarPath = extractAvatarPath(user);
              const avatarUrl = user.address ? buildAvatarUrl(user.address, avatarPath) : undefined;
              const name = user.displayName || user.display_name || user.username || _copy("copy.b512d97e7cbf", { defaultValue: "User" });
              return (
                <RecipientRow
                  key={shareTargetKey(to)}
                  avatarUrl={avatarUrl}
                  name={name}
                  username={user.username ?? undefined}
                  badgeBalance={user.hideBadgeAndBalance ? 0 : user.badgeBalance}
                  badgeLookupId={user.hideBadgeAndBalance ? null : (user.username || user.address)}
                  verified={user.isVerified || user.is_verified}
                  fee={fee}
                  resting={picked.size > 0}
                  picked={isPicked(to)}
                  onToggle={() => toggle(to, user)}
                  onOpen={fee > 0 ? () => openPaidChat(user) : undefined}
                />
              );
            })}

            {search.trim().length >= 2 && isSearchingUsers && (
              <PageRowsLoading rows={3} round bare />
            )}

            {convosFailed && !conversations.length && !search.trim() ? (
              <LoadFailed onRetry={refetchConvos} size="drawer" />
            ) : !convosLoading && !isSearchingUsers && !hasResults && (
              <AppState icon={search.trim() ? 'search' : 'messages'} title={search.trim() ? _copy("copy.ea574034aa5a", { defaultValue: "No people found" }) : _copy("copy.0d60084f056e", { defaultValue: "No conversations yet" })} kind={search.trim() ? 'search-empty' : 'empty'} size="compact" />
            )}
          </div>
        </div>
        <div data-share-send className="shrink-0 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] [&>button]:w-full">
          <KitButton disabled={!picked.size || sending} onClick={() => void sendToPicked()}>
            {sending && <ButtonLoader />}
            {picked.size > 1
              ? _copy('chatBulk.sendAll', { defaultValue: 'Send to {{count}}', count: picked.size })
              : _copy('dm.send', { defaultValue: 'Send' })}
          </KitButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** What is about to be shared: the pictures, or the first file's name, and the words. */
function IncomingPreview({ share }: { share: SharedIn }) {
  const [pictures, setPictures] = useState<string[]>([]);
  useEffect(() => {
    const urls = share.files.filter((f) => f.type.startsWith('image/')).slice(0, 4).map((f) => URL.createObjectURL(f));
    setPictures(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [share]);
  const label = share.text || (pictures.length ? '' : share.files.find((f) => !f.type.startsWith('image/'))?.name);
  const more = share.files.length - (pictures.length || 1);
  return (
    <div className="flex min-h-12 items-center gap-2" data-share-in-preview>
      {pictures.map((src) => <img key={src} src={src} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />)}
      {label && (
        <p className={cn(
          'min-w-0 flex-1 text-sm text-zinc-300',
          isBareShareUrl(share.text) ? 'truncate' : 'whitespace-pre-line break-words line-clamp-2',
        )}>
          {label}
        </p>
      )}
      {more > 0 && <span className="text-sm text-zinc-400">{`+${more}`}</span>}
    </div>
  );
}

const ROW = 'flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-white/[0.04] aria-checked:bg-foreground/[0.07] disabled:pointer-events-none [&:disabled>*]:opacity-45';

function RecipientRow({
  icon,
  avatarUrl,
  name,
  username,
  subtitle,
  badgeBalance,
  badgeLookupId,
  verified,
  fee = 0,
  picked = false,
  resting = false,
  onToggle,
  onOpen,
}: {
  /** Stands in for the picture on rows that are a place, not a person. */
  icon?: ReactNode;
  avatarUrl?: string;
  name: string;
  username?: string;
  /** A group's kind ("Group", "Channel"), shown where a person has their @username. */
  subtitle?: string;
  /** Staked DHB when the row carries it; otherwise the badge is looked up. */
  badgeBalance?: number;
  badgeLookupId?: string | null;
  verified?: boolean;
  fee?: number;
  picked?: boolean;
  /** Others are picked: a row that would leave the sheet waits. */
  resting?: boolean;
  onToggle?: () => void;
  /** Set when a tap opens a chat or a new post instead of picking the row. */
  onOpen?: () => void;
}) {
  const { t: _copy } = _useCopy();
  return (
    <button
      type="button"
      data-share-row
      role={onOpen ? undefined : 'checkbox'}
      aria-checked={onOpen ? undefined : picked}
      disabled={!!onOpen && resting}
      onClick={onOpen ?? onToggle}
      className={ROW}
    >
      <Avatar className="w-10 h-10">
        {avatarUrl && <AvatarImage src={avatarUrl} />}
        <AvatarFallback className="bg-zinc-700 text-white font-medium">
          {icon ?? (name.startsWith('0x') ? name.charAt(2) : name.charAt(0)).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <BadgedName
            address={badgeLookupId}
            verified={verified}
            badgeBalance={badgeBalance}
            lookupId={badgeLookupId}
            username={username}
            className="font-semibold text-white truncate"
          >
            {name}
          </BadgedName>
        </div>
        {username && <p className="text-xs text-zinc-500 truncate">@{username}</p>}
        {!username && subtitle && <p className="text-xs text-zinc-500 truncate">{subtitle}</p>}
        {fee > 0 && (
          <p className="text-[11px] text-zinc-300 mt-0.5 flex items-center gap-1">
            {fee.toLocaleString()} <DhbCoin />{_copy("copy.cf92bc9b461f", { defaultValue: " to message" })}</p>
        )}
      </div>
      {onOpen ? (
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-zinc-500" />
      ) : (
        <MessagePickTick checked={picked} />
      )}
    </button>
  );
}
