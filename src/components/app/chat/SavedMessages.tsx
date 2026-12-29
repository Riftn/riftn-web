import { LoadFailed } from '@/components/app/LoadFailed';
import { GrowingTextarea } from '@/components/ui/growing-field';
import { useMemo, useState, type ReactNode } from 'react';
import { AppState } from '@/components/app/AppState';
import { BackToTop } from '@/components/app/BackToTop';
import { initialOf } from '@/lib/person-name';
import { ArrowLeft, ArrowUp, ArrowUpDown, Bookmark, Check, ChevronDown, Folder, FolderPlus, Menu, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SavedContextMenu, savedDropdownItems, type SavedMenuAction } from '@/components/app/chat/SavedMenu';
import { formatCount } from '@/lib/format-count';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { buildAvatarUrl } from '@/lib/media-url';
import { SAVED_SORT_KEY, moveSavedChat, orderSavedChats, parseSavedSort, type SavedSort } from '@/lib/saved-sort';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { SavedFolderPickList } from '@/components/app/chat/SavedFolderPicker';
import { SavedMessageLine, useSavedGist } from '@/components/app/chat/SavedMessageLine';
import {
  MAX_SAVED_FOLDER_NAME, moveSavedMessages, newSavedFolderId, pinSavedMessage, putSavedFolders,
  savedFoldersKey, sendToSaved, setSavedMessage, useSavedFolders, useSavedMessages,
  type SavedFolder, type SavedFolders, type SavedMessage,
} from '@/lib/api/dehub/saved-messages';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

const ICON_BTN = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-300 [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white';
const SECTION = 'flex items-center gap-1.5 px-1 pb-1.5 text-[12px] font-semibold text-zinc-300';
/** The names (and the pinned block) this person folded away, kept on this device. */
const CLOSED_KEY = 'riftn.savedClosed';
const readClosed = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; }
  catch { return []; }
};
const readSort = () => { try { return parseSavedSort(localStorage.getItem(SAVED_SORT_KEY)); } catch { return parseSavedSort(null); } };
const SORTS = ['chat', 'name', 'mine', 'date'] as const;
const byName = (a: SavedFolder, b: SavedFolder) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });

/** The "Saved messages" chip in the chat tabs row. It opens the Saved messages page; it never filters the list. */
export function SavedMessagesChip({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" role="tab" aria-selected={false} data-chat-tab="saved" onClick={onOpen}>
      <Bookmark className="h-3.5 w-3.5" />
      <span className="whitespace-nowrap">{t('dm.savedMessages', { defaultValue: 'Saved messages' })}</span>
    </button>
  );
}

/**
 * Saved messages as its own chat page: full height like an open chat, a
 * header with back, folder lines (A to Z, pinned folders first) on the top
 * level, pinned messages, then each saved line as the chat shows it.
 */
