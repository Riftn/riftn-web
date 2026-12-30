/**
 * /app/files: My Files, a personal drive.
 *
 * Phones: the page pill (back, search, +), space used, filter chips, folders
 * and files. Hold a row to select many. Computers (lg+): a left column with
 * Upload, filters, folders and space, the file table in the middle and a
 * details panel on the right; drop files anywhere to upload.
 *
 * Uploads run in lib/api/dehub/drive.ts, so they keep going if the person
 * leaves the page while the tab is open.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Check, CheckCheck, ChevronRight, Clock, Download, Folder, FolderPlus, FolderUp, Info, LayoutGrid, List as ListIcon,
  MoreHorizontal, Pencil, Plus, RotateCcw, Search, Share2, Shield, Star, Trash2, Upload, Users, X, Link2, Lock, FolderInput, Network,
} from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { isFilesPreview, previewListing, previewSummary } from '@/components/app/files/files-preview';
import { IslandAction, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useAuth } from '@/contexts/AuthContext';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import {
  clearFinishedUploads, dismissUpload, driveApi, formatBytes, onUploadSaved, queueUploads, retryUpload, subscribeUploads,
  type DriveCopy, type DriveFile, type DriveFileInfo, type DriveFolder, type DriveListing, type DriveSummary, type SharedWithMe, type UploadJob,
} from '@/lib/api/dehub/drive';
import { FileBadge, FilesSheet, ShareSheet, errorText, relativeChecked, shortCount, useFilesCopy, useWhen } from '@/components/app/files/MyFilesParts';
import { LoadFailed } from '@/components/app/LoadFailed';
import { SoundBar } from '@/components/ui/sound-bar';
import { FOLDER_NAME_MAX } from '@/lib/folder-name';
import { shortDayTime } from '@/lib/short-date';

const PAGE_URL = 'https://riftn.com/app/files';
const OG_IMAGE = 'https://riftn.com/og/files.jpg';

type Filter = 'all' | 'recent' | 'shared' | 'starred' | 'with-me' | 'trash';
const CHIP = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' } as const;
const HAIRLINE = { borderColor: 'var(--kit-hairline)' } as const;

export default function MyFilesPage() {
  const tx = useFilesCopy();
  const when = useWhen();
  const navigate = useNavigate();
  const phone = useIsTabletOrMobile();
  const { isAuthenticated: signedIn, openLoginModal } = useAuth();
  const [params, setParams] = useSearchParams();
  const rawPreview = params.get('preview');
  const preview = isFilesPreview(rawPreview) ? rawPreview : null;
  const isAuthenticated = signedIn || !!preview;
  const folderId = params.get('folder');
  const filter = (params.get('view') as Filter) || 'all';

  const [summary, setSummary] = useState<DriveSummary | null>(null);
  const [listing, setListing] = useState<DriveListing | null>(null);
  const [withMe, setWithMe] = useState<SharedWithMe[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  // The middle column shrinks when the chat column or file details are open.
  // Under ~600px the five-column table has no room for names, so it falls
  // back to the same rows the phone uses.
  const [narrowMain, setNarrowMain] = useState(false);
  const mainObserver = useRef<ResizeObserver | null>(null);
  const measureMain = useCallback((el: HTMLElement | null) => {
    mainObserver.current?.disconnect();
    mainObserver.current = null;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setNarrowMain(entry.contentRect.width < 600));
    ro.observe(el);
    mainObserver.current = ro;
  }, []);
  // Rail, list and details need about 1000px together. With the chat column
  // open there is less, so details open over the page as they do on a phone.
  const [tight, setTight] = useState(false);
  const paneObserver = useRef<ResizeObserver | null>(null);
  const measurePane = useCallback((el: HTMLElement | null) => {
    paneObserver.current?.disconnect();
    paneObserver.current = null;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setTight(entry.contentRect.width < 1000));
    ro.observe(el);
    paneObserver.current = ro;
  }, []);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [focus, setFocus] = useState<DriveFile | null>(null);
  const [focusInfo, setFocusInfo] = useState<DriveFileInfo | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [moveOpen, setMoveOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<{ ids: string[]; folderIds: string[]; name: string | null; bytes: number; fromTrash: boolean } | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ kind: 'file' | 'folder'; id: string; name: string } | null>(null);
  const [shareTarget, setShareTarget] = useState<{ kind: 'file' | 'folder'; id: string; name: string } | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [fullOpen, setFullOpen] = useState(false);
  const [uploads, setUploads] = useState<UploadJob[]>([]);
  const [uploadsOpen, setUploadsOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const setView = (next: Filter, folder?: string | null) => {
    const p = new URLSearchParams();
    if (next !== 'all') p.set('view', next);
    if (folder) p.set('folder', folder);
    setParams(p);
    setSelected(new Set());
    setSelectMode(false);
  };

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    if (preview) {
      setSummary(previewSummary(preview));
      setListing(previewListing(preview));
      return;
    }
    try {
      setFailed(false);
      const [s, l] = await Promise.all([
        driveApi.summary(),
        filter === 'with-me' ? Promise.resolve(null) : driveApi.list({ folderId, filter, q: query.trim() || undefined }),
      ]);
      setSummary(s);
      setListing(l);
      if (filter === 'with-me') setWithMe(await driveApi.sharedWithMe());
    } catch {
      setFailed(true);
    }
  }, [isAuthenticated, preview, folderId, filter, query]);

  useEffect(() => { const id = setTimeout(load, query ? 250 : 0); return () => clearTimeout(id); }, [load, query]);
  useEffect(() => subscribeUploads(setUploads), []);
  useEffect(() => {
    if (preview === 'share') setShareTarget({ kind: 'file', id: 'a1', name: 'Album master v3.wav' });
  }, [preview]);
  useEffect(() => {
    onUploadSaved((job) => { toast.success(tx('savedToast', { name: job.name })); void load(); });
    return () => onUploadSaved(null);
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focus) { setFocusInfo(null); return; }
    driveApi.info(focus.id).then(setFocusInfo).catch(() => setFocusInfo(null));
  }, [focus]);

  const quota = summary?.quota;
  const full = !!quota && quota.freeBytes <= 0;

  const startUpload = (files: FileList | File[] | null) => {
    const list = files ? Array.from(files) : [];
    if (!list.length) return;
    if (quota && list.reduce((n, f) => n + f.size, 0) > quota.freeBytes) { setFullOpen(true); return; }
    queueUploads(list, folderId, summary?.maxFileBytes);
    setUploadsOpen(true);
    setAddOpen(false);
  };

  // Drop anywhere on the page (computers).
  useEffect(() => {
    if (phone || !isAuthenticated) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');
    const enter = (e: DragEvent) => { if (!hasFiles(e)) return; depth++; setDragging(true); };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; setDragging(false); startUpload(e.dataTransfer?.files || null); };
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over); window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over); window.removeEventListener('drop', drop);
    };
  }); // re-binds with the current folder

  const createFolder = async () => {
    const name = folderName.trim();
    if (!name) return;
    try {
      await driveApi.createFolder(name, folderId);
      setFolderOpen(false); setFolderName('');
      void load();
    } catch (err) { toast.error(errorText(tx, err)); }
  };

  const toggle = (id: string) => {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id); else next.add(id);
      if (!next.size) setSelectMode(false);
      return next;
    });
  };

  const selectedFiles = useMemo(() => (listing?.files || []).filter((f) => selected.has(f.id)), [listing, selected]);
  const selectedFolders = useMemo(() => (listing?.folders || []).filter((f) => selected.has(f.id)), [listing, selected]);

  const bulk = async (action: 'trash' | 'restore' | 'star' | 'unstar' | 'erase', ids = selectedFiles.map((f) => f.id), folderIds = selectedFolders.map((f) => f.id)) => {
    try {
      await driveApi.bulk({ action, ids, folderIds });
      setSelected(new Set()); setSelectMode(false);
      if (focus && ids.includes(focus.id) && (action === 'trash' || action === 'erase')) setFocus(null);
      void load();
    } catch (err) { toast.error(errorText(tx, err)); }
  };

  /** Every delete asks first. "Delete for good" erases it everywhere and gives the space back. */
  const askDelete = (ids = selectedFiles.map((f) => f.id), folderIds = selectedFolders.map((f) => f.id)) => {
    if (!ids.length && !folderIds.length) return;
    const all = [...(listing?.files || []), ...(focus ? [focus] : [])];
    const picked = ids.map((id) => all.find((f) => f.id === id)).filter(Boolean) as DriveFile[];
    const folderNames = folderIds.map((id) => (listing?.folders || []).find((f) => f.id === id)?.name).filter(Boolean) as string[];
    const n = ids.length + folderIds.length;
    setConfirmDel({
      ids,
      folderIds,
      name: n === 1 ? (picked[0]?.name || folderNames[0] || null) : null,
      // Folder sizes are not in the listing, so only files-only deletes show the space line.
      bytes: folderIds.length ? 0 : picked.reduce((sum, f) => sum + (f.size || 0), 0),
      fromTrash: filter === 'trash' || (picked.length === n && picked.every((f) => !!f.trashedAt)),
    });
  };

  const confirmErase = async (mode: 'erase' | 'trash') => {
    const c = confirmDel;
    if (!c) return;
    setConfirmDel(null);
    setInfoOpen(false);
    await bulk(mode, c.ids, c.folderIds);
    if (mode === 'erase') toast.success(c.bytes ? tx('deletedToastSize', { size: formatBytes(c.bytes) }) : tx('deletedToast'));
  };

  const selectAll = () => {
    setSelectMode(true);
    setSelected(new Set([...(listing?.folders || []).map((f) => f.id), ...(listing?.files || []).map((f) => f.id)]));
  };

  const download = async (file: DriveFile) => {
    try {
      const { url } = await driveApi.download(file.id);
      const a = document.createElement('a');
      a.href = url; a.rel = 'noopener'; a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (err) { toast.error(errorText(tx, err)); }
  };

  const closeDetails = () => { setInfoOpen(false); if (!phone) setFocus(null); };
  const openFile = (file: DriveFile) => {
    if (selectMode) { toggle(file.id); return; }
    setFocus(file);
    if (phone) setInfoOpen(true);
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen">
        <Seo tx={tx} />
        <PageIsland back backFallback="/app" icon="files" title={tx('title')} className="mx-auto max-w-2xl" />
        <PageBody measure className="mx-auto">
          <PageEmpty
            icon="files"
            title={tx('signInTitle')}
            body={tx('signInBody')}
            action={<button type="button" data-kit-button="primary" onClick={() => openLoginModal({ intent: 'login', path: '/app/files' })}>{tx('signIn')}</button>}
          />
        </PageBody>
      </div>
    );
  }

  const filters: { id: Filter; label: string; icon: ReactNode }[] = [
    { id: 'all', label: tx('filterAll'), icon: <Folder className="h-4 w-4" /> },
    { id: 'recent', label: tx('filterRecent'), icon: <Clock className="h-4 w-4" /> },
    { id: 'shared', label: tx('filterShared'), icon: <Link2 className="h-4 w-4" /> },
    { id: 'with-me', label: tx('filterSharedWithMe'), icon: <Users className="h-4 w-4" /> },
    { id: 'starred', label: tx('filterStarred'), icon: <Star className="h-4 w-4" /> },
    { id: 'trash', label: tx('filterTrash'), icon: <Trash2 className="h-4 w-4" /> },
  ];

  const folders = listing?.folders || [];
  const files = listing?.files || [];
  const waiting = !failed && (filter === 'with-me' ? !withMe : !listing);
  const empty = !waiting && !failed && filter === 'all' && !folderId && !query && !folders.length && !files.length;
  const running = uploads.filter((u) => u.state === 'uploading' || u.state === 'waiting').length;

  const hiddenInputs = (
    <>
      <input ref={fileInput} type="file" multiple hidden onChange={(e) => { startUpload(e.target.files); e.target.value = ''; }} />
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        onChange={(e) => { startUpload(e.target.files); e.target.value = ''; }}
      />
    </>
  );

  const spaceBlock = quota ? (
    <div data-files-space>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-semibold text-white">{tx('usedOf', { used: formatBytes(quota.usedBytes), limit: formatBytes(quota.limitBytes) })}</span>
        <button type="button" onClick={() => setFullOpen(true)} className="text-[13px] font-medium text-zinc-400 [@media(hover:hover)]:hover:text-white">{tx('getMore')}</button>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--kit-chip-bg)' }}>
        <div className={cn('h-full rounded-full', full ? 'bg-rose-400' : 'bg-white')} style={{ width: `${Math.min(100, Math.max(1.5, (quota.usedBytes / quota.limitBytes) * 100))}%` }} />
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-zinc-400">
        <Network className="h-3.5 w-3.5 shrink-0" />
        {!summary || summary.files === 0 ? tx('emptyFoot') : summary.copies.making ? tx('copiesNone') : tx('copiesLine', { n: summary.copies.copies, when: relativeChecked(summary.copies.lastChecked, tx) })}
      </p>
    </div>
  ) : failed ? null : (
    <div className="h-[58px]" aria-hidden />
  );

  const fullBanner = full ? (
    <div data-files-full className="flex items-start gap-3 rounded-xl p-3" style={CHIP}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-white">{tx('fullTitle')}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-zinc-400">{tx('fullBody')}</p>
        <div className="mt-2 flex gap-2">
          <button type="button" data-kit-button="quiet" onClick={() => setFullOpen(true)}>{tx('getMore')}</button>
          {summary && summary.trash.files ? <button type="button" data-kit-button="quiet" onClick={() => setView('trash')}>{tx('emptyTrash')}</button> : null}
        </div>
      </div>
    </div>
  ) : null;

  const breadcrumb = listing && listing.path.length ? (
    <nav className="flex min-w-0 items-center gap-1 text-[13px] text-zinc-400" aria-label="breadcrumb">
      <button type="button" onClick={() => setView('all')} className="shrink-0 [@media(hover:hover)]:hover:text-white">{tx('title')}</button>
      {listing.path.map((p) => (
        <span key={p.id} className="flex min-w-0 items-center gap-1">
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          <button type="button" onClick={() => setView('all', p.id)} className="truncate [@media(hover:hover)]:hover:text-white">{p.name}</button>
        </span>
      ))}
    </nav>
  ) : null;

  const itemCount = (listing?.files.length || 0) + (listing?.folders.length || 0);
  const selectAllButton = selected.size < itemCount ? (
    <BarButton icon={<CheckCheck className="h-[18px] w-[18px]" />} label={tx('selectAll')} onClick={selectAll} />
  ) : null;
  const selectionBar = selected.size || selectMode ? (
    <div data-files-selection className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-40 mx-auto flex max-w-md items-center justify-around rounded-xl p-1.5 lg:static lg:flex-wrap lg:mx-0 lg:mb-3 lg:max-w-none lg:justify-start lg:gap-1" data-glass-menu="" style={CHIP}>
      {selectAllButton}
      {!selected.size ? null : filter === 'trash' ? (
        <>
          <BarButton icon={<RotateCcw className="h-[18px] w-[18px]" />} label={tx('restore')} onClick={() => bulk('restore')} />
          <BarButton icon={<Trash2 className="h-[18px] w-[18px]" />} label={tx('eraseNow')} danger onClick={() => askDelete()} />
        </>
      ) : (
        <>
          {selectedFiles.length + selectedFolders.length === 1 ? (
            <BarButton icon={<Share2 className="h-[18px] w-[18px]" />} label={tx('share')} onClick={() => {
              const f = selectedFiles[0]; const d = selectedFolders[0];
              setShareTarget(f ? { kind: 'file', id: f.id, name: f.name } : { kind: 'folder', id: d.id, name: d.name });
            }} />
          ) : null}
          <BarButton icon={<FolderInput className="h-[18px] w-[18px]" />} label={tx('move')} onClick={() => setMoveOpen(true)} />
          {selectedFiles.length === 1 && !selectedFolders.length ? <BarButton icon={<Download className="h-[18px] w-[18px]" />} label={tx('download')} onClick={() => download(selectedFiles[0])} /> : null}
          {selectedFiles.length ? <BarButton icon={<Star className="h-[18px] w-[18px]" />} label={tx('star')} onClick={() => bulk(selectedFiles.every((f) => f.starred) ? 'unstar' : 'star')} /> : null}
          <BarButton icon={<Trash2 className="h-[18px] w-[18px]" />} label={tx('delete')} danger onClick={() => askDelete()} />
        </>
      )}
    </div>
  ) : null;

  const folderCards = folders.length ? (
    <section data-files-folders className="mt-5">
      <h2 className="mb-2 text-[13px] font-semibold text-zinc-400">{tx('folders')}</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
        {folders.map((f) => (
          <div key={f.id} className="relative">
          <button
            aria-pressed={selectMode ? selected.has(f.id) : undefined}
            type="button"
            data-files-folder
            data-selected={selected.has(f.id) ? 'true' : undefined}
            onClick={() => (selectMode ? toggle(f.id) : filter === 'trash' ? toggle(f.id) : setView('all', f.id))}
            {...longPress(() => { setSelectMode(true); toggle(f.id); })}
            className={cn('relative flex w-full flex-col items-start gap-3 rounded-xl p-3 text-left', selected.has(f.id) && 'ring-2 ring-white/70')}
            style={CHIP}
          >
            <ThemedIcon icon="files" alt="" className="h-8 w-8 object-contain" />
            <span className="w-full min-w-0">
              <span className="block truncate text-[14px] font-semibold text-white">{f.name}</span>
              <span className="mt-0.5 flex items-center gap-1 text-[12px] text-zinc-400">{f.shared ? <Users className="h-3 w-3" /> : null}{when(f.createdAt)}</span>
            </span>
          </button>
          {/* Rename, move and delete a folder without long-pressing it first. */}
          {filter !== 'trash' && !selectMode ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" data-files-folder-menu aria-label={tx('more')} className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 [@media(hover:hover)]:hover:text-white">
                  <MoreHorizontal className="h-[18px] w-[18px]" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[160px]">
                <DropdownMenuItem onSelect={() => setRenameTarget({ kind: 'folder', id: f.id, name: f.name })}><Pencil className="mr-2 h-4 w-4" />{tx('rename')}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { setSelected(new Set([f.id])); setMoveOpen(true); }}><FolderInput className="mr-2 h-4 w-4" />{tx('move')}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => askDelete([], [f.id])} className="text-red-400 focus:text-red-400"><Trash2 className="mr-2 h-4 w-4" />{tx('delete')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          </div>
        ))}
      </div>
    </section>
  ) : null;

  const fileRows = files.length ? (
    <section data-files-list className="mt-5">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-zinc-400">{filter === 'all' && !folderId ? tx('recent') : tx('files')}</h2>
        <span className="flex items-center gap-1">
        {!selectMode && filter !== 'trash' ? (
          <button type="button" data-files-select onClick={() => setSelectMode(true)} className="h-9 rounded-lg px-2 text-[13px] font-semibold text-zinc-300 [@media(hover:hover)]:hover:text-white">{tx('select')}</button>
        ) : null}
        <button type="button" aria-label={layout === 'list' ? tx('grid') : tx('list')} title={layout === 'list' ? tx('grid') : tx('list')} onClick={() => setLayout(layout === 'list' ? 'grid' : 'list')} className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:text-white">
          {layout === 'list' ? <LayoutGrid className="h-4 w-4" /> : <ListIcon className="h-4 w-4" />}
        </button>
        </span>
      </div>
      {layout === 'grid' ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
          {files.map((f) => (
            <button aria-pressed={selectMode ? selected.has(f.id) : undefined} key={f.id} type="button" onClick={() => openFile(f)} {...longPress(() => { setSelectMode(true); toggle(f.id); })} data-selected={selected.has(f.id) ? 'true' : undefined} className={cn('flex flex-col gap-3 rounded-xl p-3 text-left', selected.has(f.id) && 'ring-2 ring-white/70')} style={CHIP}>
              <FileBadge file={f} size={64} thumb />
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold text-white">{f.name}</span>
                <span className="text-[12px] text-zinc-400">{formatBytes(f.size)}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <ul className="divide-y" style={HAIRLINE}>
          {files.map((f) => (
            <li key={f.id} style={HAIRLINE}>
              <div className="flex items-center gap-3 py-2.5" data-selected={selected.has(f.id) ? 'true' : undefined}>
                <button type="button" onClick={() => openFile(f)} {...longPress(() => { setSelectMode(true); toggle(f.id); })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <FileBadge file={f} thumb />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-white">{f.name}</span>
                    <span className="mt-0.5 flex items-center gap-1 text-[12.5px] text-zinc-400">
                      {f.shared ? <Link2 className="h-3 w-3 shrink-0" /> : <Lock className="h-3 w-3 shrink-0" />}
                      <span className="truncate">{formatBytes(f.size)} · {when(filter === 'trash' ? f.trashedAt : f.createdAt)}</span>
                      {f.starred ? <Star className="h-3 w-3 shrink-0 fill-current" /> : null}
                    </span>
                  </span>
                </button>
                {selectMode || filter === 'trash' ? (
                  <Tick on={selected.has(f.id)} onClick={() => { setSelectMode(true); toggle(f.id); }} />
                ) : (
                  <button type="button" aria-label={tx('more')} title={tx('more')} onClick={() => { setSelectMode(true); toggle(f.id); }} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:text-white">
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  ) : null;

  const withMeRows = filter === 'with-me' ? (
    withMe && withMe.length ? (
      <ul className="mt-4 divide-y" style={HAIRLINE}>
        {withMe.map((s) => (
          <li key={s.slug} style={HAIRLINE}>
            <button type="button" onClick={() => navigate(`/f/${s.slug}`)} className="flex w-full items-center gap-3 py-2.5 text-left">
              {s.file ? <FileBadge file={s.file} /> : <ThemedIcon icon="files" alt="" className="h-10 w-10 object-contain" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-white">{s.file?.name || s.folder?.name}</span>
                <span className="block truncate text-[12.5px] text-zinc-400">{s.owner.username ? `@${s.owner.username}` : ''}{s.file ? ` · ${formatBytes(s.file.size)}` : ''}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
            </button>
          </li>
        ))}
      </ul>
    ) : withMe ? <PageEmpty icon="files" title={tx('sharedEmpty')} /> : null
  ) : null;

  const emptyList = waiting ? <PageRowsLoading rows={6} noTail className="mt-5" /> : !failed && !empty && filter !== 'with-me' && !folders.length && !files.length ? (
    <PageEmpty icon="files" title={query ? tx('noResults') : filter === 'trash' ? tx('trashEmpty') : tx('nothingHere')} />
  ) : null;

  const trashHead = filter === 'trash' && listing ? (
    <div className="mt-4 flex items-start justify-between gap-3">
      <p className="text-[13px] leading-snug text-zinc-400">{tx('trashNote', { days: listing.trashDays || 30 })}</p>
      {files.length || folders.length ? (
        <button type="button" data-kit-button="quiet" onClick={async () => { try { await driveApi.emptyTrash(); void load(); } catch (err) { toast.error(errorText(tx, err)); } }}>{tx('emptyTrash')}</button>
      ) : null}
    </div>
  ) : null;

  // Phones get the buttons and the space line here. Computers already show
  // both in the left rail, so the empty page there is just the picture and
  // two lines.
  const emptyState = empty ? (
    <PageEmpty
      icon={<ThemedIcon icon="files" alt="" className="h-24 w-24 object-contain" />}
      className="py-16"
      title={tx('emptyTitle')}
      body={tx('emptyBody')}
      action={phone ? (
        <div className="flex w-56 flex-col gap-2">
          <button type="button" data-kit-button="primary" className="flex items-center justify-center gap-2" onClick={() => fileInput.current?.click()}><Upload className="h-4 w-4" />{tx('uploadFiles')}</button>
          <button type="button" data-kit-button="quiet" className="flex items-center justify-center gap-2" onClick={() => setFolderOpen(true)}><FolderPlus className="h-4 w-4" />{tx('newFolder')}</button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[12.5px] text-zinc-400"><Network className="h-3.5 w-3.5" />{tx('emptyFoot')}</p>
        </div>
      ) : undefined}
    />
  ) : null;

  const uploadsStrip = uploads.length && !uploadsOpen ? (
    <button type="button" data-files-uploads-strip onClick={() => setUploadsOpen(true)} className="mt-3 flex w-full items-center gap-3 rounded-xl p-3 text-left" style={CHIP}>
      <Upload className="h-4 w-4 shrink-0 text-white" />
      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white">
        {running ? (running === 1 ? tx('uploadingOne') : tx('uploadingCount', { n: running })) : uploads.map((u) => u.name).join(', ')}
      </span>
      <ChevronRight className="h-4 w-4 text-zinc-500" />
    </button>
  ) : null;

  const sheets = (
    <>
      <FilesSheet open={addOpen} onOpenChange={setAddOpen} title={tx('addTitle')} subtitle={tx('addBody')}>
        <SheetRow icon={<Upload className="h-[18px] w-[18px]" />} label={tx('uploadFiles')} onClick={() => fileInput.current?.click()} />
        <SheetRow icon={<FolderUp className="h-[18px] w-[18px]" />} label={tx('uploadFolder')} onClick={() => folderInput.current?.click()} />
        <SheetRow icon={<FolderPlus className="h-[18px] w-[18px]" />} label={tx('newFolder')} onClick={() => { setAddOpen(false); setFolderOpen(true); }} />
      </FilesSheet>

      <FilesSheet open={folderOpen} onOpenChange={setFolderOpen} title={tx('newFolder')}>
        <form onSubmit={(e) => { e.preventDefault(); void createFolder(); }}>
          <input autoFocus value={folderName} onChange={(e) => setFolderName(e.target.value)} placeholder={tx('folderName')} maxLength={FOLDER_NAME_MAX} className="h-11 w-full rounded-xl px-3 text-[16px] text-white outline-none placeholder:text-zinc-500" style={CHIP} />
          <button type="submit" data-kit-button="primary" className="mt-4 w-full" disabled={!folderName.trim()}>{tx('create')}</button>
        </form>
      </FilesSheet>

      <RenameSheet target={renameTarget} onClose={() => setRenameTarget(null)} onDone={() => { setRenameTarget(null); void load(); }} />

      <MoveSheet
        open={moveOpen}
        onOpenChange={(o) => { setMoveOpen(o); if (!o && !selectMode) setSelected(new Set()); }}
        exclude={selectedFolders.map((f) => f.id).join(',')}
        onPick={async (target) => {
          try {
            await driveApi.bulk({ action: 'move', ids: selectedFiles.map((f) => f.id), folderIds: selectedFolders.map((f) => f.id), folderId: target });
            setMoveOpen(false); setSelected(new Set()); setSelectMode(false); void load();
          } catch (err) { toast.error(errorText(tx, err)); }
        }}
      />

      <FilesSheet
        open={!!confirmDel}
        onOpenChange={(o) => { if (!o) setConfirmDel(null); }}
        title={confirmDel?.name ? tx('deleteTitleOne', { name: confirmDel.name }) : tx('deleteTitleMany', { n: shortCount((confirmDel?.ids.length || 0) + (confirmDel?.folderIds.length || 0)) })}
        subtitle={confirmDel?.bytes ? tx('deleteBodySize', { size: formatBytes(confirmDel.bytes) }) : tx('deleteBody')}
      >
        <div data-files-delete-confirm className="mt-2 flex flex-col gap-2">
          <button type="button" data-kit-button="primary" className="w-full" onClick={() => void confirmErase('erase')}>
            <Trash2 className="h-4 w-4" />{tx('deleteForGood')}
          </button>
          {confirmDel && !confirmDel.fromTrash ? (
            <button type="button" data-kit-button="quiet" className="w-full" onClick={() => void confirmErase('trash')}>{tx('trashInstead')}</button>
          ) : null}
          <button type="button" data-kit-button="quiet" className="w-full" onClick={() => setConfirmDel(null)}>{tx('cancel')}</button>
        </div>
      </FilesSheet>

      <ShareSheet open={!!shareTarget} onOpenChange={(o) => { if (!o) setShareTarget(null); }} target={shareTarget} onChanged={() => void load()} />

      <FilesSheet open={uploadsOpen && uploads.length > 0} onOpenChange={setUploadsOpen} title={running ? (running === 1 ? tx('uploadingOne') : tx('uploadingCount', { n: running })) : tx('upload')}>
        <UploadList uploads={uploads} />
        <div className="mt-3 flex items-start gap-3 rounded-xl p-3" style={CHIP}>
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-white" />
          <div>
            <p className="text-[14px] font-semibold text-white">{tx('lockedTitle')}</p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-zinc-400">{tx('lockedBody')}</p>
          </div>
        </div>
        <p className="mt-3 text-[12.5px] text-zinc-400">{tx('keepGoing')}</p>
        {uploads.some((u) => u.state === 'saved') ? <button type="button" data-kit-button="quiet" className="mt-3 w-full" onClick={clearFinishedUploads}>{tx('clear')}</button> : null}
      </FilesSheet>

      <SpaceSheet open={fullOpen} onOpenChange={setFullOpen} summary={summary} onOpenFile={(f) => { setFullOpen(false); setFocus(f); if (phone) setInfoOpen(true); }} />

      {phone || tight ? (
        <FilesSheet open={(infoOpen || !phone) && !!focus} onOpenChange={(o) => { setInfoOpen(o); if (!o) setFocus(null); }} title={focus?.name || ''}>
          {focus ? (
            <FileDetails
              file={focus}
              info={focusInfo}
              onShare={() => { closeDetails(); setShareTarget({ kind: 'file', id: focus.id, name: focus.name }); }}
              onDownload={() => download(focus)}
              onStar={async () => { await driveApi.updateFile(focus.id, { starred: !focus.starred }); setFocus({ ...focus, starred: !focus.starred }); void load(); }}
              onRename={() => { closeDetails(); setRenameTarget({ kind: 'file', id: focus.id, name: focus.name }); }}
              onTrash={() => askDelete([focus.id], [])}
            />
          ) : null}
        </FilesSheet>
      ) : null}
    </>
  );

  const header = (
    <PageIsland
      className={phone ? 'mx-auto max-w-2xl' : undefined}
      back
      backFallback="/app"
      icon="files"
      title={selected.size || selectMode ? tx('selected', { n: selected.size }) : (listing?.path.length ? listing.path[listing.path.length - 1].name : null) || tx('title')}
      drawerOpen={searchOpen}
      actions={
        selected.size || selectMode ? (
          <IslandAction label={tx('done')} onClick={() => { setSelected(new Set()); setSelectMode(false); }}><X className="h-4 w-4" /></IslandAction>
        ) : (
          <>
            <IslandAction label={tx('search')} onClick={() => setSearchOpen((o) => !o)} active={searchOpen}><Search className="h-4 w-4" /></IslandAction>
            <IslandAction label={tx('upload')} onClick={() => (full ? setFullOpen(true) : setAddOpen(true))}><Plus className="h-4 w-4" /></IslandAction>
          </>
        )
      }
    >
      {searchOpen ? (
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tx('search')}
          className="h-10 w-full rounded-xl px-3 text-[16px] text-white outline-none placeholder:text-zinc-500"
          style={CHIP}
        />
      ) : null}
    </PageIsland>
  );

  const chips = (
    <FadeRow data-files-filters className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      {filters.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => setView(f.id)}
          aria-pressed={filter === f.id}
          data-selected={filter === f.id ? 'true' : undefined}
          data-kit-chip
          data-size="sm"
          data-active={filter === f.id}
          className="flex shrink-0 items-center gap-1.5 font-semibold"
        >
          {f.icon}{f.label}
        </button>
      ))}
    </FadeRow>
  );

  if (phone) {
    return (
      <div className="min-h-screen" data-my-files="phone">
        <Seo tx={tx} />
        {hiddenInputs}
        {header}
        <PageBody measure className="mx-auto px-3">
          {emptyState || (
            <>
              {spaceBlock}
              {fullBanner ? <div className="mt-3">{fullBanner}</div> : null}
              {uploadsStrip}
              {chips}
              {breadcrumb ? <div className="mt-3">{breadcrumb}</div> : null}
              {trashHead}
              {failed ? <LoadFailed icon="files" size="section" onRetry={load} /> : null}
              {withMeRows}
              {folderCards}
              {fileRows}
              {emptyList}
            </>
          )}
        </PageBody>
        {selectionBar}
        {sheets}
      </div>
    );
  }

  // ── Computers: rail | table | details ─────────────────────────────────
  return (
    <div className="min-h-screen" data-my-files="desktop">
      <Seo tx={tx} />
      {hiddenInputs}
      {header}
      <div className="px-3 pb-24 pt-3">
      <div ref={measurePane} data-scene-pane className="mx-auto flex w-full gap-6">
        <aside data-files-rail className="flex w-[240px] shrink-0 flex-col gap-4">
          <button type="button" data-kit-button="primary" className="flex items-center justify-center gap-2" onClick={() => (full ? setFullOpen(true) : fileInput.current?.click())}><Upload className="h-4 w-4" />{tx('upload')}</button>
          <button type="button" data-kit-button="quiet" className="flex items-center justify-center gap-2" onClick={() => setFolderOpen(true)}><FolderPlus className="h-4 w-4" />{tx('newFolder')}</button>
          <nav className="flex flex-col gap-0.5">
            {filters.map((f) => (
              <button key={f.id} aria-current={filter === f.id && !folderId} type="button" onClick={() => setView(f.id)} data-selected={filter === f.id && !folderId ? 'true' : undefined} className={cn('flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium', filter === f.id && !folderId ? 'text-white' : 'text-zinc-400 [@media(hover:hover)]:hover:text-white')} style={filter === f.id && !folderId ? CHIP : undefined}>
                {f.icon}{f.label}
              </button>
            ))}
          </nav>
          <div className="mt-auto">{spaceBlock}</div>
        </aside>

        <main ref={measureMain} className="min-w-0 flex-1">
          {fullBanner ? <div className="mb-3">{fullBanner}</div> : null}
          {selectionBar}
          {emptyState || (
            <>
              <div className="flex items-center justify-between gap-3">
                {/* "All" is the page itself, already named in the bar above. */}
                {breadcrumb || <h2 className="text-[17px] font-semibold text-white">{filter === 'all' ? null : filters.find((f) => f.id === filter)?.label}</h2>}
                {narrowMain ? null : <div className="flex shrink-0 rounded-[10px] p-1" style={CHIP}>
                  {(['list', 'grid'] as const).map((l) => (
                    <button key={l} type="button" onClick={() => setLayout(l)} aria-pressed={layout === l} data-selected={layout === l ? 'true' : undefined} className={cn('h-8 rounded-lg px-3 text-[13px] font-semibold', layout === l ? 'bg-white text-black' : 'text-zinc-400')}>{l === 'list' ? tx('list') : tx('grid')}</button>
                  ))}
                </div>}
              </div>
              {uploadsStrip}
              {trashHead}
              {failed ? <LoadFailed icon="files" size="section" onRetry={load} /> : null}
              {withMeRows}
              {folderCards}
              {files.length && layout === 'list' && !narrowMain ? (
                <table data-files-table className="mt-5 w-full table-fixed text-left">
                  <thead>
                    <tr className="border-b text-[13px] font-semibold text-zinc-400" style={HAIRLINE}>
                      <th className="w-12 py-2" />
                      <th className="py-2">{tx('colName')}</th>
                      <th className="w-40 py-2">{tx('colWho')}</th>
                      <th className="w-28 py-2">{tx('colSize')}</th>
                      <th className="w-28 py-2">{tx('colChanged')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {files.map((f) => (
                      <tr key={f.id} data-selected={selected.has(f.id) || focus?.id === f.id ? 'true' : undefined} onClick={() => setFocus(f)} onDoubleClick={() => download(f)} className={cn('cursor-default border-b text-[14px]', focus?.id === f.id && '[&>td]:bg-white/[0.04]')} style={HAIRLINE}>
                        <td className="py-2.5"><Tick on={selected.has(f.id)} onClick={(e) => { e?.stopPropagation(); setSelectMode(true); toggle(f.id); }} /></td>
                        <td className="py-2.5"><span className="flex min-w-0 items-center gap-3"><FileBadge file={f} size={36} thumb /><span className="truncate font-semibold text-white">{f.name}</span>{f.starred ? <Star className="h-3.5 w-3.5 shrink-0 fill-current text-zinc-400" /> : null}</span></td>
                        <td className="truncate py-2.5 text-zinc-400"><span className="flex items-center gap-1.5">{f.shared ? <><Link2 className="h-3.5 w-3.5" />{tx('whoShared')}</> : <><Lock className="h-3.5 w-3.5" />{tx('whoOnlyMe')}</>}</span></td>
                        <td className="truncate py-2.5 text-zinc-400">{formatBytes(f.size)}</td>
                        <td className="truncate py-2.5 text-zinc-400">{when(filter === 'trash' ? f.trashedAt : f.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : fileRows}
              {emptyList}
            </>
          )}
        </main>

        {/* Only while a file is picked: an empty 320px column squeezed the
            list into a sliver whenever the chat column was open too. */}
        {focus && !tight ? (
        <aside data-files-details className="w-[300px] shrink-0">
            <div className="sticky top-24">
              <h2 className="mb-3 truncate text-[17px] font-semibold text-white">{focus.name}</h2>
              <FileDetails
                file={focus}
                info={focusInfo}
                onShare={() => setShareTarget({ kind: 'file', id: focus.id, name: focus.name })}
                onDownload={() => download(focus)}
                onStar={async () => { await driveApi.updateFile(focus.id, { starred: !focus.starred }); setFocus({ ...focus, starred: !focus.starred }); void load(); }}
                onRename={() => setRenameTarget({ kind: 'file', id: focus.id, name: focus.name })}
                onTrash={() => askDelete([focus.id], [])}
              />
            </div>
        </aside>
        ) : null}
      </div>
      </div>

      {dragging ? (
        <div data-files-drop className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="flex flex-col items-center gap-3 rounded-2xl px-10 py-8" data-glass-menu="" style={CHIP}>
            <ThemedIcon icon="files" alt="" className="h-16 w-16 object-contain" />
            <p className="text-[17px] font-semibold text-white">{tx('dropHere')}</p>
            <p className="text-[13px] text-zinc-400">{tx('dropHint')}</p>
          </div>
        </div>
      ) : null}
      {sheets}
    </div>
  );
}

function Seo({ tx }: { tx: ReturnType<typeof useFilesCopy> }) {
  return (
    <SEOHead
      title={tx('metaTitle')}
      description={tx('metaDescription')}
      url={PAGE_URL}
      image={OG_IMAGE}
      jsonLd={{
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'Riftn My Files',
        url: PAGE_URL,
        image: OG_IMAGE,
        applicationCategory: 'UtilitiesApplication',
        description: tx('metaDescription'),
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      }}
    />
  );
}

/** Hold to select on touch screens. */
function longPress(onLong: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let fired = false;
  const clear = () => { if (timer) clearTimeout(timer); timer = null; };
  return {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === 'mouse') return;
      fired = false;
      timer = setTimeout(() => { fired = true; onLong(); }, 450);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onClickCapture: (e: ReactMouseEvent) => { if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; } },
    onContextMenu: (e: ReactMouseEvent) => { if (timer || fired) e.preventDefault(); },
  };
}

function Tick({ on, onClick }: { on: boolean; onClick: (e?: ReactMouseEvent) => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onClick} className="flex h-10 w-10 shrink-0 items-center justify-center">
      <span className={cn('flex h-5 w-5 items-center justify-center rounded-md border', on ? 'border-transparent bg-white text-black' : 'border-white/30')}>
        {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

function BarButton({ icon, label, onClick, danger }: { icon: ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex min-w-[60px] flex-col items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[12px] font-medium lg:flex-row lg:gap-2 lg:px-3 lg:text-[13px]', danger ? 'text-rose-300' : 'text-white')}>
      {icon}{label}
    </button>
  );
}

function SheetRow({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 border-b py-3 text-left last:border-b-0" style={HAIRLINE}>
      <span className="flex w-6 shrink-0 justify-center text-white">{icon}</span>
      <span className="min-w-0 truncate text-[15px] font-semibold text-white">{label}</span>
    </button>
  );
}

function UploadList({ uploads }: { uploads: UploadJob[] }) {
  const tx = useFilesCopy();
  return (
    <ul data-files-uploads className="divide-y" style={HAIRLINE}>
      {uploads.map((u) => {
        const kind = u.name.split('.').pop() || '';
        const line =
          u.state === 'waiting' ? tx('stateWaiting')
          : u.state === 'uploading' ? tx('stateUploading', { pct: Math.round(u.progress * 100) })
          : u.state === 'saved' ? tx('stateSaved')
          : u.state === 'offline' ? tx('stateOffline')
          : u.state === 'full' ? tx('stateFull')
          : u.state === 'too_big' ? tx('stateTooBig')
          : tx('stateFailed');
        return (
          <li key={u.key} className="flex items-center gap-3 py-3" style={HAIRLINE} data-upload-state={u.state}>
            <FileBadge file={{ name: u.name, kind: /^(jpe?g|png|gif|webp|heic)$/i.test(kind) ? 'image' : /^(mp4|mov|webm|mkv)$/i.test(kind) ? 'video' : /^(mp3|wav|flac|m4a|ogg)$/i.test(kind) ? 'audio' : kind.toLowerCase() === 'pdf' ? 'pdf' : 'other' }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-white">{u.name}</p>
              <p className={cn('mt-0.5 text-[12.5px]', u.state === 'saved' ? 'text-emerald-300' : u.state === 'failed' || u.state === 'full' || u.state === 'too_big' ? 'text-rose-300' : 'text-zinc-400')}>{line}</p>
              {u.state === 'uploading' ? (
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--kit-chip-bg)' }}>
                  <div className="h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                </div>
              ) : null}
            </div>
            {u.state === 'failed' || u.state === 'offline' ? (
              <button type="button" onClick={() => retryUpload(u.key)} className="h-9 rounded-lg px-3 text-[13px] font-semibold text-white" style={CHIP}>{tx('retry')}</button>
            ) : null}
            <button type="button" aria-label={tx('cancel')} title={tx('cancel')} onClick={() => dismissUpload(u.key)} className="flex h-10 w-10 shrink-0 items-center justify-center text-zinc-400">
              {u.state === 'saved' ? <Check className="h-4 w-4 text-emerald-300" /> : <X className="h-4 w-4" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function FileDetails({ file, info, onShare, onDownload, onStar, onRename, onTrash }: {
  file: DriveFile;
  info: DriveFileInfo | null;
  onShare: () => void;
  onDownload: () => void;
  onStar: () => void;
  onRename: () => void;
  onTrash: () => void;
}) {
  const tx = useFilesCopy();
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    setPreview(null);
    if (!['image', 'video', 'audio', 'pdf'].includes(file.kind) || file.trashedAt) return;
    let live = true;
    driveApi.download(file.id, true).then((d) => { if (live) setPreview(d.url); }).catch(() => undefined);
    return () => { live = false; };
  }, [file.id, file.kind, file.trashedAt]);

  const shares = info?.shares || [];
  const who = shares.length
    ? shares.map((s) => (s.mode === 'link' ? tx('modeLink') : s.mode === 'public' ? tx('modePublic') : `${shortCount(s.people.length)} · ${tx('modePeople')}`)).join(' · ')
    : tx('whoOnlyMe');

  return (
    <div data-files-info>
      <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl" style={CHIP}>
        {preview && file.kind === 'image' ? <img src={preview} alt="" className="h-full w-full object-contain" />
          : preview && file.kind === 'video' ? <video src={preview} controls playsInline className="h-full w-full object-contain" />
          : preview && file.kind === 'audio' ? <SoundBar src={preview} className="w-[90%]" />
          : preview && file.kind === 'pdf' ? <iframe title={file.name} src={preview} className="h-full w-full bg-white" />
          : (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <FileBadge file={file} size={56} />
              <p className="text-[12.5px] text-zinc-400">{tx('previewNone')}</p>
            </div>
          )}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <ActionTile icon={<Share2 className="h-[18px] w-[18px]" />} label={tx('share')} onClick={onShare} primary />
        <ActionTile icon={<Download className="h-[18px] w-[18px]" />} label={tx('download')} onClick={onDownload} />
        <ActionTile icon={<Star className={cn('h-[18px] w-[18px]', file.starred && 'fill-current')} />} label={file.starred ? tx('unstar') : tx('star')} onClick={onStar} />
        <ActionTile icon={<Trash2 className="h-[18px] w-[18px]" />} label={tx('delete')} onClick={onTrash} danger />
      </div>

      <h3 className="mb-2 mt-5 text-[13px] font-semibold text-zinc-300">{tx('whereStored')}</h3>
      <ul className="divide-y rounded-xl px-3" style={{ ...CHIP }}>
        {(info?.copies || [{ where: 'cloud', label: '', status: 'ok', lastChecked: null } as DriveCopy]).map((c, i) => (
          <li key={i} className="flex items-center gap-3 py-2.5" style={HAIRLINE}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: 'var(--kit-chip-bg)' }}>{c.where === 'cloud' ? <Shield className="h-4 w-4" /> : <Network className="h-4 w-4" />}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-white">{c.where === 'cloud' ? tx('copyCloud') : `${tx('copyNode')} ${c.label.split(' ').pop()}`}</span>
              <span className="block text-[12px] text-zinc-400">{c.where === 'cloud' ? tx('copyCloudHint') : c.status === 'ok' ? tx('copyChecked', { when: relativeChecked(c.lastChecked, tx) }) : tx('copyMaking')}</span>
            </span>
            <span className={cn('h-2 w-2 shrink-0 rounded-full', c.status === 'ok' ? 'bg-emerald-400' : 'bg-amber-300')} />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] leading-snug text-zinc-400">{tx('copiesNote')}</p>

      <h3 className="mb-1 mt-5 text-[13px] font-semibold text-zinc-300">{tx('details')}</h3>
      <dl className="divide-y text-[14px]" style={HAIRLINE}>
        <DetailRow label={tx('size')} value={formatBytes(file.size)} />
        <DetailRow label={tx('colWho')} value={who} />
        <DetailRow label={tx('fileId')} value={file.fileId ? <CopyValue value={file.fileId} /> : tx('fileIdPending')} />
        <DetailRow label={tx('downloads')} value={shortCount(file.downloads)} />
        <DetailRow label={tx('added')} value={shortDayTime(file.createdAt)} />
      </dl>
      <button type="button" data-kit-button="quiet" className="mt-4 w-full" onClick={onRename}>{tx('rename')}</button>
    </div>
  );
}

function CopyValue({ value }: { value: string }) {
  const tx = useFilesCopy();
  return (
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(value); toast.success(tx('copied')); } catch { /* ignore */ } }} className="font-mono text-[13px] text-white" title={tx('copy')}>
      {value.slice(0, 6)}…{value.slice(-4)}
    </button>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5" style={HAIRLINE}>
      <dt className="shrink-0 text-zinc-400">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium text-white">{value}</dd>
    </div>
  );
}

function ActionTile({ icon, label, onClick, primary, danger }: { icon: ReactNode; label: string; onClick: () => void; primary?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex h-[64px] flex-col items-center justify-center gap-1 rounded-[10px] text-[12px] font-semibold', primary ? 'bg-white text-black' : danger ? 'text-rose-300' : 'text-white')}
      style={primary ? undefined : CHIP}
    >
      {icon}{label}
    </button>
  );
}

function RenameSheet({ target, onClose, onDone }: { target: { kind: 'file' | 'folder'; id: string; name: string } | null; onClose: () => void; onDone: () => void }) {
  const tx = useFilesCopy();
  const [name, setName] = useState('');
  useEffect(() => { setName(target?.name || ''); }, [target]);
  return (
    <FilesSheet open={!!target} onOpenChange={(o) => { if (!o) onClose(); }} title={tx('rename')}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!target || !name.trim()) return;
        try {
          if (target.kind === 'file') await driveApi.updateFile(target.id, { name: name.trim() });
          else await driveApi.renameFolder(target.id, name.trim());
          onDone();
        } catch (err) { toast.error(errorText(tx, err)); }
      }}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={target?.kind === 'folder' ? FOLDER_NAME_MAX : undefined} className="h-11 w-full rounded-xl px-3 text-[16px] text-white outline-none" style={CHIP} />
        <button type="submit" data-kit-button="primary" className="mt-4 w-full" disabled={!name.trim()}>{tx('save')}</button>
      </form>
    </FilesSheet>
  );
}

function MoveSheet({ open, onOpenChange, exclude, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; exclude: string; onPick: (folderId: string | null) => void }) {
  const tx = useFilesCopy();
  const [at, setAt] = useState<string | null>(null);
  const [path, setPath] = useState<{ id: string; name: string }[]>([]);
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  useEffect(() => {
    if (!open) return;
    driveApi.list({ folderId: at, filter: 'all' }).then((l) => { setFolders(l.folders.filter((f) => !exclude.split(',').includes(f.id))); setPath(l.path); }).catch(() => setFolders([]));
  }, [open, at, exclude]);
  useEffect(() => { if (open) setAt(null); }, [open]);
  return (
    <FilesSheet open={open} onOpenChange={onOpenChange} title={tx('moveTo')}>
      <div className="mb-2 flex flex-wrap items-center gap-1 text-[13px] text-zinc-400">
        <button type="button" onClick={() => setAt(null)}>{tx('topLevel')}</button>
        {path.map((p) => <span key={p.id} className="flex items-center gap-1"><ChevronRight className="h-3.5 w-3.5" /><button type="button" onClick={() => setAt(p.id)}>{p.name}</button></span>)}
      </div>
      {folders.map((f) => (
        <SheetRow key={f.id} icon={<Folder className="h-[18px] w-[18px]" />} label={f.name} onClick={() => setAt(f.id)} />
      ))}
      <button type="button" data-kit-button="primary" className="mt-4 w-full" onClick={() => onPick(at)}>{tx('moveHere')}</button>
    </FilesSheet>
  );
}

function SpaceSheet({ open, onOpenChange, summary, onOpenFile }: { open: boolean; onOpenChange: (o: boolean) => void; summary: DriveSummary | null; onOpenFile: (f: DriveFile) => void }) {
  const tx = useFilesCopy();
  const [biggest, setBiggest] = useState<DriveFile[]>([]);
  useEffect(() => { if (open) driveApi.biggest().then(setBiggest).catch(() => setBiggest([])); }, [open]);
  const q = summary?.quota;
  return (
    <FilesSheet open={open} onOpenChange={onOpenChange} title={tx('storage')} subtitle={q ? tx('usedOf', { used: formatBytes(q.usedBytes), limit: formatBytes(q.limitBytes) }) : undefined}>
      {q ? (
        <dl className="divide-y text-[14px]" style={HAIRLINE}>
          <DetailRow label={tx('freeSpace')} value={formatBytes(q.baseBytes)} />
          <DetailRow label={tx('badgeSpace')} value={q.badgeBytes ? `+${formatBytes(q.badgeBytes)}` : '—'} />
        </dl>
      ) : null}
      <p className="mt-3 rounded-xl p-3 text-[13px] leading-snug text-zinc-300" style={CHIP}>{tx('morePaid')}</p>
      {biggest.length ? (
        <>
          <h3 className="mb-1 mt-5 text-[13px] font-semibold text-zinc-300">{tx('biggest')}</h3>
          {biggest.map((f) => (
            <button key={f.id} type="button" onClick={() => onOpenFile(f)} className="flex w-full items-center gap-3 border-b py-2.5 text-left" style={HAIRLINE}>
              <FileBadge file={f} size={36} />
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white">{f.name}</span>
              <span className="shrink-0 text-[13px] text-zinc-400">{formatBytes(f.size)}</span>
            </button>
          ))}
        </>
      ) : null}
    </FilesSheet>
  );
}
