/**
 * Chat media: every photo, GIF and voice note sent in your group, channel and
 * community chats, in one grid. Opened from Settings (all chats) and from a
 * chat's own header (that chat picked). Chips pick one chat; the tabs pick a
 * kind. Tap an item to see it big, with "Go to message".
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { LoadsAhead } from '@/components/app/LoadsAhead';
import Mic from '@/components/ui/cut-icons/mic';
import ArrowLeft from '@/components/ui/cut-icons/back';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { PageTabs } from '@/components/app/page-kit/PageKit';
import { AppState } from '@/components/app/AppState';
import { VoiceWaveformPlayer } from '@/components/app/chat/VoiceWaveformPlayer';
import { useAuth } from '@/contexts/AuthContext';
import { useUserCommunities, type Community } from '@/hooks/use-communities';
import { chatsFromMemberships } from '@/lib/community-kinds';
import { fetchChatMedia, type ChatMediaItem, type ChatMediaKind } from '@/lib/community-chat-media';
import { storageImage, deviceWidth } from '@/lib/media-url';
import { formatMessageTime } from '@/i18n/date-locale';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import { LoadFailed } from '@/components/app/LoadFailed';

const CHIP = 'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors';

interface ChatMediaSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Start on this chat (a chat's own Media button). */
  communityId?: string | null;
}

export function ChatMediaSheet(props: ChatMediaSheetProps) {
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? '';
  return <ChatMediaGallery key={`${wallet}:${props.communityId ?? ''}`} {...props} />;
}