export function SavedMessagesView({ address, chats, onBack, onOpenChat, initialText = '' }: {
  initialText?: string;
  address: string;
  chats: { id: string; name: string }[];
  onBack: () => void;
  /** Opens the message's chat at that line. */
  onOpenChat?: (item: SavedMessage) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  /** The folder being looked at; null = the top level. */
  const [folderId, setFolderId] = useState<string | null>(null);
  /** Naming a new folder (`new`) or renaming one (its id). */
  const [naming, setNaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  /** The saved message being moved: shows the folder picker. */
  const [moving, setMoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const foldersQuery = useSavedFolders(address, true);
  const list = useSavedMessages(address, true, folderId);
  const folders = foldersQuery.data?.folders ?? [];
  const placements = foldersQuery.data?.placements ?? {};
  const pins = useMemo(() => new Set(foldersQuery.data?.pins ?? []), [foldersQuery.data]);
  const title = t('dm.savedMessages', { defaultValue: 'Saved messages' });
  const folder = folders.find(f => f.id === folderId) ?? null;
  const pinned = list.data?.pages[0]?.pinned ?? [];
  const [sort, setSort] = useState(readSort);
  const saveSort = (next: SavedSort) => {
    setSort(next);
    try { localStorage.setItem(SAVED_SORT_KEY, JSON.stringify(next)); } catch { /* storage off: lasts until you leave */ }
  };
  const [closed, setClosed] = useState(readClosed);
  const toggleClosed = (id: string) => {
    const next = closed.includes(id) ? closed.filter(c => c !== id) : [...closed, id];
    setClosed(next);
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify(next)); } catch { /* storage off: folds last until you leave */ }
  };
  const sentTime = (item: SavedMessage) =>
    Date.parse(item.message?.createdAt ?? '') || parseInt(item.messageId.slice(0, 8), 16) * 1000 || 0;
  const items = list.data?.pages.flatMap(page => page.items) ?? [];
  const here = folderId ? [] : [...folders].sort(byName);
  const pinnedFolders = here.filter(f => f.pinned);
  const otherFolders = here.filter(f => !f.pinned);
  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const id of Object.values(foldersQuery.data?.placements ?? {})) out[id] = (out[id] ?? 0) + 1;
    return out;
  }, [foldersQuery.data]);

  const failed = () => toast.error(t('savedFolders.failed', { defaultValue: 'Could not update your folders' }));
  const store = (next: SavedFolders) => queryClient.setQueryData(savedFoldersKey(address), next);
  const refreshLists = () => queryClient.invalidateQueries({ queryKey: ['saved-dm-messages', address.toLowerCase()] });
  const [draft, setDraft] = useState(initialText);
  const [sending, setSending] = useState(false);
  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await sendToSaved(text);
      setDraft('');
      void refreshLists();
    } catch {
      toast.error(t('dm.saveFailed', { defaultValue: 'Could not save this message' }));
    } finally {
      setSending(false);
    }
  };
  const folderName = (id: string | null) => (id ? queryClient.getQueryData<SavedFolders>(savedFoldersKey(address))?.folders.find(f => f.id === id)?.name : title);

  const submitName = async () => {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean || busy) return;
    const next = naming === 'new'
      ? [...folders, { id: newSavedFolderId(), name: clean, parent: null }]
      : folders.map(f => (f.id === naming ? { ...f, name: clean } : f));
    setBusy(true);
    try { store(await putSavedFolders(next)); setNaming(null); setName(''); }
    catch { failed(); }
    finally { setBusy(false); }
  };

  /** What was inside goes back to the top of Saved messages; nothing gets unsaved. */
  const deleteFolder = async (target: SavedFolder) => {
    setBusy(true);
    try {
      store(await putSavedFolders(folders.filter(f => f.id !== target.id)));
      await refreshLists();
      if (folderId === target.id) setFolderId(null);
      toast.success(t('savedFolders.deletedTop', { defaultValue: 'Folder deleted. What was inside is back in Saved messages' }));
    } catch { failed(); }
    finally { setBusy(false); }
  };

  const toggleFolderPin = async (target: SavedFolder) => {
    setBusy(true);
    try { store(await putSavedFolders(folders.map(f => (f.id === target.id ? { ...f, pinned: !target.pinned } : f)))); }
    catch { failed(); }
    finally { setBusy(false); }
  };

  const moveTo = async (target: string | null) => {
    if (!moving) return;
    setBusy(true);
    try {
      const next = await moveSavedMessages([moving], target);
      if (next) store(next);
      await refreshLists();
      setMoving(null);
      toast.success(t('savedFolders.moved', { defaultValue: 'Moved to {{name}}', name: folderName(target) }));
    } catch { failed(); }
    finally { setBusy(false); }
  };

  const togglePin = async (item: SavedMessage) => {
    const next = !pins.has(item.messageId);
    try {
      store(await pinSavedMessage(item.messageId, next));
      await refreshLists();
      toast.success(next ? t('savedFolders.pinnedToast', { defaultValue: 'Pinned to the top' }) : t('savedFolders.unpinnedToast', { defaultValue: 'Unpinned' }));
    } catch { failed(); }
  };

  const line = (item: SavedMessage) => (
    <SavedMessageLine
      key={item.messageId}
      item={item}
      pinned={pins.has(item.messageId)}
      onOpen={() => { if (onOpenChat) { onOpenChat(item); return; } onBack(); navigate(`/app/messages?conversation=${item.conversationId}&msg=${item.messageId}`); }}
      onPin={() => void togglePin(item)}
      onMove={() => setMoving(item.messageId)}
      onRemove={async () => {
        try {
          await setSavedMessage(item.conversationId, item.messageId, false);
          await Promise.all([list.refetch(), foldersQuery.refetch()]);
        } catch { toast.error(t('dm.removeSaveFailed', { defaultValue: 'Could not remove saved message' })); }
      }}
    />
  );

  const nameRow = (
    <form data-saved-folder-name className="flex flex-col gap-2 py-1" onSubmit={(e) => { e.preventDefault(); void submitName(); }}>
      <input
        autoFocus
        value={name}
        maxLength={MAX_SAVED_FOLDER_NAME}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setNaming(null); } }}
        placeholder={t('savedFolders.folderName', { defaultValue: 'Folder name' })}
        className="h-11 w-full min-w-0 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none sm:text-sm"
      />
      <div className="grid grid-cols-2 gap-2">
        {/* Same markup as the page kit's KitButton. */}
        <button type="button" data-kit-button="quiet" onClick={() => setNaming(null)}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
        <button type="submit" data-kit-button="primary" disabled={!name.trim() || busy}>
          {naming === 'new' ? t('savedFolders.create', { defaultValue: 'Create' }) : t('common.save', { defaultValue: 'Save' })}
        </button>
      </div>
    </form>
  );

  const folderActions = (target: SavedFolder): SavedMenuAction[] => [
    { key: 'pin', icon: target.pinned ? <PinOff className="mr-2 h-4 w-4" /> : <Pin className="mr-2 h-4 w-4" />,
      label: target.pinned ? t('savedFolders.unpinFolder', { defaultValue: 'Unpin folder' }) : t('savedFolders.pinFolder', { defaultValue: 'Pin folder' }),
      onSelect: () => void toggleFolderPin(target) },
    { key: 'rename', icon: <Pencil className="mr-2 h-4 w-4" />, label: t('savedFolders.rename', { defaultValue: 'Rename' }), onSelect: () => { setNaming(target.id); setName(target.name); } },
    { key: 'delete', icon: <Trash2 className="mr-2 h-4 w-4" />, label: t('savedFolders.delete', { defaultValue: 'Delete folder' }), onSelect: () => void deleteFolder(target), danger: true, disabled: busy },
  ];

  const folderMenu = (target: SavedFolder) => (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className={ICON_BTN} aria-label={t('savedFolders.options', { defaultValue: 'Folder options' })}><MoreHorizontal className="h-[18px] w-[18px]" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-glass-menu>{savedDropdownItems(folderActions(target))}</DropdownMenuContent>
    </DropdownMenu>
  );

  const rows = (group: SavedFolder[]) => group.map(f => (
    <FolderRow key={f.id} address={address} folder={f} count={counts[f.id] ?? 0} onOpen={() => { setFolderId(f.id); setNaming(null); }} actions={folderActions(f)} menu={folderMenu(f)} />
  ));

  const back = () => { if (folderId) { setFolderId(null); setNaming(null); } else onBack(); };
  const groupId = (item: SavedMessage) => item.self ? 'saved' : item.conversationId;
  const chatName = (id: string) => id === 'saved' ? title : chats.find(chat => chat.id === id)?.name || t('dm.conversation', { defaultValue: 'Conversation' });
  const chatIds = orderSavedChats(Array.from(new Set(items.map(groupId))), sort, chatName);
  const sortNames = {
    chat: t('savedFolders.byChat', { defaultValue: 'Group by chat' }),
    name: t('savedFolders.byName', { defaultValue: 'Chats A to Z' }),
    mine: t('savedFolders.myOrder', { defaultValue: 'My order' }),
    date: t('savedFolders.byDate', { defaultValue: 'Newest first' }),
  };
  /** The other person's photo in a 1:1 chat; group chats and your own notes keep an icon or letter. */
  const face = (id: string) => {
    const from = items.find(item => groupId(item) === id && item.peer && item.message?.sender?.address?.toLowerCase() === item.peer.toLowerCase())?.message?.sender;
    return from ? buildAvatarUrl(from.address, from.avatarImageUrl) : undefined;
  };
  /** Dragging the names into your own order: only the names show. */
  const [placing, setPlacing] = useState(false);
  const ordering = placing && sort.by === 'mine' && chatIds.length > 1;
  const place = (next: string[]) => saveSort({ by: 'mine', order: [...next, ...sort.order.filter(id => !next.includes(id))] });
  const { order: placed, draggingId, itemProps, handleProps, animateNextChange } = useDragReorder({ ids: chatIds, onCommit: place, handle: true, liftScale: 1.02 });
  const empty = !!list.data && !items.length && !pinned.length;

  return (
    <div data-page-bento data-bento-flat data-saved-messages className="relative flex h-full flex-col overflow-hidden">
      <div data-chat-header className="flex items-center gap-3 border-b border-white/[0.07] px-3 py-2.5">
        <button type="button" data-swipe-back className={ICON_BTN} aria-label={t('common.back', { defaultValue: 'Back' })} onClick={back}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-avatar bg-white/[0.08] text-white">
          {folder ? <Folder className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-white">{folder ? folder.name : title}</h2>
          {folder && <p className="truncate text-[12px] text-zinc-400">{title}</p>}
        </div>
        {folder && folderMenu(folder)}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 pt-2">
        <div className="mx-auto flex max-w-3xl flex-col gap-1">
          {!folderId && !naming && (
            <form className="mb-2 flex items-end gap-2 rounded-2xl border border-white/10 bg-white/5 p-2" onSubmit={event => { event.preventDefault(); void send(); }}>
              <GrowingTextarea rows={2} maxLength={4000} value={draft} readOnly={sending}
                aria-label={title} placeholder={t('messages.typeMessage', { defaultValue: 'Type a message...' })}
                className="max-h-32 min-h-11 min-w-0 flex-1 resize-none [field-sizing:content] bg-transparent px-2 py-1 text-base text-white placeholder:text-zinc-400"
                max={128}
                onValue={setDraft}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
                    event.preventDefault();
                    void send();
                  }
                }} />
              <button type="submit" disabled={!draft.trim() || sending} aria-label={t('common.send', { defaultValue: 'Send' })}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-black disabled:opacity-40">
                <ArrowUp className="h-5 w-5" />
              </button>
            </form>
          )}
          {naming && nameRow}
          {!folderId && (
            <section data-saved-folders className="flex flex-col gap-3 pb-1">
              {!!pinnedFolders.length && (
                <div>
                  <h3 className={SECTION}><Pin className="h-3.5 w-3.5" />{t('savedFolders.pinnedFolders', { defaultValue: 'Pinned folders' })}</h3>
                  {rows(pinnedFolders)}
                </div>
              )}
              <div>
                <h3 className={SECTION}><Folder className="h-3.5 w-3.5" />{t('savedFolders.folders', { defaultValue: 'Folders' })}</h3>
                <button type="button" data-saved-folder-new onClick={() => { setNaming('new'); setName(''); }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-lg px-1 text-start text-[14px] font-semibold text-white [@media(hover:hover)]:hover:bg-white/[0.06]">
                  <span className="flex w-12 shrink-0 justify-center"><FolderPlus className="h-5 w-5" /></span>{t('savedFolders.newFolder', { defaultValue: 'New folder' })}
                </button>
                {rows(otherFolders)}
              </div>
            </section>
          )}
          {list.isLoading && <PageRowsLoading rows={5} label={t('common.loading', { defaultValue: 'Loading…' })} className="px-3 py-2" />}
          {list.isLoadingError && <LoadFailed icon="messages" onRetry={list.refetch} busy={list.isFetching} size="drawer" />}
          {empty && (
            <AppState
              icon="messages"
              size="drawer"
              title={folderId ? t('savedFolders.emptyFolder', { defaultValue: 'This folder is empty' }) : t('dm.noSavedMessages', { defaultValue: 'No saved messages yet' })}
              description={folderId ? undefined : t('savedFolders.emptyHint', { defaultValue: 'To save a message, open its menu in any chat and pick Save message' })}
            />
          )}
          {!!pinned.length && (
            <section data-saved-pins className="mt-2">
              <GroupHead open={!closed.includes('pins')} onToggle={() => toggleClosed('pins')} count={pinned.length} icon={<Pin className="h-4 w-4" />}
                name={t('savedFolders.pinnedMessages', { defaultValue: 'Pinned messages' })} />
              {!closed.includes('pins') && pinned.map(line)}
            </section>
          )}
          {items.length > 1 && (
            <div className="flex items-center justify-between">
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button type="button" data-saved-sort className="my-1 flex min-h-10 items-center gap-2 self-start px-1 text-sm text-foreground">
                  <ArrowUpDown className="h-4 w-4" aria-hidden />{sortNames[sort.by]}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" data-glass-menu>
                {savedDropdownItems(SORTS.map(by => ({ key: by, icon: <Check className={cn('me-2 h-4 w-4', sort.by !== by && 'invisible')} />, label: sortNames[by], onSelect: () => { saveSort({ ...sort, by }); setPlacing(by === 'mine'); } })))}
              </DropdownMenuContent>
            </DropdownMenu>
            {sort.by === 'mine' && chatIds.length > 1 && (
              <button type="button" data-saved-reorder className="min-h-10 px-1 text-sm font-semibold text-foreground" onClick={() => setPlacing(!ordering)}>
                {ordering ? t('common.done', { defaultValue: 'Done' }) : t('comments.threadParts.reorder', { defaultValue: 'Reorder' })}
              </button>
            )}
            </div>
          )}
          {ordering ? placed.map(id => (
            <div key={id} {...itemProps(id)} data-saved-place className={cn('flex min-h-[52px] items-center gap-2.5 rounded-lg border-b border-white/[0.1] px-1', draggingId === id && 'relative z-10 bg-white/[0.12]')}>
              <GroupFace name={chatName(id)} photo={face(id)} icon={id === 'saved' ? <Bookmark className="h-4 w-4" /> : undefined} />
              <span className="min-w-0 flex-1 truncate text-[16px] font-bold text-white">{chatName(id)}</span>
              <span {...handleProps(id)} role="button" tabIndex={0} aria-label={`${t('profile.arrange.drag', 'Drag to move')}: ${chatName(id)}`}
                className="grid h-11 w-11 shrink-0 cursor-grab place-items-center text-zinc-300 active:cursor-grabbing"
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                  e.preventDefault();
                  animateNextChange();
                  saveSort({ ...sort, order: moveSavedChat(chatIds, id, e.key === 'ArrowUp' ? -1 : 1, sort.order) });
                }}>
                <Menu className="h-5 w-5" aria-hidden />
              </span>
            </div>
          )) : sort.by === 'date' ? [...items].sort((a, b) => sentTime(b) - sentTime(a)).map(line) : chatIds.map(id =>
            <section key={id} data-saved-chat className="mt-3">
              <GroupHead open={!closed.includes(id)} onToggle={() => toggleClosed(id)} count={items.filter(item => groupId(item) === id).length}
                name={chatName(id)} photo={face(id)} icon={id === 'saved' ? <Bookmark className="h-4 w-4" /> : undefined} />
              {!closed.includes(id) && items.filter(item => groupId(item) === id).map(line)}
            </section>)}
          {list.hasNextPage && <button type="button" className="px-3 py-2 text-left text-[14px] text-white" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('common.loadMore', { defaultValue: 'Load more' })}</button>}
        </div>
        <BackToTop box className="bottom-0" />
      </div>
      <Dialog open={!!moving} onOpenChange={(open) => { if (!open) setMoving(null); }}>
        <DialogContent data-saved-move className="sm:max-w-sm">
          <DialogTitle className="text-white">{t('savedFolders.moveTo', { defaultValue: 'Move to folder' })}</DialogTitle>
          <div className="-mx-1 max-h-[60vh] overflow-y-auto px-1">
            {moving && <SavedFolderPickList address={address} folders={folders} current={placements[moving] ?? null} busy={busy} onPick={(id) => void moveTo(id)} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Who a block of saved messages is from: photo, bold name, how many. Tap it to fold the block away. */
function GroupFace({ name, photo, icon }: { name: string; photo?: string; icon?: ReactNode }) {
  return (
    <Avatar className="h-7 w-7 shrink-0">
      {photo && <AvatarImage src={photo} alt="" />}
      <AvatarFallback className="bg-white/[0.1] text-[12px] font-semibold text-white">{icon ?? initialOf(name)}</AvatarFallback>
    </Avatar>
  );
}

function GroupHead({ name, count, open, onToggle, photo, icon }: {
  name: string; count: number; open: boolean; onToggle: () => void; photo?: string; icon?: ReactNode;
}) {
  return (
    <h3 className="flex items-center border-b border-white/[0.1]">
      <button type="button" data-saved-group aria-expanded={open} onClick={onToggle}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-1 py-1.5 text-start">
        <GroupFace name={name} photo={photo} icon={icon} />
        <span className="min-w-0 truncate text-[16px] font-bold text-white">{name}</span>
        <span className="text-[13px] text-zinc-400">{formatCount(count)}</span>
        <ChevronDown className={cn('ms-auto h-[18px] w-[18px] shrink-0 text-zinc-400 transition-transform duration-200', !open && '-rotate-90 rtl:rotate-90')} />
      </button>
    </h3>
  );
}

/** A folder on its own line: its newest picture (or a folder icon), name, the last thing saved and how many; ⋯ or right-click for its menu. */
function FolderRow({ address, folder, count, onOpen, actions, menu }: { address: string; folder: SavedFolder; count: number; onOpen: () => void; actions: SavedMenuAction[]; menu: ReactNode }) {
  // The same list the folder shows once opened, so opening it is instant.
  const page = useSavedMessages(address, count > 0, folder.id).data?.pages[0];
  const { image, text } = useSavedGist(page?.items[0] ?? page?.pinned?.[0]);
  const [broken, setBroken] = useState<string>();
  return (
    <SavedContextMenu actions={actions}>
      <div data-saved-folder className="flex items-center border-b border-white/[0.08]">
        <button type="button" onClick={onOpen} className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-start [@media(hover:hover)]:hover:bg-white/[0.06]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white/[0.08] text-zinc-300">
            {image && image !== broken ? <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setBroken(image)} /> : <Folder className="h-5 w-5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold text-white">{folder.name}</span>
            {!!text && <span dir="auto" className="mt-0.5 block truncate text-[13px] text-zinc-400">{text}</span>}
          </span>
          {count > 0 && <span className="shrink-0 text-[13px] text-zinc-400">{formatCount(count)}</span>}
        </button>
        {menu}
      </div>
    </SavedContextMenu>
  );
}
