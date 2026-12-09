import { useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, Folder, FolderPlus, MoreHorizontal, Pencil, Pin, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { SavedFolderPickList } from '@/components/app/chat/SavedFolderPicker';
import { SavedMessageLine } from '@/components/app/chat/SavedMessageLine';
import {
  MAX_SAVED_FOLDER_NAME, moveSavedMessages, newSavedFolderId, pinSavedMessage, putSavedFolders,
  savedFoldersKey, setSavedMessage, useSavedFolders, useSavedMessages,
  type SavedFolder, type SavedFolders, type SavedMessage,
} from '@/lib/api/dehub/saved-messages';

const ICON_BTN = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-300 [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white';
const ROW = 'flex min-h-11 items-center gap-3 rounded-xl px-3';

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
 * header with back, folders (one level) on the top level, pinned messages
 * first, then each saved line as the chat shows it.
 */
export function SavedMessagesView({ address, chats, onBack }: {
  address: string;
  chats: { id: string; name: string }[];
  onBack: () => void;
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
  const items = list.data?.pages.flatMap(page => page.items) ?? [];
  const here = folderId ? [] : [...folders].sort((a, b) => a.name.localeCompare(b.name));
  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const id of Object.values(foldersQuery.data?.placements ?? {})) out[id] = (out[id] ?? 0) + 1;
    return out;
  }, [foldersQuery.data]);

  const failed = () => toast.error(t('savedFolders.failed', { defaultValue: 'Could not update your folders' }));
  const store = (next: SavedFolders) => queryClient.setQueryData(savedFoldersKey(address), next);
  const refreshLists = () => queryClient.invalidateQueries({ queryKey: ['saved-dm-messages', address.toLowerCase()] });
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
      onOpen={() => { onBack(); navigate(`/app/messages?conversation=${item.conversationId}&msg=${item.messageId}`); }}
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
    <form data-saved-folder-name className="flex items-center gap-2 py-1" onSubmit={(e) => { e.preventDefault(); void submitName(); }}>
      <input
        autoFocus
        value={name}
        maxLength={MAX_SAVED_FOLDER_NAME}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setNaming(null); } }}
        placeholder={t('savedFolders.folderName', { defaultValue: 'Folder name' })}
        className="h-10 min-w-0 flex-1 rounded-[10px] border border-white/15 bg-white/[0.06] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none sm:text-sm"
      />
      {/* Same markup as the page kit's KitButton. */}
      <button type="button" data-kit-button="quiet" onClick={() => setNaming(null)}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
      <button type="submit" data-kit-button="primary" disabled={!name.trim() || busy}>
        {naming === 'new' ? t('savedFolders.create', { defaultValue: 'Create' }) : t('common.save', { defaultValue: 'Save' })}
      </button>
    </form>
  );

  const folderMenu = (target: SavedFolder) => (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className={ICON_BTN} aria-label={t('savedFolders.options', { defaultValue: 'Folder options' })}><MoreHorizontal className="h-[18px] w-[18px]" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-glass-menu>
        <DropdownMenuItem onSelect={() => { setNaming(target.id); setName(target.name); }}>
          <Pencil className="mr-2 h-4 w-4" />{t('savedFolders.rename', { defaultValue: 'Rename' })}
        </DropdownMenuItem>
        <DropdownMenuItem className="text-red-400" disabled={busy} onSelect={() => void deleteFolder(target)}>
          <Trash2 className="mr-2 h-4 w-4" />{t('savedFolders.delete', { defaultValue: 'Delete folder' })}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const back = () => { if (folderId) { setFolderId(null); setNaming(null); } else onBack(); };
  const chatName = (id: string) => chats.find(chat => chat.id === id)?.name || t('dm.conversation', { defaultValue: 'Conversation' });
  const empty = list.isSuccess && !items.length && !pinned.length && !here.length;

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
          {naming === folder?.id && folder ? nameRow : <>
            <h2 className="truncate text-[15px] font-semibold text-white">{folder ? folder.name : title}</h2>
            {folder && <p className="truncate text-[12px] text-zinc-400">{title}</p>}
          </>}
        </div>
        {folder ? folderMenu(folder) : (
          <button type="button" data-saved-folder-new className={ICON_BTN} aria-label={t('savedFolders.newFolder', { defaultValue: 'New folder' })}
            title={t('savedFolders.newFolder', { defaultValue: 'New folder' })} onClick={() => { setNaming('new'); setName(''); }}>
            <FolderPlus className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 pt-2">
        <div className="mx-auto flex max-w-3xl flex-col gap-1">
          {naming === 'new' && nameRow}
          {here.map(f => naming === f.id ? <div key={f.id}>{nameRow}</div> : (
            <div key={f.id} data-saved-folder className={cn(ROW, 'pr-1 [@media(hover:hover)]:hover:bg-white/[0.06]')}>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left" onClick={() => { setFolderId(f.id); setNaming(null); }}>
                <Folder className="h-5 w-5 shrink-0 text-zinc-300" />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-white">{f.name}</span>
                <span className="flex shrink-0 items-center gap-1 text-[12px] text-zinc-400"><Bookmark className="h-3 w-3" />{formatCount(counts[f.id] ?? 0)}</span>
              </button>
              {folderMenu(f)}
            </div>
          ))}
          {list.isLoading && <p className="px-3 py-2 text-[13px] text-zinc-400">{t('common.loading', { defaultValue: 'Loading…' })}</p>}
          {list.isError && <button type="button" className="px-3 py-2 text-left text-[14px] text-white" onClick={() => void list.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</button>}
          {empty && (
            <p className="px-3 py-6 text-center text-[13px] text-zinc-400">
              {folderId ? t('savedFolders.emptyFolder', { defaultValue: 'This folder is empty. Use the message menu on a saved message to move it here' })
                : t('dm.noSavedMessages', { defaultValue: 'No saved messages yet' })}
            </p>
          )}
          {!!pinned.length && (
            <section data-saved-pins className="mt-2">
              <h3 className="flex items-center gap-1.5 px-1 pb-1 text-[12px] font-semibold text-zinc-300"><Pin className="h-3.5 w-3.5" />{t('savedFolders.pinned', { defaultValue: 'Pinned' })}</h3>
              {pinned.map(line)}
            </section>
          )}
          {Array.from(new Set(items.map(item => item.conversationId))).map(id =>
            <section key={id} data-saved-chat className="mt-3">
              <h3 className="px-1 pb-1 text-[12px] font-semibold text-zinc-300">{chatName(id)}</h3>
              {items.filter(item => item.conversationId === id).map(line)}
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
