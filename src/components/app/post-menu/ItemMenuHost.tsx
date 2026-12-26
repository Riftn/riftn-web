/**
 * ItemMenuHost
 * ============
 * The menu behind lib/item-menu: a person gets what a profile offers, a post
 * gets the full post menu, any other page of ours gets open / new tab / copy
 * link / share, and an assistant answer gets copy text / share. Drawn with the
 * chat MessageMenu, like every other right-click menu.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AtSign, ArrowRight, Copy, Share, TextSelect, UserCheck } from 'lucide-react';
import { MessageMenu, type MessageMenuAction } from '@/components/app/chat/MessageMenu';
import { menuIcons } from '@/components/app/chat/message-menu-kit';
import Ban from '@/components/ui/cut-icons/blocked';
import VolumeX from '@/components/ui/cut-icons/mute';
import UserPlus from '@/components/ui/cut-icons/add-account';
import MessageSquare from '@/components/ui/cut-icons/messages';
import OpenExternally from '@/components/ui/cut-icons/open-externally';
import Profile from '@/components/ui/cut-icons/profile';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { useBlockAuthor } from '@/hooks/use-block-author';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { openDmDock } from '@/hooks/use-dm-dock';
import { useFollow } from '@/hooks/use-follow';
import { useMuteAuthor } from '@/hooks/use-mute-author';
import { LIVE_ORIGIN, parseDehubLink, shareOrigin } from '@/lib/dehub-links';
import { closeItemMenu, useItemMenuState, type ItemMenuOpen } from '@/lib/item-menu';
import { personName } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import { openPostMenu } from '@/lib/post-menu';
import { viewerShareUrl } from '@/lib/share-url';

const ADDRESS = /^0x[a-f0-9]{40}$/i;

/** Who a profile address names: a handle, or a wallet for people without one. */
export function personOf(path: string): { username?: string; userId?: string } | null {
  const url = new URL(path, LIVE_ORIGIN);
  const only = url.pathname.replace(/^\/|\/$/g, '');
  if (ADDRESS.test(only)) return { userId: only };
  if (only === 'app/profile') {
    const id = url.searchParams.get('id');
    return id ? { userId: id } : null;
  }
  // Links into one tab or playlist of a profile are pages, not the person.
  if (url.search) return null;
  const link = parseDehubLink(`${LIVE_ORIGIN}${url.pathname}`);
  return link?.kind === 'profile' && link.username ? { username: link.username } : null;
}

function selectWords(el: HTMLElement) {
  el.dataset.textSelect = '';
  window.getSelection()?.selectAllChildren(el);
}

export default function ItemMenuHost() {
  const open = useItemMenuState();
  const post = useMemo(() => {
    if (!open?.path) return null;
    const link = parseDehubLink(`${LIVE_ORIGIN}${open.path}`);
    return link?.kind === 'post' && link.tokenId && !link.commentId ? link.tokenId : null;
  }, [open]);
  // Kept while the menu folds away, so its rows don't blank out first.
  const [last, setLast] = useState<ItemMenuOpen | null>(null);
  useEffect(() => {
    if (!open) return;
    if (post) { closeItemMenu(); openPostMenu(open.point, { id: post }); } else setLast(open);
  }, [open, post]);
  if (!last) return null;
  return <ItemMenuBody open={post ? null : open} item={open && !post ? open : last} />;
}

