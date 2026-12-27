import { useTranslation as _useCopy } from 'react-i18next';
import { askConfirm, askText } from '@/lib/ask';
import { translateCopy as _translateCopy } from '@/i18n/copy';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Bookmark Folders Panel
 * ======================
 * The other half of a feature that was only ever half-visible: posts could be
 * filed into folders from the save button, and there was nowhere to open one.
 *
 * Two views in one panel — the folder list, and one folder's contents. Items
 * render as compact rows rather than full feed cards on purpose: this is the
 * screen for tidying a hundred saved posts, and a hundred autoplaying video
 * cards is the wrong tool for that.
 *
 * Sorting and moving happen here because the API has no ordering of its own —
 * folder items come back newest-first and that is all it offers, so "oldest
 * first" and "group by channel" are done on the page over the loaded list.
 *
 * A folder can be flipped public from here: that makes it a playlist on the
 * owner's profile (Playlists tab), and the copy-link action hands out the
 * URL that lands a visitor on it.
 *
 * @module components/app/bookmarks/BookmarkFoldersPanel
 */

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, FolderOpen, Globe, Loader2, ArrowUpDown, FileText, FolderInput } from "lucide-react";
import Link2 from "@/components/ui/cut-icons/link";
import Pencil from "@/components/ui/cut-icons/edit";
import Trash2 from "@/components/ui/cut-icons/delete";
import Check from "@/components/ui/cut-icons/check";

import MoreHorizontal from "@/components/ui/cut-icons/more";
import X from "@/components/ui/cut-icons/close";
import ImageIcon from "@/components/ui/cut-icons/images";
import Music from "@/components/ui/cut-icons/music";
import Video from "@/components/ui/cut-icons/video";

import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useBookmarkFolders } from '@/hooks/use-bookmark-folders';
import { getFolderItems, addItemsToFolderBulk, removeItemFromFolder, publicPlaylistPath, type BookmarkFolder, type BookmarkFolderItem } from '@/lib/api/dehub';
import { buildImageUrl, buildFeedImageUrls } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { formatTimeAgo } from '@/lib/feed-utils';
import { AppState } from '@/components/app/AppState';
import { PlaylistPlayButtons } from '@/components/app/bookmarks/PlaylistPlayButtons';

import { formatCount } from '@/lib/format-count';
import { LoadFailed } from '@/components/app/LoadFailed';
type FolderSort = 'newest' | 'oldest' | 'channel';

const SORT_LABELS: Record<FolderSort, string> = {
  get newest() { return _translateCopy("copy.562b7ab54780", { defaultValue: "Newest saved" }); },
  get oldest() { return _translateCopy("copy.0d840153ae44", { defaultValue: "Oldest saved" }); },
  get channel() { return _translateCopy("copy.51708f08f32f", { defaultValue: "By channel" }); },
};

/** One page of 100 covers any folder a person actually curates by hand. */
const ITEMS_LIMIT = 100;

const BAR_BUTTON = 'flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-50';

/** The longest a folder's name can be. */
const NAME_LIMIT = 40;

function itemChannel(item: BookmarkFolderItem): string {
  const post = item.post as (BookmarkFolderItem['post'] & { minterDisplayName?: string; minterUsername?: string }) | undefined;
  return personName({ displayName: post?.minterDisplayName, username: post?.minterUsername });
}

function itemThumbnail(item: BookmarkFolderItem): string | undefined {
  const post = item.post;
  if (!post) return undefined;
  const fromImages = buildFeedImageUrls(post.imageUrls, undefined, (post as { imageSizes?: unknown }).imageSizes)?.[0];
  return fromImages || buildImageUrl(post.tokenId, post.imageUrl);
}

/** What a post without a picture shows in the thumbnail's place. */
function ItemGlyph({ postType }: { postType?: string }) {
  const Icon = /audio/.test(postType ?? '') ? Music : /video|live/.test(postType ?? '') ? Video : /image/.test(postType ?? '') ? ImageIcon : FileText;
  return (
    <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-400" aria-hidden>
      <Icon className="h-4 w-4" />
    </span>
  );
}

/**
 * What can be done with a folder. The same menu on its row and at the top of
 * the open folder.
 */
