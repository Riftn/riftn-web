/**
 * riftn.com/f/<slug>: a My Files share link. Works signed out.
 *
 * Shows the file (or folder) with a preview where it can, Download when the
 * owner allows it, Report, and a way into My Files. Private links are
 * noindex; only "Public on my profile" links may be indexed.
 */
import { cn } from '@/lib/utils';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronRight, Download, Flag, Folder, Lock } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useAuth } from '@/contexts/AuthContext';
import { driveErrorCode, formatBytes, resolveShare, driveApi, type ResolvedShare } from '@/lib/api/dehub/drive';
import { FileBadge, FilesSheet, useFilesCopy } from '@/components/app/files/MyFilesParts';

const OG_IMAGE = 'https://riftn.com/og/files.jpg';
const CHIP = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' } as const;

type Problem = 'password' | 'wrong_password' | 'expired' | 'paused' | 'gone' | 'not_found' | 'sign_in' | 'not_for_you' | 'error';

const PROBLEM_FOR: Record<string, Problem> = {
  password_needed: 'password',
  wrong_password: 'wrong_password',
  link_expired: 'expired',
  link_paused: 'paused',
  file_gone: 'gone',
  link_not_found: 'not_found',
  sign_in: 'sign_in',
  not_shared_with_you: 'not_for_you',
};

