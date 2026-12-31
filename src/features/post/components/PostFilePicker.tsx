/** Pick the file for a post: one already in My Files, or a new upload, which lands in My Files too. */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Folder } from 'lucide-react';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import Upload from '@/components/ui/cut-icons/upload';
import { useAuth } from '@/contexts/AuthContext';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { FilesSheet, errorText, useFilesCopy } from '@/components/app/files/MyFilesParts';
import { FileFace } from '@/components/app/post-file/FileFace';
import { driveApi, formatBytes, isProgramFile, queueUploads, subscribeUploads, type DriveFile, type UploadJob } from '@/lib/api/dehub/drive';
import { shownAs, type PostFileDraft } from '@/lib/api/dehub/post-files';

/** Bigger than this, a picture or video already in My Files stays a file: it would have to come down first. */
const FETCH_LIMIT = 200_000_000;

interface Props {
  onClose: () => void;
  onPick: (file: PostFileDraft) => void;
  /** Offered every picture and video first. True when the post shows it, false to go on as a file. */
  onMedia?: (file: File, asFile?: PostFileDraft) => boolean;
  /** Start by uploading this one as a file. */
  first?: File | null;
}

export default function PostFilePicker({ onClose, onPick, onMedia, first }: Props) {
  const { t } = useTranslation();
  const tx = useFilesCopy();
  const { walletAddress } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const query = useDebouncedValue(q.trim(), 250);
  const [folder, setFolder] = useState<{ id: string; name: string }[]>([]);
  const [job, setJob] = useState<UploadJob | null>(null);
  const jobKey = useRef<string | null>(null);
  const here = folder.at(-1)?.id ?? null;
  const { data, isLoading, isLoadingError, refetch } = useQuery({
    queryKey: ['post-file-picker', walletAddress, here, query],
    queryFn: () => driveApi.list({ folderId: query ? null : here, q: query, filter: 'all', sort: 'recent' }),
    staleTime: 10_000,
  });

  const draftOf = (f: DriveFile): PostFileDraft => ({ fileId: f.id, name: f.name, size: f.size, mime: f.mime, kind: f.kind, price: '' });
  const pick = (f: DriveFile) => onPick(draftOf(f));
  const [opening, setOpening] = useState<string | null>(null);
  const pickSaved = async (f: DriveFile) => {
    const type = shownAs(f.name, f.mime);
    if (!onMedia || !type || f.size > FETCH_LIMIT) { pick(f); return; }
    setOpening(f.id);
    try {
      const { url } = await driveApi.download(f.id, true);
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      if (onMedia(new File([await res.blob()], f.name, { type }), draftOf(f))) return;
    } catch {
      // It can't be opened here, so it goes on as a file.
    } finally {
      setOpening(null);
    }
    pick(f);
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => subscribeUploads((jobs) => {
    const mine = jobs.find((j) => j.key === jobKey.current);
    if (!mine) return;
    setJob(mine);
    if (mine.state === 'saved' && mine.file) { jobKey.current = null; pickRef.current(mine.file); }
  }), []);

  const upload = (file: File, asFile = false) => {
    const type = asFile ? null : shownAs(file.name, file.type);
    if (type && onMedia?.(file.type === type ? file : new File([file], file.name, { type }))) return;
    if (isProgramFile(file.name)) { toast.error(t('postFile.noPrograms', { defaultValue: "Program files can't go on a post." })); return; }
    [jobKey.current] = queueUploads([file], here);
  };
  const started = useRef(false);
  useEffect(() => {
    if (!first || started.current) return;
    started.current = true;
    upload(first, true);
    // Once, for the file it was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first]);
  const busy = job && (job.state === 'uploading' || job.state === 'waiting' || job.state === 'offline');
  const failed = job && (job.state === 'failed' || job.state === 'full' || job.state === 'too_big');
  const row = 'flex min-h-[56px] w-full items-center gap-3 rounded-xl px-1 py-2 text-left disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/5';
  const folders = data?.folders ?? [];
  const files = (data?.files ?? []).filter((f) => f.status === 'ready');

  return (
    <FilesSheet
      open
      drawer
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('postFile.pickTitle', { defaultValue: 'Add a file' })}
      subtitle={t('postFile.pickBody', { defaultValue: 'People get it from your post, free or for the price you set.' })}
    >
      <div data-post-file-picker>
        <button type="button" data-kit-button="primary" disabled={!!busy} onClick={() => input.current?.click()} className="w-full tabular-nums">
          <Upload className="h-4 w-4" />
          {busy
            ? t('postFile.uploading', { defaultValue: 'Uploading {{pct}}%', pct: Math.floor(job.progress * 100) })
            : t('postFile.upload', { defaultValue: 'Upload a new file' })}
        </button>
        <input ref={input} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
        <p className="mt-2 min-h-4 truncate text-[12px] leading-4 text-white/70" role="status">
          {failed
            ? job.state === 'full' ? tx('errFull') : job.state === 'too_big' ? t('postFile.tooBig', { defaultValue: 'That file is over 2 GB.' }) : errorText(tx, job.error)
            : busy ? `${job.name} · ${formatBytes(job.size)}` : t('postFile.keeps', { defaultValue: 'It is kept in My Files too.' })}
        </p>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tx('search')}
          aria-label={tx('search')}
          className="mt-3 h-11 w-full rounded-xl px-3 text-[16px] text-white outline-none placeholder:text-white/60"
          style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)', background: 'var(--kit-chip-bg)' }}
        />
        <div className="mt-2 min-h-[224px]">
          {!!folder.length && !query && (
            <button type="button" className={row} onClick={() => setFolder((f) => f.slice(0, -1))}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center text-white"><ChevronLeft className="h-5 w-5" /></span>
              <span className="truncate text-[14px] font-semibold text-white">{folder.at(-1)!.name}</span>
            </button>
          )}
          {folders.map((f) => (
            <button key={f.id} type="button" className={row} onClick={() => { setQ(''); setFolder((at) => [...at, { id: f.id, name: f.name }]); }}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: 'var(--kit-chip-bg)' }}><Folder className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white">{f.name}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-white/60" />
            </button>
          ))}
          {files.map((f) => {
            const program = isProgramFile(f.name);
            return (
              <button key={f.id} type="button" className={row} disabled={program || !!opening} onClick={() => void pickSaved(f)}>
                <FileFace name={f.name} size={f.size} kind={f.kind} note={program ? t('postFile.noPrograms', { defaultValue: "Program files can't go on a post." }) : undefined} />
              </button>
            );
          })}
          {isLoadingError ? (
            <LoadFailed onRetry={refetch} size="drawer" />
          ) : isLoading ? (
            <PageRowsLoading rows={5} noTail label={t("common.loading")} className="px-1 py-2" />
          ) : !folders.length && !files.length ? (
            <p className="py-10 text-center text-[13px] text-white/70">{query ? t('postFile.noMatch', { defaultValue: 'No file by that name' }) : t('postFile.empty', { defaultValue: 'Nothing in here yet' })}</p>
          ) : null}
        </div>
      </div>
    </FilesSheet>
  );
}