function ChatMediaGallery({ open, onOpenChange, communityId = null }: ChatMediaSheetProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress } = useAuth();
  const memberships = useUserCommunities();
  const chats = useMemo(() => chatsFromMemberships(memberships.data, () => true), [memberships.data]);
  const [picked, setPicked] = useState<string | null>(communityId);
  const [kind, setKind] = useState<ChatMediaKind>('all');
  const [viewing, setViewing] = useState<ChatMediaItem | null>(null);
  // The drawer stays mounted for its exit animation. Reopen at the entry room.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setPicked(communityId);
      setViewing(null);
    }
  }
  const chatIds = picked ? [picked] : chats.map((c) => c.id);
  const byId = useMemo(() => new Map(chats.map((c) => [c.id, c])), [chats]);

  const media = useInfiniteQuery({
    queryKey: ['chat-media', walletAddress?.toLowerCase() ?? '', chatIds.join(','), kind],
    queryFn: ({ pageParam }) => fetchChatMedia({ communityIds: chatIds, kind, before: pageParam, walletAddress }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next,
    enabled: open && !!walletAddress && chatIds.length > 0,
    staleTime: 60_000,
  });
  const items = media.data?.pages.flatMap((p) => p.items) ?? [];
  const loading = memberships.isLoading || (media.isLoading && chatIds.length > 0);

  const tabs: { id: ChatMediaKind; label: string }[] = [
    { id: 'all', label: t('chatMedia.all', 'All') },
    { id: 'image', label: t('chatMedia.photos', 'Photos') },
    { id: 'gif', label: t('chatMedia.gifs', 'GIFs') },
    { id: 'voice', label: t('chatMedia.voice', 'Voice') },
  ];

  const goTo = (item: ChatMediaItem) => {
    const chat = byId.get(item.communityId);
    if (!chat?.slug) return;
    onOpenChange(false);
    navigate(`/communities/${encodeURIComponent(chat.slug)}?tab=chat&msg=${encodeURIComponent(item.id)}`);
  };

  return (
    <Drawer open={open} onOpenChange={(next) => { if (!next) setViewing(null); onOpenChange(next); }}>
      <DrawerContent column glass data-chat-media className="h-[90vh] h-[90dvh]">
        <DrawerHeader className="pb-2">
          <DrawerTitle className="flex items-center gap-2">
            {viewing && (
              <button
                type="button"
                onClick={() => setViewing(null)}
                aria-label={t('common.back', 'Back')}
                className="-ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            {t('chatMedia.title', 'Chat media')}
          </DrawerTitle>
        </DrawerHeader>

        {viewing ? (
          <MediaViewer item={viewing} chat={byId.get(viewing.communityId)} onGoTo={() => goTo(viewing)} />
        ) : (
          <>
            <FadeRow data-no-swipe className="flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
              <button
                aria-pressed={picked === null}
                type="button"
                data-chat-media-chip
                data-selected={picked === null ? '' : undefined}
                onClick={() => setPicked(null)}
                className={cn(CHIP, picked === null ? 'bg-white text-zinc-950' : 'bg-white/[0.06] text-zinc-200 [@media(hover:hover)]:hover:bg-white/[0.10]')}
              >
                {t('chatMedia.allChats', 'All chats')}
              </button>
              {chats.map((c) => (
                <button
                  aria-pressed={picked === c.id}
                  key={c.id}
                  type="button"
                  data-chat-media-chip
                  data-selected={picked === c.id ? '' : undefined}
                  onClick={() => setPicked(c.id)}
                  className={cn(CHIP, 'max-w-[180px] pl-1.5', picked === c.id ? 'bg-white text-zinc-950' : 'bg-white/[0.06] text-zinc-200 [@media(hover:hover)]:hover:bg-white/[0.10]')}
                >
                  <ChatFace chat={c} />
                  <span className="truncate">{c.name}</span>
                </button>
              ))}
            </FadeRow>
            <div className="px-4 pb-3">
              <PageTabs tabs={tabs} value={kind} onChange={setKind} size="sm" />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
              {loading ? (
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-lg bg-white/[0.06]" />)}
                </div>
              ) : memberships.isLoadingError || media.isLoadingError ? (
                <LoadFailed onRetry={() => (memberships.isLoadingError ? memberships.refetch() : media.refetch())} size="drawer" />
              ) : !items.length ? (
                <AppState
                  icon="images"
                  title={chats.length ? t('chatMedia.empty', 'No media here yet') : t('chatMedia.noChats', 'Join a group or community to see its media here')}
                  kind="empty"
                  size="drawer"
                />
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        data-chat-media-item={item.kind}
                        onClick={() => setViewing(item)}
                        className="relative aspect-square overflow-hidden rounded-lg bg-white/[0.06] transition-transform active:scale-[0.97]"
                      >
                        {item.kind === 'voice' ? (
                          <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center">
                            <Mic className="h-6 w-6 text-zinc-300" />
                            <span className="w-full truncate text-[11px] text-zinc-400">{item.sender.name}</span>
                          </span>
                        ) : (
                          <img
                            src={item.kind === 'image' ? storageImage(item.url, deviceWidth(140)) : item.url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        )}
                        {item.kind === 'gif' && (
                          <span data-on-media className="absolute bottom-1 left-1 rounded-[4px] bg-black/60 px-1 text-[10px] font-bold text-white">GIF</span>
                        )}
                      </button>
                    ))}
                  </div>
                  {media.hasNextPage && (
                    <LoadsAhead className="flex justify-center pt-4" onReach={media.fetchNextPage} busy={media.isFetchingNextPage || media.isFetchNextPageError}>
                      <button
                        type="button"
                        onClick={() => void media.fetchNextPage()}
                        disabled={media.isFetchingNextPage}
                        data-kit-button="quiet"
                        className="inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-sm font-semibold"
                      >
                        {media.isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" />}
                        {t('chatMedia.more', 'Show more')}
                      </button>
                    </LoadsAhead>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function ChatFace({ chat }: { chat: Community }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-avatar bg-white/[0.10] text-[10px] font-bold">
      {chat.avatar_url
        ? <img src={storageImage(chat.avatar_url, deviceWidth(20))} alt="" className="h-full w-full object-cover" />
        : chat.name?.charAt(0).toUpperCase()}
    </span>
  );
}

function MediaViewer({ item, chat, onGoTo }: { item: ChatMediaItem; chat: Community | undefined; onGoTo: () => void }) {
  const { t } = useTranslation();
  const at = new Date(item.at);
  return (
    <div data-chat-media-viewer className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-6">
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-black/30">
        {item.kind === 'voice' ? (
          <div className="w-full max-w-sm px-4"><VoiceWaveformPlayer src={item.url} /></div>
        ) : (
          <img src={item.url} alt="" className="max-h-full max-w-full object-contain" />
        )}
      </div>
      {item.caption && <p dir="auto" className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-zinc-100">{item.caption}</p>}
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{item.sender.name}</p>
          <p className="truncate text-xs text-zinc-400">
            {[chat?.name, `${at.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${formatMessageTime(at)}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        {chat?.slug && (
          <button type="button" data-kit-button="primary" onClick={onGoTo} className="inline-flex h-10 shrink-0 items-center rounded-[10px] px-4 text-sm font-semibold">
            {t('chatMedia.goToMessage', 'Go to message')}
          </button>
        )}
      </div>
    </div>
  );
}
