import { useMemo, useState, type ReactNode } from 'react';
import { initialOf } from '@/lib/person-name';
import { ArrowLeft, ArrowUp, Bookmark, ChevronDown, Folder, FolderPlus, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SavedContextMenu, savedDropdownItems, type SavedMenuAction } from '@/components/app/chat/SavedMenu';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { SavedFolderPickList } from '@/components/app/chat/SavedFolderPicker';
import { SavedMessageLine } from '@/components/app/chat/SavedMessageLine';
import {
  MAX_SAVED_FOLDER_NAME, moveSavedMessages, newSavedFolderId, pinSavedMessage, putSavedFolders,
  savedFoldersKey, sendToSaved, setSavedMessage, useSavedFolders, useSavedMessages,
  type SavedFolder, type SavedFolders, type SavedMessage,
} from '@/lib/api/dehub/saved-messages';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';

const ICON_BTN = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-300 [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white';
const SECTION = 'flex items-center gap-1.5 px-1 pb-1.5 text-[12px] font-semibold text-zinc-300';
/** The names (and the pinned block) this person folded away, kept on this device. */
const CLOSED_KEY = 'riftn.savedClosed';
const readClosed = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; }
  catch { return []; }
};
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
 * header with back, folder tiles (A to Z, pinned folders first) on the top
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
  const [sortByDate, setSortByDate] = useState(false);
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
        className="h-11 w-full min-w-0 rounded-[10px] border border-white/15 bg-white/[0.06] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none sm:text-sm"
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

  const tiles = (group: SavedFolder[]) => (
    <div data-saved-folder-grid className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
      {group.map(f => (
        <FolderTile key={f.id} folder={f} count={counts[f.id] ?? 0} onOpen={() => { setFolderId(f.id); setNaming(null); }} actions={folderActions(f)} />
      ))}
    </div>
  );

  const back = () => { if (folderId) { setFolderId(null); setNaming(null); } else onBack(); };
  const groupId = (item: SavedMessage) => item.self ? 'saved' : item.conversationId;
  const chatName = (id: string) => id === 'saved' ? title : chats.find(chat => chat.id === id)?.name || t('dm.conversation', { defaultValue: 'Conversation' });
  /** The other person's photo in a 1:1 chat; group chats and your own notes keep an icon or letter. */
  const face = (id: string) => {
    const from = items.find(item => groupId(item) === id && item.peer && item.message?.sender?.address?.toLowerCase() === item.peer.toLowerCase())?.message?.sender;
    return from ? buildAvatarUrl(from.address, from.avatarImageUrl) : undefined;
  };
  const empty = list.isSuccess && !items.length && !pinned.length;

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
              <textarea rows={2} maxLength={4000} value={draft} readOnly={sending}
                aria-label={title} placeholder={t('messages.typeMessage', { defaultValue: 'Type a message...' })}
                className="max-h-32 min-h-11 min-w-0 flex-1 resize-none [field-sizing:content] bg-transparent px-2 py-1 text-base text-white placeholder:text-zinc-400"
                onChange={event => setDraft(event.target.value)}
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
                  {tiles(pinnedFolders)}
                </div>
              )}
              <div>
                <h3 className={SECTION}><Folder className="h-3.5 w-3.5" />{t('savedFolders.folders', { defaultValue: 'Folders' })}</h3>
                <div data-saved-folder-grid className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                  {otherFolders.map(f => (
                    <FolderTile key={f.id} folder={f} count={counts[f.id] ?? 0} onOpen={() => { setFolderId(f.id); setNaming(null); }} actions={folderActions(f)} />
                  ))}
                  <button type="button" data-saved-folder-new onClick={() => { setNaming('new'); setName(''); }}
                    className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 p-2 text-[12px] font-medium text-zinc-300 [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white">
                    <FolderPlus className="h-5 w-5" />{t('savedFolders.newFolder', { defaultValue: 'New folder' })}
                  </button>
                </div>
              </div>
            </section>
          )}
          {list.isLoading && <PageRowsLoading rows={5} label={t('common.loading', { defaultValue: 'Loading…' })} className="px-3 py-2" />}
          {list.isError && <button type="button" className="px-3 py-2 text-left text-[14px] text-white" onClick={() => void list.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</button>}
          {empty && (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <ThemedIcon icon="messages" alt="" className="h-14 w-14 object-contain" />
              <p className="mt-4 text-[15px] font-semibold text-white">{folderId ? t('savedFolders.emptyFolder', { defaultValue: 'This folder is empty' }) : t('dm.noSavedMessages', { defaultValue: 'No saved messages yet' })}</p>
              {!folderId && <p className="mt-1 text-[13px] text-zinc-400">{t('savedFolders.emptyHint', { defaultValue: 'To save a message, open its menu in any chat and pick Save message' })}</p>}
            </div>
          )}
          {!!pinned.length && (
            <section data-saved-pins className="mt-2">
              <GroupHead open={!closed.includes('pins')} onToggle={() => toggleClosed('pins')} count={pinned.length} icon={<Pin className="h-4 w-4" />}
                name={t('savedFolders.pinnedMessages', { defaultValue: 'Pinned messages' })} />
              {!closed.includes('pins') && pinned.map(line)}
            </section>
          )}
          {items.length > 0 && <button type="button" aria-pressed={sortByDate} className="my-1 min-h-10 text-sm text-foreground" onClick={() => setSortByDate(v => !v)}>
            {sortByDate ? t('savedFolders.byChat', { defaultValue: 'Group by chat' }) : t('savedFolders.byDate', { defaultValue: 'Newest first' })}
          </button>}
          {sortByDate ? [...items].sort((a, b) => sentTime(b) - sentTime(a)).map(line) : Array.from(new Set(items.map(groupId))).map(id =>
            <section key={id} data-saved-chat className="mt-3">
              <GroupHead open={!closed.includes(id)} onToggle={() => toggleClosed(id)} count={items.filter(item => groupId(item) === id).length}
                name={chatName(id)} photo={face(id)} icon={id === 'saved' ? <Bookmark className="h-4 w-4" /> : undefined} />
              {!closed.includes(id) && items.filter(item => groupId(item) === id).map(line)}
            </section>)}
          {list.hasNextPage && <button type="button" className="px-3 py-2 text-left text-[14px] text-white" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('common.loadMore', { defaultValue: 'Load more' })}</button>}
        </div>
      </div>
      <Dialog open={!!moving} onOpenChange={(open) => { if (!open) setMoving(null); }}>
        <DialogContent data-saved-move className="sm:max-w-sm">
          <DialogTitle className="text-[16px] font-semibold text-white">{t('savedFolders.moveTo', { defaultValue: 'Move to folder' })}</DialogTitle>
          <div className="-mx-1 max-h-[60vh] overflow-y-auto px-1">
            {moving && <SavedFolderPickList address={address} folders={folders} current={placements[moving] ?? null} busy={busy} onPick={(id) => void moveTo(id)} />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Who a block of saved messages is from: photo, bold name, how many. Tap it to fold the block away. */
function GroupHead({ name, count, open, onToggle, photo, icon }: { name: string; count: number; open: boolean; onToggle: () => void; photo?: string; icon?: ReactNode }) {
  return (
    <h3>
      <button type="button" data-saved-group aria-expanded={open} onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-2.5 border-b border-white/[0.1] px-1 py-1.5 text-start">
        <Avatar className="h-7 w-7 shrink-0">
          {photo && <AvatarImage src={photo} alt="" />}
          <AvatarFallback className="bg-white/[0.1] text-[12px] font-semibold text-white">{icon ?? initialOf(name)}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 truncate text-[16px] font-bold text-white">{name}</span>
        <span className="text-[13px] text-zinc-400">{formatCount(count)}</span>
        <ChevronDown className={cn('ms-auto h-[18px] w-[18px] shrink-0 text-zinc-400 transition-transform duration-200', !open && '-rotate-90 rtl:rotate-90')} />
      </button>
    </h3>
  );
}

/** A folder as a small rounded tile: icon, name, how many messages; ⋯ or right-click for its menu. */
function FolderTile({ folder, count, onOpen, actions }: { folder: SavedFolder; count: number; onOpen: () => void; actions: SavedMenuAction[] }) {
  const { t } = useTranslation();
  return (
    <SavedContextMenu actions={actions}>
      <div data-saved-folder className="relative">
        <button type="button" onClick={onOpen}
          className="flex aspect-square w-full flex-col justify-between rounded-xl border border-white/[0.12] bg-white/[0.04] p-2.5 text-left [@media(hover:hover)]:hover:bg-white/[0.08]">
          <Folder className="h-5 w-5 text-zinc-300" />
          <span className="min-w-0">
            <span className="line-clamp-2 break-words text-[13px] font-semibold leading-tight text-white">{folder.name}</span>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-400"><Bookmark className="h-3 w-3" />{formatCount(count)}</span>
          </span>
        </button>
        {folder.pinned && <Pin data-saved-folder-pinned className="pointer-events-none absolute left-9 top-3 h-3 w-3 text-zinc-400" aria-label={t('savedFolders.pinned', { defaultValue: 'Pinned' })} />}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button type="button" className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white"
              aria-label={t('savedFolders.options', { defaultValue: 'Folder options' })}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" data-glass-menu>{savedDropdownItems(actions)}</DropdownMenuContent>
        </DropdownMenu>
      </div>
    </SavedContextMenu>
  );
}
