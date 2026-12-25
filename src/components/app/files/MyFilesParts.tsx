/**
 * Shared pieces of My Files: the sheet that is a bottom drawer on phones and a
 * dialog on computers, file badges, rows and the share sheet.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Globe, Link2, Lock, Users, Check, Copy, Play } from 'lucide-react';
import { cachedThumb, canThumb, thumbUrl } from './file-thumbs';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import { MY_FILES_COPY, type MyFilesCopyKey } from '@/lib/my-files-copy';
import {
  driveApi,
  driveErrorCode,
  fileBadge,
  isProgramFile,
  shareUrl,
  type DriveFile,
  type DriveShare,
  type DriveShareMode,
  type DriveShareRole,
} from '@/lib/api/dehub/drive';

export function useFilesCopy() {
  const { t } = useTranslation();
  return (key: MyFilesCopyKey, opts?: Record<string, unknown>) =>
    t(`myFiles.${key}`, { defaultValue: MY_FILES_COPY[key], ...opts }) as string;
}

export function errorText(tx: ReturnType<typeof useFilesCopy>, err: unknown): string {
  switch (driveErrorCode(err)) {
    case 'storage_full': return tx('errFull');
    case 'file_not_found': case 'folder_not_found': return tx('errNotFound');
    case 'program_file_no_link': return tx('programNoShare');
    case 'unsafe_file': return tx('errUnsafe');
    case 'password_needs_badge': return tx('errPasswordBadge');
    case 'no_people': return tx('errNoPeople');
    default: return tx('errGeneric');
  }
}

const FRONT = 'z-[2147482400]';

/** Bottom drawer on phones, centred dialog on computers. */
export function FilesSheet({ open, onOpenChange, title, subtitle, drawer = false, front = false, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Always a drawer: opened from the composer, itself a drawer, a dialog would sit behind it. */
  drawer?: boolean;
  /** Asked from anywhere, so it has to sit over viewers and other sheets. */
  front?: boolean;
  children: ReactNode;
}) {
  const phone = useIsTabletOrMobile();
  if (phone || drawer) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent column glass data-files-sheet overlayClassName={front ? FRONT : undefined} className={front ? FRONT : undefined}>
          <DrawerHeader className="px-4 pb-2 text-left">
            <DrawerTitle className="truncate text-[17px] font-semibold text-white">{title}</DrawerTitle>
            {subtitle ? <p className="mt-1 text-[13px] leading-snug text-zinc-400">{subtitle}</p> : null}
          </DrawerHeader>
          <div className="max-h-[72dvh] overflow-y-auto px-4 pb-6">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-files-sheet overlayClassName={front ? FRONT : undefined} className={cn('max-w-[440px]', front && FRONT)}>
        <DialogHeader>
          <DialogTitle className="truncate text-[17px] font-semibold text-white">{title}</DialogTitle>
          {subtitle ? <p className="mt-1 text-[13px] leading-snug text-zinc-400">{subtitle}</p> : null}
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

const BADGE_TONE: Record<string, string> = {
  image: 'text-emerald-300', video: 'text-violet-300', audio: 'text-amber-300', pdf: 'text-rose-300',
  text: 'text-sky-300', archive: 'text-zinc-300', program: 'text-zinc-300', other: 'text-zinc-300',
};

/**
 * The file's type badge. With `thumb`, photos and videos the owner keeps show a
 * small preview instead once the row scrolls near the screen.
 */
export function FileBadge({ file, size = 40, thumb = false }: { file: Pick<DriveFile, 'name' | 'kind'> & Partial<Pick<DriveFile, 'id' | 'size' | 'trashedAt'>>; size?: number; thumb?: boolean }) {
  const thumbable = thumb && canThumb({ id: file.id, kind: file.kind, size: file.size || 0, trashedAt: file.trashedAt || null });
  const [url, setUrl] = useState<string | null>(() => (thumbable && file.id ? cachedThumb(file.id) ?? null : null));
  const [broken, setBroken] = useState(false);
  const [box, setBox] = useState<HTMLSpanElement | null>(null);

  useEffect(() => {
    setBroken(false);
    if (!thumbable || !file.id || !box) { setUrl(null); return; }
    const id = file.id;
    const known = cachedThumb(id);
    if (known !== undefined) { setUrl(known); return; }
    let live = true;
    const load = () => { void thumbUrl(id).then((u) => { if (live) setUrl(u); }); };
    if (typeof IntersectionObserver === 'undefined') { load(); return () => { live = false; }; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
    }, { rootMargin: '200px' });
    io.observe(box);
    return () => { live = false; io.disconnect(); };
  }, [thumbable, file.id, box]);

  const showThumb = thumbable && !!url && !broken;
  return (
    <span
      ref={setBox}
      data-file-badge
      data-file-thumb={showThumb ? file.kind : undefined}
      className={cn('relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg text-[10px] font-bold tracking-wide', BADGE_TONE[file.kind] || BADGE_TONE.other)}
      style={{ width: size, height: size, background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}
    >
      {showThumb && file.kind === 'image' ? (
        <img src={url!} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />
      ) : showThumb && file.kind === 'video' ? (
        <>
          <video src={`${url}#t=0.5`} preload="metadata" muted playsInline disablePictureInPicture onError={() => setBroken(true)} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
          <span data-media-icon className="absolute inset-0 flex items-center justify-center">
            <Play className="h-[38%] w-[38%] fill-white text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
          </span>
        </>
      ) : fileBadge(file.name)}
    </span>
  );
}

export function useWhen() {
  const tx = useFilesCopy();
  const { i18n } = useTranslation();
  return (iso: string | null | undefined) => {
    if (!iso) return '';
    const d = new Date(iso);
    const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
    const sameDay = new Date().toDateString() === d.toDateString();
    if (sameDay) return tx('today');
    if (days <= 1) return tx('yesterday');
    if (days < 7) return d.toLocaleDateString(i18n.language, { weekday: 'short' });
    return d.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' });
  };
}

export function relativeChecked(iso: string | null | undefined, tx: ReturnType<typeof useFilesCopy>): string {
  if (!iso) return tx('checkedNever');
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 24) return tx('checkedToday');
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const shortCount = (n: number) => formatCount(n);

type ModeChoice = 'none' | DriveShareMode;

/** Who can open + what they can do + when the link stops. */
export function ShareSheet({ open, onOpenChange, target, onChanged }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: { kind: 'file' | 'folder'; id: string; name: string } | null;
  onChanged?: () => void;
}) {
  const tx = useFilesCopy();
  const [shares, setShares] = useState<DriveShare[]>([]);
  const [mode, setMode] = useState<ModeChoice>('none');
  const [role, setRole] = useState<DriveShareRole>('download');
  const [expires, setExpires] = useState('never');
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [people, setPeople] = useState('');
  const [busy, setBusy] = useState(false);
  const program = !!target && target.kind === 'file' && isProgramFile(target.name);

  useEffect(() => {
    if (!open || !target) return;
    setMode('none'); setPassword(''); setUsePassword(false); setPeople(''); setExpires('never'); setRole('download');
    if (target.kind === 'file') {
      driveApi.info(target.id).then((info) => {
        setShares(info.shares);
        const s = info.shares[0];
        if (s) { setMode(s.mode); setRole(s.role); }
      }).catch(() => setShares([]));
    } else {
      setShares([]);
    }
  }, [open, target]);

  const current = useMemo(() => shares.find((s) => s.mode === mode) || null, [shares, mode]);

  if (!target) return null;

  const modes: { id: ModeChoice; icon: ReactNode; label: string; hint: string; disabled?: boolean }[] = [
    { id: 'none', icon: <Lock className="h-[18px] w-[18px]" />, label: tx('modeOnlyMe'), hint: tx('modeOnlyMeHint') },
    { id: 'link', icon: <Link2 className="h-[18px] w-[18px]" />, label: tx('modeLink'), hint: tx('modeLinkHint'), disabled: program },
    { id: 'people', icon: <Users className="h-[18px] w-[18px]" />, label: tx('modePeople'), hint: tx('modePeopleHint'), disabled: program },
    { id: 'public', icon: <Globe className="h-[18px] w-[18px]" />, label: tx('modePublic'), hint: tx('modePublicHint'), disabled: program },
  ];

  const copy = async (slug: string) => {
    try { await navigator.clipboard.writeText(shareUrl(slug)); toast.success(tx('linkCopied')); } catch { toast(shareUrl(slug)); }
  };

  const apply = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (mode === 'none') {
        for (const s of shares) await driveApi.deleteShare(s.id);
        setShares([]);
        toast.success(tx('sharingStopped'));
        onChanged?.();
        onOpenChange(false);
        return;
      }
      if (current) {
        const updated = await driveApi.updateShare(current.id, { role, expires: expires === 'keep' ? undefined : expires, people: mode === 'people' ? people.split(/[\s,]+/).filter(Boolean) : undefined });
        await copy(updated.slug);
      } else {
        const created = await driveApi.createShare({
          ...(target.kind === 'file' ? { fileId: target.id } : { folderId: target.id }),
          mode,
          role,
          expires,
          password: usePassword && password ? password : undefined,
          people: mode === 'people' ? people.split(/[\s,]+/).filter(Boolean) : undefined,
        });
        setShares((s) => [...s, created]);
        await copy(created.slug);
      }
      onChanged?.();
    } catch (err) {
      toast.error(errorText(tx, err));
    } finally {
      setBusy(false);
    }
  };

  const roles: { id: DriveShareRole; label: string }[] = [
    { id: 'view', label: tx('roleView') },
    { id: 'download', label: tx('roleDownload') },
    ...(target.kind === 'folder' && mode === 'people' ? [{ id: 'add' as const, label: tx('roleAdd') }] : []),
  ];

  return (
    <FilesSheet open={open} onOpenChange={onOpenChange} title={tx('shareTitle', { name: target.name })} subtitle={tx('shareBody')}>
      <div data-share-modes className="divide-y" style={{ borderColor: 'var(--kit-hairline)' }}>
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={m.disabled}
            onClick={() => setMode(m.id)}
            data-share-mode={m.id}
            data-selected={mode === m.id ? 'true' : undefined}
            className="flex w-full items-center gap-3 py-3 text-left disabled:opacity-45"
            style={{ borderColor: 'var(--kit-hairline)' }}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white" style={{ background: 'var(--kit-chip-bg)' }}>{m.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-white">{m.label}</span>
              <span className="block text-[13px] text-zinc-400">{m.hint}</span>
            </span>
            <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', mode === m.id ? 'border-transparent bg-white text-black' : 'border-white/30')} data-keep-white={mode === m.id ? '' : undefined}>
              {mode === m.id ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
            </span>
          </button>
        ))}
      </div>
      {program ? <p className="mt-2 text-[12.5px] leading-snug text-zinc-400">{tx('programNoShare')}</p> : null}
      {current?.paused && current.pausedReason === 'report' ? <p className="mt-2 text-[12.5px] leading-snug text-amber-300">{tx('linkPausedReport')}</p> : null}

      {mode === 'people' ? (
        <input
          value={people}
          onChange={(e) => setPeople(e.target.value)}
          placeholder={current ? current.people.length + ' ·' : tx('peoplePlaceholder')}
          className="mt-3 h-11 w-full rounded-[10px] bg-transparent px-3 text-[16px] text-white outline-none placeholder:text-zinc-500"
          style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)', background: 'var(--kit-chip-bg)' }}
          autoCapitalize="off"
          autoCorrect="off"
        />
      ) : null}

      {mode !== 'none' ? (
        <>
          <p className="mb-2 mt-4 text-[13px] font-semibold text-zinc-300">{tx('linkCan')}</p>
          <div className="grid gap-1 rounded-[10px] p-1" style={{ gridTemplateColumns: `repeat(${roles.length}, 1fr)`, background: 'var(--kit-chip-bg)' }}>
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                data-selected={role === r.id ? 'true' : undefined}
                className={cn('h-9 rounded-lg text-[13px] font-semibold transition-colors', role === r.id ? 'bg-white text-black' : 'text-zinc-300')}
                data-keep-white={role === r.id ? '' : undefined}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-[15px] font-semibold text-white">{tx('linkStops')}</span>
            <select
              value={expires}
              onChange={(e) => setExpires(e.target.value)}
              className="h-9 rounded-lg bg-transparent px-2 text-[14px] text-white outline-none"
              style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)', background: 'var(--kit-chip-bg)' }}
            >
              <option value="never">{tx('expNever')}</option>
              <option value="1d">{tx('exp1d')}</option>
              <option value="7d">{tx('exp7d')}</option>
              <option value="30d">{tx('exp30d')}</option>
            </select>
          </div>
          {!current ? (
            <div className="mt-4">
              <label className="flex items-center justify-between gap-3">
                <span>
                  <span className="block text-[15px] font-semibold text-white">{tx('password')}</span>
                  <span className="block text-[13px] text-zinc-400">{tx('passwordHint')}</span>
                </span>
                <Switch checked={usePassword} onCheckedChange={setUsePassword} />
              </label>
              {usePassword ? (
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tx('passwordPlaceholder')}
                  className="mt-2 h-11 w-full rounded-[10px] px-3 text-[16px] text-white outline-none placeholder:text-zinc-500"
                  style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)', background: 'var(--kit-chip-bg)' }}
                />
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      <button type="button" data-kit-button="primary" onClick={apply} disabled={busy} className="mt-5 flex w-full items-center justify-center gap-2">
        {mode === 'none' ? (shares.length ? tx('stopSharing') : tx('done')) : (<><Copy className="h-4 w-4" />{tx('copyLink')}</>)}
      </button>
    </FilesSheet>
  );
}
