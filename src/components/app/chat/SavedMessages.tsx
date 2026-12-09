import { useMemo, useState } from 'react';
import { Bookmark, ChevronLeft, ChevronRight, Folder, FolderInput, FolderPlus, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import {
  MAX_SAVED_FOLDER_DEPTH, MAX_SAVED_FOLDER_NAME, moveSavedMessages, newSavedFolderId, putSavedFolders,
  savedFolderDepth, savedFolderPath, savedFolderTree, savedFoldersKey, setSavedMessage, useSavedFolders, useSavedMessages,
  type SavedFolder, type SavedFolders,
} from '@/lib/api/dehub/saved-messages';

const ICON_BTN = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white';
const ROW = 'flex min-h-11 items-center gap-3 rounded-xl px-3';

export function SavedMessages({ address, chats }: { address: string; chats: { id: string; name: string }[] }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  /** The folder being looked at; null = the top level. */
  const [folderId, setFolderId] = useState<string | null>(null);
  /** Naming a new folder (`new`) or renaming one (its id). */
  const [naming, setNaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  /** The saved message being moved: shows the folder picker. */
  const [moving, setMoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const foldersQuery = useSavedFolders(address, open);
  const list = useSavedMessages(address, open, folderId);
  const folders = foldersQuery.data?.folders ?? [];
  const placements = foldersQuery.data?.placements ?? {};
  const title = t('dm.savedMessages', { defaultValue: 'Saved messages' });
  const items = list.data?.pages.flatMap(page => page.items) ?? [];
  const path = savedFolderPath(folders, folderId);
  const here = folders.filter(f => f.parent === folderId).sort((a, b) => a.name.localeCompare(b.name));
  const counts = useMemo(() => {
    const folders = foldersQuery.data?.folders ?? [];
    const placements = foldersQuery.data?.placements ?? {};
    const out: Record<string, { messages: number; folders: number }> = {};
    for (const f of folders) out[f.id] = { messages: 0, folders: 0 };
    for (const f of folders) if (f.parent && out[f.parent]) out[f.parent].folders += 1;
    for (const id of Object.values(placements)) if (out[id]) out[id].messages += 1;
    return out;
  }, [foldersQuery.data]);
  const canNest = savedFolderDepth(folders, folderId) < MAX_SAVED_FOLDER_DEPTH;

  const failed = () => toast.error(t('savedFolders.failed', { defaultValue: 'Could not update your folders' }));
  const store = (next: SavedFolders) => queryClient.setQueryData(savedFoldersKey(address), next);
  const refreshLists = () => queryClient.invalidateQueries({ queryKey: ['saved-dm-messages', address.toLowerCase()] });

  const saveFolders = async (next: SavedFolder[]) => {
    setBusy(true);
    try { store(await putSavedFolders(next)); return true; }
    catch { failed(); return false; }
    finally { setBusy(false); }
  };

  const submitName = async () => {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean || busy) return;
    const next = naming === 'new'
      ? [...folders, { id: newSavedFolderId(), name: clean, parent: folderId }]
      : folders.map(f => (f.id === naming ? { ...f, name: clean } : f));
    if (await saveFolders(next)) { setNaming(null); setName(''); }
  };

  /** Everything inside moves up one level; nothing gets unsaved. */
  const deleteFolder = async (folder: SavedFolder) => {
    setBusy(true);
    try {
      const inside = Object.entries(placements).filter(([, f]) => f === folder.id).map(([m]) => m);
      if (inside.length && folder.parent) await moveSavedMessages(inside, folder.parent);
      const next = folders.filter(f => f.id !== folder.id).map(f => (f.parent === folder.id ? { ...f, parent: folder.parent } : f));
      store(await putSavedFolders(next));
      await refreshLists();
      toast.success(t('savedFolders.deleted', { defaultValue: 'Folder deleted. What was inside moved up a level' }));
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
      toast.success(t('savedFolders.moved', { defaultValue: 'Moved to {{name}}', name: target ? folders.find(f => f.id === target)?.name : title }));
    } catch { failed(); }
    finally { setBusy(false); }
  };

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) { setFolderId(null); setNaming(null); setMoving(null); }
  };

  const nameRow = (
    <form data-saved-folder-name className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void submitName(); }}>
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

  const picker = moving && (
    <div data-saved-folder-picker className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <button type="button" className={ICON_BTN} aria-label={t('common.back', { defaultValue: 'Back' })} onClick={() => setMoving(null)}><ChevronLeft className="h-[18px] w-[18px]" /></button>
        <p className="text-[14px] font-semibold text-white">{t('savedFolders.moveTo', { defaultValue: 'Move to folder' })}</p>
      </div>
      <button type="button" disabled={busy || !placements[moving]} onClick={() => void moveTo(null)} className={cn(ROW, 'text-left text-white disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/[0.06]')}>
        <Bookmark className="h-[18px] w-[18px] shrink-0 text-zinc-400" />
        <span className="truncate text-[14px]">{title}</span>
      </button>
      {savedFolderTree(folders).map(({ folder, depth }) => (
        <button
          key={folder.id}
          type="button"
          disabled={busy || placements[moving] === folder.id}
          onClick={() => void moveTo(folder.id)}
          style={{ paddingLeft: 12 + depth * 20 }}
          className={cn(ROW, 'text-left text-white disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/[0.06]')}
        >
          <Folder className="h-[18px] w-[18px] shrink-0 text-zinc-400" />
          <span className="truncate text-[14px]">{folder.name}</span>
        </button>
      ))}
      {!folders.length && <p className="px-3 py-2 text-[13px] text-zinc-400">{t('savedFolders.noFolders', { defaultValue: 'No folders yet. Make one with New folder' })}</p>}
    </div>
  );

  return <>
    {/* A chip in the chat tabs row; it opens a sheet, it never filters the list. */}
    <button type="button" role="tab" aria-selected={false} data-chat-tab="saved" onClick={() => setOpen(true)}>
      <Bookmark className="h-3.5 w-3.5" />
      <span className="whitespace-nowrap">{title}</span>
    </button>
    <Dialog open={open} onOpenChange={close}><DialogContent data-saved-messages>
      <DialogTitle className="sr-only">{title}</DialogTitle>
      <div className="flex min-w-0 items-center gap-1 pr-8">
        {folderId && (
          <button type="button" className={cn(ICON_BTN, '-ml-2')} aria-label={t('common.back', { defaultValue: 'Back' })}
            onClick={() => { setFolderId(path.length > 1 ? path[path.length - 2].id : null); setNaming(null); }}>
            <ChevronLeft className="h-[18px] w-[18px]" />
          </button>
        )}
        <nav data-saved-breadcrumb className="flex min-w-0 flex-1 items-center gap-1 text-[16px] font-semibold text-white">
          <button type="button" className={cn('shrink-0 truncate', path.length && 'text-zinc-400')} onClick={() => setFolderId(null)}>{title}</button>
          {path.map((folder, i) => <span key={folder.id} className="flex min-w-0 items-center gap-1">
            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
            <button type="button" className={cn('truncate', i < path.length - 1 && 'text-zinc-400')} onClick={() => setFolderId(folder.id)}>{folder.name}</button>
          </span>)}
        </nav>
      </div>
      <div className="-mx-1 max-h-[65vh] overflow-y-auto px-1">
        {picker || <div className="flex flex-col gap-1">
          {naming === 'new' ? nameRow : canNest && (
            <button type="button" data-saved-folder-new onClick={() => { setNaming('new'); setName(''); }}
              className={cn(ROW, 'text-left text-white [@media(hover:hover)]:hover:bg-white/[0.06]')}>
              <FolderPlus className="h-[18px] w-[18px] shrink-0 text-zinc-400" />
              <span className="text-[14px] font-medium">{t('savedFolders.newFolder', { defaultValue: 'New folder' })}</span>
            </button>
          )}
          {here.map(folder => naming === folder.id ? <div key={folder.id}>{nameRow}</div> : (
            <div key={folder.id} data-saved-folder className={cn(ROW, 'pr-1 [@media(hover:hover)]:hover:bg-white/[0.06]')}>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left" onClick={() => { setFolderId(folder.id); setNaming(null); }}>
                <Folder className="h-5 w-5 shrink-0 text-zinc-300" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-white">{folder.name}</span>
                  <span className="flex items-center gap-2.5 text-[12px] text-zinc-400">
                    <span className="flex items-center gap-1"><Bookmark className="h-3 w-3" />{formatCount(counts[folder.id]?.messages ?? 0)}</span>
                    {!!counts[folder.id]?.folders && <span className="flex items-center gap-1"><Folder className="h-3 w-3" />{formatCount(counts[folder.id].folders)}</span>}
                  </span>
                </span>
              </button>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button type="button" className={ICON_BTN} aria-label={t('savedFolders.options', { defaultValue: 'Folder options' })}><MoreHorizontal className="h-[18px] w-[18px]" /></button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" data-glass-menu>
                  <DropdownMenuItem onSelect={() => { setNaming(folder.id); setName(folder.name); }}>
                    <Pencil className="mr-2 h-4 w-4" />{t('savedFolders.rename', { defaultValue: 'Rename' })}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-red-400" disabled={busy} onSelect={() => void deleteFolder(folder)}>
                    <Trash2 className="mr-2 h-4 w-4" />{t('savedFolders.delete', { defaultValue: 'Delete folder' })}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
          {list.isLoading && <p className="px-3 py-2 text-[13px] text-zinc-400">{t('common.loading', { defaultValue: 'Loading…' })}</p>}
          {list.isError && <button type="button" className="px-3 py-2 text-left text-[14px] text-white" onClick={() => void list.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</button>}
          {list.isSuccess && !items.length && !here.length && (
            <p className="px-3 py-4 text-[13px] text-zinc-400">
              {folderId ? t('savedFolders.empty', { defaultValue: 'This folder is empty. Use the folder button on a saved message to move it here' })
                : t('dm.noSavedMessages', { defaultValue: 'No saved messages yet' })}
            </p>
          )}
          {Array.from(new Set(items.map(item => item.conversationId))).map(id =>
            <section key={id} className="mt-2">
              <h3 className="px-3 pb-1 text-[12px] font-semibold text-zinc-400">{chats.find(chat => chat.id === id)?.name || t('dm.conversation', { defaultValue: 'Conversation' })}</h3>
              {items.filter(item => item.conversationId === id).map(({ messageId }) =>
                <div key={messageId} data-saved-message className={cn(ROW, 'pr-1 [@media(hover:hover)]:hover:bg-white/[0.06]')}>
                  <Link className="min-w-0 flex-1 truncate py-2 text-[14px] text-white" onClick={() => close(false)} to={`/app/messages?conversation=${id}&msg=${messageId}`}>
                    {new Date(parseInt(messageId.slice(0, 8), 16) * 1000).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })}
                  </Link>
                  <button type="button" className={ICON_BTN} aria-label={t('savedFolders.moveTo', { defaultValue: 'Move to folder' })} title={t('savedFolders.moveTo', { defaultValue: 'Move to folder' })} onClick={() => setMoving(messageId)}>
                    <FolderInput className="h-4 w-4" />
                  </button>
                  <button type="button" className={ICON_BTN} aria-label={t('common.remove', { defaultValue: 'Remove' })} onClick={async () => {
                    try {
                      await setSavedMessage(id, messageId, false);
                      await Promise.all([list.refetch(), foldersQuery.refetch()]);
                    } catch { toast.error(t('dm.removeSaveFailed', { defaultValue: 'Could not remove saved message' })); }
                  }}><Trash2 className="h-4 w-4" /></button>
                </div>)}
            </section>)}
          {list.hasNextPage && <button type="button" className="px-3 py-2 text-left text-[14px] text-white" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('common.loadMore', { defaultValue: 'Load more' })}</button>}
        </div>}
      </div>
    </DialogContent></Dialog>
  </>;
}