export default function FileSharePage() {
  const tx = useFilesCopy();
  const { slug = '' } = useParams();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [data, setData] = useState<ResolvedShare | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [password, setPassword] = useState('');
  const [folderAt, setFolderAt] = useState<string | undefined>(undefined);
  const [reportOpen, setReportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (pw?: string) => {
    try {
      const res = await resolveShare(slug, pw, folderAt);
      setData(res);
      setProblem(null);
    } catch (err) {
      setProblem(PROBLEM_FOR[driveErrorCode(err)] || 'error');
    }
  }, [slug, folderAt]);

  useEffect(() => { void load(password || undefined); }, [load, isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async (fileId?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { url, name } = await driveApi.shareDownload(slug, fileId, password || undefined);
      const a = document.createElement('a');
      a.href = url; a.rel = 'noopener'; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (err) {
      const code = driveErrorCode(err);
      toast.error(code === 'view_only' ? tx('linkViewOnly') : tx('errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const ownerName = data?.owner ? (data.owner.displayName || `@${data.owner.username}`) : '';
  const title = data?.file?.name || data?.folder?.name || tx('linkTitle');
  const canDownload = data && (data.share.role !== 'view' || data.share.isOwner);
  const url = `https://riftn.com/f/${slug}`;

  const problemText: Record<Problem, string> = {
    password: tx('linkNeedsPassword'),
    wrong_password: tx('linkWrongPassword'),
    expired: tx('linkExpired'),
    paused: tx('linkPaused'),
    gone: tx('linkGone'),
    not_found: tx('linkNotFound'),
    sign_in: tx('linkSignIn'),
    not_for_you: tx('linkNotForYou'),
    error: tx('errGeneric'),
  };

  const mediaPreview = !!data?.preview && (data.file?.kind === 'image' || data.file?.kind === 'video');

  return (
    <div className="min-h-screen" data-file-share-page>
      <SEOHead
        title={`${title} | Riftn`}
        description={data ? `${tx('linkFrom', { name: ownerName })}${data.file ? ` · ${formatBytes(data.file.size)}` : ''}` : tx('metaDescription')}
        url={url}
        image={OG_IMAGE}
        noindex={!data?.share.indexable}
      />
      <PageIsland back backFallback="/app" icon="files" title={tx('linkTitle')} className="mx-auto max-w-2xl" />
      <PageBody measure className="mx-auto px-3">
        {problem ? (
          problem === 'password' || problem === 'wrong_password' ? (
            <PageEmpty
              icon={<Lock className="h-10 w-10 text-white" />}
              title={problemText[problem]}
              action={
                <form className="flex w-64 flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void load(password); }}>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tx('passwordPlaceholder')} className="h-11 rounded-[10px] px-3 text-[16px] text-white outline-none placeholder:text-zinc-500" style={CHIP} autoFocus />
                  <button type="submit" data-kit-button="primary" disabled={!password}>{tx('linkOpen')}</button>
                </form>
              }
            />
          ) : (
            <PageEmpty
              icon="files"
              title={problemText[problem]}
              action={problem === 'sign_in'
                ? <button type="button" data-kit-button="primary" onClick={() => openLoginModal({ intent: 'login', path: `/f/${slug}` })}>{tx('signIn')}</button>
                : <Link to="/app/files" data-kit-button="quiet">{tx('tryMyFiles')}</Link>}
            />
          )
        ) : !data ? (
          <div className="mt-6 h-[320px] rounded-xl" style={CHIP} aria-hidden />
        ) : (
          <>
            {data.file ? (
              <div data-share-file>
                {/* Photos and videos show at their own shape (up to most of the
                    screen) instead of a fixed 4:3 box with empty sides. */}
                <div className={cn('mt-2 flex w-full items-center justify-center overflow-hidden rounded-xl', mediaPreview ? 'max-h-[70dvh]' : 'aspect-[4/3]')} style={mediaPreview ? undefined : CHIP}>
                  {data.preview && data.file.kind === 'image' ? <img src={data.preview} alt={data.file.name} className="max-h-[70dvh] w-auto max-w-full rounded-xl object-contain" />
                    : data.preview && data.file.kind === 'video' ? <video src={data.preview} controls playsInline className="max-h-[70dvh] w-auto max-w-full rounded-xl object-contain" />
                    : data.preview && data.file.kind === 'audio' ? <audio src={data.preview} controls className="w-[90%]" />
                    : data.preview && data.file.kind === 'pdf' ? <iframe title={data.file.name} src={data.preview} className="h-full w-full bg-white" />
                    : <FileBadge file={data.file} size={72} />}
                </div>
                <h1 className="mt-4 break-words text-[20px] font-bold leading-tight text-white">{shownFileName(data.file.name)}</h1>
                <p className="mt-1 text-[13px] text-zinc-400">{formatBytes(data.file.size)}{ownerName ? ` · ${tx('linkFrom', { name: ownerName })}` : ''}</p>
              </div>
            ) : (
              <div data-share-folder>
                <div className="mt-2 flex items-center gap-3">
                  <ThemedIcon icon="files" alt="" className="h-12 w-12 object-contain" />
                  <div className="min-w-0">
                    <h1 className="truncate text-[20px] font-bold text-white">{data.folder?.name}</h1>
                    {ownerName ? <p className="text-[13px] text-zinc-400">{tx('linkFrom', { name: ownerName })}</p> : null}
                  </div>
                </div>
                {folderAt ? <button type="button" onClick={() => setFolderAt(undefined)} className="mt-3 text-[13px] text-zinc-400">{data.folder?.name}</button> : null}
                <ul className="mt-3 divide-y" style={{ borderColor: 'var(--kit-hairline)' }}>
                  {(data.folders || []).map((f) => (
                    <li key={f.id} style={{ borderColor: 'var(--kit-hairline)' }}>
                      <button type="button" onClick={() => setFolderAt(f.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg text-white" style={CHIP}><Folder className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">{f.name}</span>
                        <ChevronRight className="h-4 w-4 text-zinc-500" />
                      </button>
                    </li>
                  ))}
                  {(data.files || []).map((f) => (
                    <li key={f.id} className="flex items-center gap-3 py-2.5" style={{ borderColor: 'var(--kit-hairline)' }}>
                      <FileBadge file={f} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-white">{f.name}</span>
                        <span className="text-[12.5px] text-zinc-400">{formatBytes(f.size)}</span>
                      </span>
                      {canDownload ? (
                        <button type="button" aria-label={tx('download')} title={tx('download')} onClick={() => download(f.id)} className="flex h-10 w-10 items-center justify-center rounded-lg text-white" style={CHIP}><Download className="h-4 w-4" /></button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex gap-2">
              {data.file && canDownload ? (
                <button type="button" data-kit-button="primary" className="flex flex-1 items-center justify-center gap-2" disabled={busy} onClick={() => download()}><Download className="h-4 w-4" />{tx('download')}</button>
              ) : data.file ? <p className="flex-1 text-[13px] text-zinc-400">{tx('linkViewOnly')}</p> : null}
              {!data.share.isOwner ? (
                <button type="button" data-kit-button="quiet" className="flex items-center justify-center gap-2" onClick={() => setReportOpen(true)}><Flag className="h-4 w-4" />{tx('report')}</button>
              ) : null}
            </div>

            <Link to="/app/files" className="mt-8 flex items-center gap-3 rounded-xl p-3" style={CHIP} data-share-promo>
              <ThemedIcon icon="files" alt="" className="h-9 w-9 shrink-0 object-contain" />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-white">{tx('getRiftn')}</span>
                <span className="block text-[12.5px] text-zinc-400">{tx('emptyFoot')}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-zinc-500" />
            </Link>
          </>
        )}
      </PageBody>
      <ReportSheet open={reportOpen} onOpenChange={setReportOpen} slug={slug} />
    </div>
  );
}

function ReportSheet({ open, onOpenChange, slug }: { open: boolean; onOpenChange: (o: boolean) => void; slug: string }) {
  const tx = useFilesCopy();
  const [reason, setReason] = useState('illegal');
  const [info, setInfo] = useState('');
  const reasons: [string, string][] = [
    ['illegal', tx('reasonIllegal')],
    ['child_abuse', tx('reasonChild')],
    ['sexual_content', tx('reasonSexual')],
    ['malware', tx('reasonMalware')],
    ['copyright', tx('reasonCopyright')],
    ['spam', tx('reasonSpam')],
    ['other', tx('reasonOther')],
  ];
  return (
    <FilesSheet open={open} onOpenChange={onOpenChange} title={tx('reportTitle')} subtitle={tx('reportBody')}>
      <div className="flex flex-wrap gap-2">
        {reasons.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setReason(id)} data-selected={reason === id ? 'true' : undefined} className={reason === id ? 'h-9 rounded-[10px] bg-white px-3 text-[13px] font-semibold text-black' : 'h-9 rounded-[10px] px-3 text-[13px] font-semibold text-zinc-300'} data-keep-white={reason === id ? '' : undefined} style={reason === id ? undefined : CHIP}>{label}</button>
        ))}
      </div>
      <textarea value={info} onChange={(e) => setInfo(e.target.value)} maxLength={500} placeholder={tx('tellUsMore')} className="mt-3 h-24 w-full resize-none rounded-[10px] p-3 text-[16px] text-white outline-none placeholder:text-zinc-500" style={CHIP} />
      <button type="button" data-kit-button="primary" className="mt-4 w-full" onClick={async () => {
        try { await driveApi.report(slug, reason, info); toast.success(tx('reportSent')); onOpenChange(false); } catch { toast.error(tx('errGeneric')); }
      }}>{tx('reportSend')}</button>
    </FilesSheet>
  );
}

/** "photo.JPG.jpg" reads as "photo.JPG": a repeated extension is dropped. */
function shownFileName(name: string): string {
  const m = /^(.*)\.([A-Za-z0-9]{1,6})\.([A-Za-z0-9]{1,6})$/.exec(name);
  return m && m[2].toLowerCase() === m[3].toLowerCase() ? `${m[1]}.${m[2]}` : name;
}