function FolderMenu({ folder, onRename, onToggle, onCopyLink, onDelete }: {
  folder: BookmarkFolder;
  onRename: (folder: BookmarkFolder) => void;
  onToggle: (folder: BookmarkFolder) => void;
  onCopyLink: (folder: BookmarkFolder) => void;
  onDelete: (folder: BookmarkFolder) => void;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${folder.name}, ${t('feedView.more', { defaultValue: 'More options' })}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[200px]">
        <DropdownMenuItem className="gap-2" onSelect={() => onRename(folder)}>
          <Pencil className="h-4 w-4" />
          {t('savedFolders.rename', { defaultValue: 'Rename' })}
        </DropdownMenuItem>
        <DropdownMenuItem
          role="menuitemcheckbox"
          aria-checked={!!folder.isPublic}
          className="gap-2"
          onSelect={() => onToggle(folder)}
        >
          <Globe className="h-4 w-4" />
          {t('bookmarks.playlist.makePublic')}
          {folder.isPublic && <Check className="ml-auto h-4 w-4" />}
        </DropdownMenuItem>
        {folder.isPublic && (
          <DropdownMenuItem className="gap-2" onSelect={() => onCopyLink(folder)}>
            <Link2 className="h-4 w-4" />
            {t('bookmarks.playlist.copyLink')}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="gap-2 text-red-400 focus:text-red-300" onSelect={() => onDelete(folder)}>
          <Trash2 className="h-4 w-4" />
          {t('common.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function BookmarkFoldersPanel() {
  const { t: _copy } = _useCopy();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isAuthenticated, user, walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const {
    folders,
    isLoading,
    isError,
    refetch,
    createFolder,
    isCreating,
    updateFolder,
    deleteFolder,
  } = useBookmarkFolders();

  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useSurfaceDraft("components/app/bookmarks/BookmarkFoldersPanel.tsx:newFolderName", '');
  const [sort, setSort] = useState<FolderSort>('newest');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [isMoving, setIsMoving] = useState(false);

  const openFolder = folders.find(f => f._id === openFolderId) ?? null;

  const { data: items = [], isLoading: isLoadingItems, isError: itemsFailed, refetch: refetchItems } = useQuery({
    // Distinct from useFolderItems' key: same folder, different page size, and
    // one cache entry cannot hold both. Still under the ['folder-items'] prefix
    // so the existing invalidations reach it.
    queryKey: ['folder-items', openFolderId, 'panel'],
    queryFn: async () => {
      const res = await getFolderItems(openFolderId!, 1, ITEMS_LIMIT);
      return res.result || [];
    },
    enabled: isAuthenticated && !!openFolderId,
    staleTime: 60 * 1000,
  });

  const sortedItems = useMemo(() => {
    const copy = [...items];
    if (sort === 'oldest') {
      return copy.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }
    if (sort === 'channel') {
      return copy.sort((a, b) => {
        const byChannel = itemChannel(a).localeCompare(itemChannel(b));
        return byChannel !== 0 ? byChannel : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return copy.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [items, sort]);

  const closeFolder = () => {
    setOpenFolderId(null);
    setSelected(new Set());
  };

  const toggleSelected = (tokenId: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(tokenId)) next.delete(tokenId);
      else next.add(tokenId);
      return next;
    });
  };

  const refreshFolders = () => {
    queryClient.invalidateQueries({ queryKey: ['bookmark-folders'] });
    queryClient.invalidateQueries({ queryKey: ['folder-items'] });
  };

  const togglePublic = (folder: BookmarkFolder) => {
    updateFolder({ folderId: folder._id, isPublic: !folder.isPublic });
  };

  const renameFolder = async (folder: BookmarkFolder) => {
    const name = await askText(t('savedFolders.rename', { defaultValue: 'Rename' }), {
      value: folder.name,
      action: t('common.save'),
    });
    if (name && name !== folder.name) updateFolder({ folderId: folder._id, name: name.slice(0, NAME_LIMIT) });
  };

  const removeFolder = async (folder: BookmarkFolder) => {
    if (!(await askConfirm(_copy("copy.ee50e58f6326", { defaultValue: "Delete \"{{value1}}\"? The posts stay saved.", value1: folder.name }), { action: t('common.delete'), danger: true }))) return;
    deleteFolder(folder._id, { onSuccess: () => { if (folder._id === openFolderId) closeFolder(); } });
  };

  // The profile URL is the username when there is one; the address route
  // resolves too, so a profile that never picked a name still gets a link.
  const profileHandle = user?.username || walletAddress || '';
  const copyPlaylistLink = async (folder: BookmarkFolder) => {
    if (!profileHandle) return;
    const url = `${window.location.origin}${publicPlaylistPath(profileHandle, folder._id)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('bookmarks.playlist.linkCopied'));
    } catch {
      // Clipboard access can be refused (no permission, insecure context);
      // the URL is still usable, so put it where the user can grab it.
      void askText(t('bookmarks.playlist.copyLink'), { value: url, readOnly: true, action: t('common.done') });
    }
  };

  const removeSelected = async () => {
    if (!openFolderId || selected.size === 0) return;
    setIsMoving(true);
    try {
      // One at a time: the API removes by token, and a partial failure should
      // still leave the successful removals applied.
      await Promise.all(Array.from(selected).map(tokenId => removeItemFromFolder(openFolderId, tokenId)));
      toast.success(selected.size === 1 ? _copy("copy.740df387db52", { defaultValue: "Removed from folder" }) : _copy("copy.7238bf26833c", { count: selected.size, defaultValue: "{{count}} removed" }));
      setSelected(new Set());
      refreshFolders();
    } catch {
      toast.error(_copy("copy.59a0cf1d40db", { defaultValue: "Could not remove those" }));
    } finally {
      setIsMoving(false);
    }
  };

  const moveSelected = async (targetFolderId: string) => {
    if (!openFolderId || selected.size === 0 || targetFolderId === openFolderId) return;
    setIsMoving(true);
    const tokenIds = Array.from(selected);
    try {
      // Add first: if the add fails the posts are still filed where they were,
      // which is the safer half to get wrong.
      await addItemsToFolderBulk(targetFolderId, tokenIds);
      await Promise.all(tokenIds.map(tokenId => removeItemFromFolder(openFolderId, tokenId)));
      const target = folders.find(f => f._id === targetFolderId);
      toast.success(_copy("copy.ead2df37acec", { defaultValue: "Moved to {{value1}}", value1: target?.name ?? _copy("copy.034a00624882", { defaultValue: "folder" }) }));
      setSelected(new Set());
      refreshFolders();
    } catch {
      toast.error(_copy("copy.77399a91beff", { defaultValue: "Could not move those" }));
    } finally {
      setIsMoving(false);
    }
  };

  if (!isAuthenticated) return null;

  // ── Folder list ────────────────────────────────────────────────────────
  if (!openFolder) {
    return (
      <div className="space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !newFolderName.trim()) return;
              createFolder({ name: newFolderName.trim() }, { onSuccess: () => setNewFolderName.complete(newFolderName, '') });
            }}
            maxLength={NAME_LIMIT}
            placeholder={_copy("copy.489b9f7c7b08", { defaultValue: "New folder name" })}
            className="flex-1 h-9 px-3 rounded-xl bg-zinc-800 border border-zinc-700 text-sm text-white placeholder-zinc-500 focus:outline-none"
          />
          <Button
            size="sm"
            variant="ghost"
            disabled={!newFolderName.trim() || isCreating}
            onClick={() => { createFolder({ name: newFolderName.trim() }, { onSuccess: () => setNewFolderName.complete(newFolderName, '') }); }}
            className="h-9 shrink-0 rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40"
          >
            {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : _copy("copy.4759498ac2a7", { defaultValue: "Create" })}
          </Button>
        </div>

        {isLoading ? (
          <PageRowsLoading rows={3} picture="h-5 w-5" className="gap-2" rowClassName="min-h-12 px-2" />
        ) : isError && !folders.length ? (
          <LoadFailed onRetry={refetch} size="section" />
        ) : folders.length === 0 ? (
          <AppState
            icon="bookmarks"
            title={_copy("copy.8a66376ee6fc", { defaultValue: "No folders yet" })}
            description={_copy("copy.dae053ec2a82", { defaultValue: "Create a folder here or file a saved post into one." })}
            size="section"
          />
        ) : (
          <div className="space-y-2">
            {folders.map((folder) => (
              <div key={folder._id} className="flex items-center gap-1 rounded-[10px]">
                <button
                  type="button"
                  onClick={() => { setOpenFolderId(folder._id); setSelected(new Set()); }}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left"
                >
                  <FolderOpen className="h-5 w-5 shrink-0 text-zinc-400" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-medium text-white">
                      <span className="min-w-0 truncate">{folder.name}</span>
                      {folder.isPublic && (
                        <span className="inline-flex shrink-0" title={t('bookmarks.playlist.publicBadge')}>
                          <Globe className="w-3.5 h-3.5 text-zinc-400" aria-label={t('bookmarks.playlist.publicBadge')} />
                        </span>
                      )}
                    </span>
                    {!!folder.itemCount && (
                      <span className="block text-xs text-zinc-500">
                        {formatCount(folder.itemCount)} {folder.itemCount === 1 ? _copy("copy.72231043bc18", { defaultValue: "post" }) : _copy("copy.a44f1b975171", { defaultValue: "posts" })}
                      </span>
                    )}
                  </span>
                </button>
                <FolderMenu folder={folder} onRename={renameFolder} onToggle={togglePublic} onCopyLink={copyPlaylistLink} onDelete={removeFolder} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── One folder ─────────────────────────────────────────────────────────
  const otherFolders = folders.filter(f => f._id !== openFolder._id);
  // Known from the list, so the line stands there before the posts arrive.
  const count = isLoadingItems ? openFolder.itemCount ?? 0 : items.length;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          onClick={closeFolder}
          className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
          aria-label={_copy("copy.f3eaabf13fac", { defaultValue: "Back to folders" })}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="truncate font-semibold text-white">{openFolder.name}</p>
        </div>
        <FolderMenu folder={openFolder} onRename={renameFolder} onToggle={togglePublic} onCopyLink={copyPlaylistLink} onDelete={removeFolder} />
      </div>

      {/* Play all: music to the corner player, videos one after another,
          in the order shown. */}
      {!isLoadingItems && <PlaylistPlayButtons posts={sortedItems} />}

      {count > 0 && (
        <div className="flex min-h-9 items-center justify-between gap-2 px-2">
          <p className="text-xs text-zinc-500">{formatCount(count)} {count === 1 ? _copy("copy.72231043bc18", { defaultValue: "post" }) : _copy("copy.a44f1b975171", { defaultValue: "posts" })}</p>
          {count > 1 && (
            <button
              type="button"
              onClick={() => setSort(prev => (prev === 'newest' ? 'oldest' : prev === 'oldest' ? 'channel' : 'newest'))}
              data-kit-button="quiet"
              className="h-9 shrink-0 gap-1.5 text-xs"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {SORT_LABELS[sort]}
            </button>
          )}
        </div>
      )}

      {isLoadingItems ? (
        <PageRowsLoading rows={Math.min(count || 4, 6)} picture="h-10 w-16" noTail className="gap-2" rowClassName="h-14 pl-9 pr-2" />
      ) : itemsFailed && !items.length ? (
        <LoadFailed onRetry={refetchItems} size="section" />
      ) : sortedItems.length === 0 ? (
        <AppState
          icon="bookmarks"
          title={_copy("copy.3043f9fa4d31", { defaultValue: "This folder is empty" })}
          description={_copy("copy.8fddbde3c81e", { defaultValue: "Save a post and file it here from the bookmark button." })}
          size="section"
        />
      ) : (
        <div className="space-y-2">
          {sortedItems.map((item) => {
            const isSelected = selected.has(Number(item.tokenId));
            const thumbnail = itemThumbnail(item);
            const title = item.post?.name || item.post?.description?.split('\n')[0] || _copy("copy.a17c49cfedad", { defaultValue: "Post #{{value1}}", value1: item.tokenId });
            return (
              <div
                key={item._id}
                className={cn(
                  'flex items-center gap-3 rounded-lg p-2 transition-colors',
                  isSelected && 'bg-white/10',
                )}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleSelected(Number(item.tokenId))}
                  aria-label={_copy("copy.dbe65a7d3b40", { defaultValue: "Select {{value1}}", value1: title })}
                  className="w-4 h-4 shrink-0 accent-white"
                />
                <button
                  onClick={() => navigate(`/app/post/${item.tokenId}`)}
                  className="flex flex-1 min-w-0 items-center gap-3 text-left"
                >
                  {thumbnail ? (
                    <img
                      src={thumbnail}
                      alt=""
                      loading="lazy"
                      className="w-16 h-10 rounded-lg object-cover bg-zinc-800 shrink-0"
                    />
                  ) : (
                    <ItemGlyph postType={item.post?.postType} />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-white">{title}</span>
                    <span className="block truncate text-xs text-zinc-500">
                      {itemChannel(item)}{_copy("copy.9acd03de6b37", { defaultValue: " · saved " })}{formatTimeAgo(item.createdAt)}
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* What to do with the picked posts. It stays at the foot of the panel:
          the page's own bar already has the bottom of the screen. */}
      {selected.size > 0 && (
        <div data-glass-menu className="sticky bottom-20 z-10 flex items-center gap-1 rounded-xl p-1 md:bottom-2">
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            aria-label={_copy("copy.83b12c2216ef", { defaultValue: "Clear" })}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="mr-auto min-w-0 truncate text-sm text-white">{formatCount(selected.size)}{_copy("copy.97a2e8815acd", { defaultValue: " selected" })}</span>
          {otherFolders.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" disabled={isMoving} className={BAR_BUTTON}>
                  <FolderInput className="h-4 w-4" />
                  {_copy("copy.5af2f53c9459", { defaultValue: "Move to…" })}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-[50vh] min-w-[180px] max-w-[280px] overflow-y-auto">
                {otherFolders.map(f => (
                  <DropdownMenuItem key={f._id} className="max-w-full" onSelect={() => void moveSelected(f._id)}>
                    <span className="truncate">{f.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <button type="button" disabled={isMoving} onClick={removeSelected} className={cn(BAR_BUTTON, 'text-red-400')}>
            {isMoving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            {_copy("copy.c3812fc4acb8", { defaultValue: "Remove" })}
          </button>
        </div>
      )}
    </div>
  );
}
