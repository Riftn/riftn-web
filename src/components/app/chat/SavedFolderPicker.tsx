import { useState } from 'react';
import { Bookmark, Folder, FolderPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  MAX_SAVED_FOLDER_NAME, newSavedFolderId, putSavedFolders, savedFolderTree, savedFoldersKey, setSavedMessage, useSavedFolders,
  type SavedFolder,
} from '@/lib/api/dehub/saved-messages';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-white disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/[0.06]';

/**
 * Where a saved message goes: the top of Saved messages, any folder (shown as
 * a tree), or a new top-level folder made right here.
 */
export function SavedFolderPickList({ address, folders, current, busy, onPick }: {
  address: string;
  folders: SavedFolder[];
  /** Where the message is now (undefined = not saved yet, null = top level). */
  current?: string | null;
  busy?: boolean;
  onPick: (folderId: string | null) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const title = t('dm.savedMessages', { defaultValue: 'Saved messages' });

  const create = async () => {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean || creating) return;
    setCreating(true);
    const id = newSavedFolderId();
    try {
      queryClient.setQueryData(savedFoldersKey(address), await putSavedFolders([...folders, { id, name: clean, parent: null }]));
      setNaming(false);
      setName('');
      onPick(id);
    } catch { toast.error(t('savedFolders.failed', { defaultValue: 'Could not update your folders' })); }
    finally { setCreating(false); }
  };

  return (
    <div data-saved-folder-picker className="flex flex-col gap-0.5">
      <button type="button" className={ROW} disabled={busy || current === null} onClick={() => onPick(null)}>
        <Bookmark className="h-[18px] w-[18px] shrink-0 text-zinc-400" />
        <span className="truncate text-[14px]">{title}</span>
      </button>
      {savedFolderTree(folders).map(({ folder, depth }) => (
        <button key={folder.id} type="button" className={ROW} style={{ paddingLeft: 12 + depth * 20 }}
          disabled={busy || current === folder.id} onClick={() => onPick(folder.id)}>
          <Folder className="h-[18px] w-[18px] shrink-0 text-zinc-400" />
          <span className="truncate text-[14px]">{folder.name}</span>
        </button>
      ))}
      {naming ? (
        <form data-saved-folder-name className="flex items-center gap-2 pt-1" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <input
            autoFocus
            value={name}
            maxLength={MAX_SAVED_FOLDER_NAME}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setNaming(false); } }}
            placeholder={t('savedFolders.folderName', { defaultValue: 'Folder name' })}
            className="h-10 min-w-0 flex-1 rounded-[10px] border border-white/15 bg-white/[0.06] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none sm:text-sm"
          />
          {/* Same markup as the page kit's KitButton. */}
          <button type="button" data-kit-button="quiet" onClick={() => setNaming(false)}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
          <button type="submit" data-kit-button="primary" disabled={!name.trim() || creating}>{t('savedFolders.create', { defaultValue: 'Create' })}</button>
        </form>
      ) : (
        <button type="button" data-saved-folder-new className={cn(ROW, 'text-white')} disabled={busy} onClick={() => setNaming(true)}>
          <FolderPlus className="h-[18px] w-[18px] shrink-0 text-zinc-400" />
          <span className="text-[14px] font-medium">{t('savedFolders.newFolder', { defaultValue: 'New folder' })}</span>
        </button>
      )}
    </div>
  );
}

/** "Save message" from a chat's message menu: pick where it goes, saved and filed in one step. */
export function SaveToFolderSheet({ address, target, onClose }: {
  address: string;
  /** The message to save; null keeps the sheet closed. */
  target: { conversationId: string; messageId: string } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const folders = useSavedFolders(address, !!target);
  const [busy, setBusy] = useState(false);
  const save = async (folderId: string | null) => {
    if (!target || busy) return;
    setBusy(true);
    try {
      await setSavedMessage(target.conversationId, target.messageId, true, folderId);
      void queryClient.invalidateQueries({ queryKey: savedFoldersKey(address) });
      void queryClient.invalidateQueries({ queryKey: ['saved-dm-messages', address.toLowerCase()] });
      const name = folderId ? queryClient.getQueryData<{ folders: SavedFolder[] }>(savedFoldersKey(address))?.folders.find(f => f.id === folderId)?.name : null;
      toast.success(name
        ? t('savedFolders.savedTo', { defaultValue: 'Saved to {{name}}', name })
        : t('dm.messageSaved', { defaultValue: 'Message saved' }));
      onClose();
    } catch { toast.error(t('dm.saveFailed', { defaultValue: 'Could not save this message' })); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent data-save-to-folder className="sm:max-w-sm">
        <DialogTitle className="text-[16px] font-semibold text-white">{t('savedFolders.saveTo', { defaultValue: 'Save to' })}</DialogTitle>
        <div className="-mx-1 max-h-[60vh] overflow-y-auto px-1">
          {folders.isLoading
            ? <PageRowsLoading rows={3} label={t('common.loading', { defaultValue: 'Loading…' })} className="px-3 py-2" />
            : <SavedFolderPickList address={address} folders={folders.data?.folders ?? []} busy={busy} onPick={(id) => void save(id)} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
