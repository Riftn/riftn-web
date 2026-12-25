/**
 * The file under a post: what it is, and one button. The price until it is
 * yours, Download after. The server is asked again on every download, so what
 * this row believes never opens anything by itself.
 */
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import Download from '@/components/ui/cut-icons/download';
import { useAuth } from '@/contexts/AuthContext';
import { TokenAmount } from '@/components/app/DhbAmount';
import { formatCount } from '@/lib/format-count';
import { postFileKey, postFilesApi, savePostFile, type PostFile, type PostFileState } from '@/lib/api/dehub/post-files';
import { saveWithCare } from '@/lib/file-safety';
import { useSafetyCopy } from '@/lib/safety-copy';
import { FileFace } from './FileFace';

const BuyFileSheet = lazy(() => import('./BuyFileSheet').then((m) => ({ default: m.BuyFileSheet })));

export function PostFileRow({ tokenId, file, isOwnPost }: { tokenId: string; file: PostFile; isOwnPost?: boolean }) {
  const { t } = useTranslation();
  const tx = useSafetyCopy();
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [buying, setBuying] = useState(false);
  const real = Number(tokenId) > 0;
  const key = postFileKey(tokenId, walletAddress);
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => postFilesApi.state(tokenId),
    enabled: real,
    staleTime: 5 * 60_000,
    refetchInterval: (q) => (q.state.data?.safety?.state === 'checking' ? 15_000 : false),
    retry: false,
  });
  const price = file.price || 0;
  // A preview shows what everyone else will see: the price.
  const owned = data?.owned ?? (!price || (real && !!isOwnPost));
  const blocked = data?.safety?.state === 'blocked';
  const gone = data?.available === false;

  const save = async () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (busy || !real) return;
    setBusy(true);
    try {
      await savePostFile(tokenId);
    } catch (err) {
      const status = (err as { httpStatus?: number })?.httpStatus;
      if (status === 410) queryClient.setQueryData<PostFileState>(key, (old) => old && { ...old, available: false });
      // Not bought after all (another account, say): show the price again.
      else if (status === 402 || status === 423) void queryClient.invalidateQueries({ queryKey: key });
      toast.error(status === 410
        ? t('postFile.gone', { defaultValue: 'No longer available' })
        : status === 423 ? tx('fileBlocked')
        : status === 425 ? tx('fileStillChecking')
        : t('postFile.downloadFailed', { defaultValue: "The download didn't start. Try again." }));
    } finally {
      setBusy(false);
    }
  };

  /** Somebody else's file: say what we know about it first. */
  const download = () => {
    if (data?.mine || isOwnPost) { void save(); return; }
    if (!isAuthenticated) { openLoginModal(); return; }
    if (busy || !real) return;
    saveWithCare({ name: file.name, check: data?.safety ?? null, reportTarget: `post:${tokenId}`, postId: tokenId, save: () => void save() });
  };

  const bought = () => {
    queryClient.setQueryData<PostFileState>(key, { price, mine: false, available: true, ...data, owned: true });
    setBuying(false);
    // The buying sheet leaves first, or the next one closes with it.
    setTimeout(download, 350);
  };

  const note = data?.mine
    ? data.sold ? t('postFile.sold', { defaultValue: '{{n}} sold', n: formatCount(data.sold) }) : undefined
    : blocked ? tx('fileBlocked')
    : gone && owned ? t('postFile.gone', { defaultValue: 'No longer available' }) : undefined;

  return (
    <div
      data-post-file
      className="flex min-h-[64px] items-center gap-3 rounded-xl p-3"
      style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}
      onClick={(e) => e.stopPropagation()}
    >
      <FileFace name={file.name} size={file.size} kind={file.kind} note={note} />
      {blocked && !data?.mine ? (
        <button type="button" data-kit-button="quiet" onClick={download} className="shrink-0 !px-3">{tx('fileWhy')}</button>
      ) : gone && !owned ? (
        <span className="shrink-0 text-[12px] text-white/70">{t('postFile.gone', { defaultValue: 'No longer available' })}</span>
      ) : owned ? (
        <button type="button" data-kit-button="quiet" disabled={busy || gone} onClick={download} aria-label={t('postFile.downloadName', { defaultValue: 'Download {{name}}', name: file.name })} className="shrink-0 !px-3">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {price > 0 && data?.mine ? <TokenAmount amount={price.toLocaleString()} /> : <span className="max-[359px]:hidden">{t('postFile.download', { defaultValue: 'Download' })}</span>}
        </button>
      ) : (
        <button type="button" data-kit-button="primary" onClick={() => { if (real) setBuying(true); }} aria-label={t('postFile.buyName', { defaultValue: 'Buy {{name}}', name: file.name })} className="shrink-0 !px-4 tabular-nums">
          <TokenAmount amount={price.toLocaleString()} />
        </button>
      )}
      {buying && (
        <Suspense fallback={null}>
          <BuyFileSheet tokenId={tokenId} file={file} onClose={() => setBuying(false)} onBought={bought} />
        </Suspense>
      )}
    </div>
  );
}