function ItemMenuBody({ open, item }: { open: ItemMenuOpen | null; item: ItemMenuOpen }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const phone = useIsMobile();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const signedIn = !!walletAddress && isAuthenticated;
  const { path, text } = item;

  const person = useMemo(() => (path ? personOf(path) : null), [path]);
  const { data: profile } = useDeHubProfile({ ...person, address: walletAddress || undefined, enabled: !!person });
  const address = profile?.walletAddress || (person?.userId && ADDRESS.test(person.userId) ? person.userId : undefined);
  const handle = (profile?.handle || person?.username || '').replace(/^@+/, '');
  const name = profile ? personName(profile) : handle;
  const isOwn = !!address && address.toLowerCase() === walletAddress?.toLowerCase();
  const { isFollowing: override, toggleFollow } = useFollow(address);
  const following = override ?? profile?.isFollowing ?? false;
  const { muteAuthor } = useMuteAuthor();
  const { blockAuthor } = useBlockAuthor();

  const copy = useCallback((value: string, done: string) => {
    navigator.clipboard.writeText(value).then(() => toast.success(done), () => toast.error(t('chatHold.copyFailed', "Couldn't copy")));
  }, [t]);

  const actions = useMemo<MessageMenuAction[]>(() => {
    const list: MessageMenuAction[] = [];
    const member = (run: () => void) => () => { if (signedIn) run(); else openLoginModal(); };
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    if (!path) {
      if (!text) return list;
      list.push({ key: 'copy-text', label: t('comments.copyText', 'Copy text'), icon: <Copy />, onSelect: () => copy(text, t('common.copied', 'Copied')) });
      // A hold opens this menu in place of the phone's own text selection, so hand that back.
      if (phone) list.push({ key: 'select-text', label: t('common.selectText', 'Select text'), icon: <TextSelect />, onSelect: () => selectWords(item.el) });
      if (canShare) list.push({ key: 'share', label: t('postOptions.share', 'Share'), icon: <Share />, onSelect: () => { navigator.share({ text }).catch(() => {}); } });
      return list;
    }

    // A row that only knew the wallet still copies the person's readable address.
    const url = `${shareOrigin()}${person?.userId && handle ? profilePath(handle) : path}`;
    list.push({
      key: 'open',
      label: person ? t('ensCard.viewProfile', 'View profile') : t('downloads.open', 'Open'),
      icon: person ? <Profile /> : <ArrowRight />,
      onSelect: () => { if (item.el.isConnected) item.el.click(); else navigate(path); },
    });
    if (!phone) list.push({ key: 'new-tab', label: t('postOptions.openInNewTab', 'Open in new tab'), icon: <OpenExternally />, onSelect: () => { window.open(url, '_blank', 'noopener'); } });

    if (person && address && !isOwn) {
      list.push({
        key: 'message', label: t('profileOptions.message', 'Message'), icon: <MessageSquare />, divided: true,
        onSelect: member(() => openDmDock({ address, username: handle || undefined, displayName: name, avatarUrl: profile?.avatarUrl })),
      });
      list.push(following
        ? { key: 'unfollow', label: t('profileOptions.unfollow', 'Unfollow'), icon: <UserCheck />, onSelect: member(() => { void toggleFollow(true, { name }); }) }
        : { key: 'follow', label: t('follow.follow', 'Follow'), icon: <UserPlus />, onSelect: member(() => { void toggleFollow(false, { name }); }) });
    }

    list.push({
      key: 'copy-link', label: t('postOptions.copyLink', 'Copy link'), icon: menuIcons.link, divided: !!person,
      onSelect: () => copy(viewerShareUrl(url), t('chatHold.mediaLinkCopied', 'Link copied')),
    });
    if (person && handle) list.push({ key: 'copy-username', label: t('profileOptions.copyUsername', 'Copy username'), icon: <AtSign />, onSelect: () => copy(`@${handle}`, t('common.copied', 'Copied')) });
    if (canShare) list.push({ key: 'share', label: t('postOptions.share', 'Share'), icon: <Share />, onSelect: () => { navigator.share({ url: viewerShareUrl(url) }).catch(() => {}); } });

    if (person && address && !isOwn) {
      list.push({ key: 'mute', label: t('network.mute', 'Mute'), icon: <VolumeX />, divided: true, onSelect: member(() => { void muteAuthor(address, name); }) });
      list.push({ key: 'block', label: t('profileOptions.block', 'Block'), icon: <Ban />, destructive: true, onSelect: member(() => { void blockAuthor(address, name); }) });
    }
    return list;
  }, [path, text, person, address, isOwn, handle, name, profile?.avatarUrl, following, phone, signedIn, item.el, t, navigate, copy, openLoginModal, toggleFollow, muteAuthor, blockAuthor]);

  const title = person ? (handle ? `@${handle}` : name) : '';
  return (
    <MessageMenu
      point={open?.point ?? null}
      onClose={closeItemMenu}
      quickReactions={null}
      allowMore={false}
      actions={actions}
      label={t('postOptions.options', 'Options')}
      header={title ? <p className="truncate text-[12px] font-semibold opacity-60">{title}</p> : null}
    />
  );
}
