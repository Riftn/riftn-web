import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, X } from 'lucide-react';
import Plus from '@/components/ui/cut-icons/add';
import Trash from '@/components/ui/cut-icons/delete';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { AuthContext } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import {
  MAX_COMPANY,
  MAX_EXPERIENCE,
  MAX_TITLE,
  experienceDates,
  formatMonth,
  readExperience,
  sortExperience,
  type ExperienceEntry,
} from '@/lib/profile-experience';
import { ExperienceLogo } from '@/components/app/profile/ProfileExperience';
import { CoAuthorFace } from '@/components/app/cards/CoAuthorByline';
import { SETTINGS_HEADING_CLASS } from './SettingsRow';
import { AutoSaveStatus } from './AutoSaveStatus';
import { useAutoSave, AUTO_SAVE_TYPING_MS } from '@/hooks/use-auto-save';

type Tag = { address: string; username?: string; displayName?: string; avatarImageUrl?: string };
type Draft = {
  company: string;
  title: string;
  startMonth: string;
  startYear: string;
  current: boolean;
  endMonth: string;
  endYear: string;
  logo: string | null;
  /** A picked file waiting to upload, with its preview. */
  logoFile: File | null;
  logoPreview: string | null;
  tag: Tag | null;
};

const FIELD = 'h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-base text-white placeholder:text-zinc-500 focus:border-white/25 focus:outline-none sm:text-sm';
const pad = (n: number) => String(n).padStart(2, '0');

const draftOf = (entry?: ExperienceEntry | null): Draft => {
  const [sy, sm] = entry?.start.split('-') ?? ['', ''];
  const [ey, em] = entry?.end?.split('-') ?? ['', ''];
  return {
    company: entry?.company ?? '',
    title: entry?.title ?? '',
    startMonth: sm,
    startYear: sy,
    current: entry ? !entry.end : true,
    endMonth: em,
    endYear: ey,
    logo: entry?.logo ?? null,
    logoFile: null,
    logoPreview: null,
    tag: entry?.account ? { address: entry.account, username: entry.accountUsername ?? undefined } : null,
  };
};

/**
 * Settings → Profile → Experience. Where you work or worked: company, title,
 * dates and a logo from your gallery, optionally tagging the company's Riftn
 * account. Shown as a strip of logos under your bio. Saves on its own each
 * time a job is saved or removed (PUT /profile-experience).
 */
export function ProfileExperienceSetting() {
  const { t, i18n } = useTranslation();
  // Not useAuth: the state gallery renders this without an AuthProvider.
  const auth = useContext(AuthContext);
  const user = auth?.user as (Record<string, unknown> & { experience?: unknown }) | null | undefined;
  const patchUser = auth?.patchUser;
  const queryClient = useQueryClient();
  const stored = useMemo(() => readExperience(user?.experience), [user?.experience]);
  const [list, setList] = useState<ExperienceEntry[]>(stored);
  const [editing, setEditing] = useState<{ index: number | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const storedKey = JSON.stringify(stored);

  useEffect(() => {
    setList(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedKey]);

  const persist = async (next: ExperienceEntry[], done?: string): Promise<ExperienceEntry[] | null> => {
    setSaving(true);
    try {
      const { saveExperience } = await import('@/lib/api/dehub/profile-experience');
      const saved = await saveExperience(next);
      setList(saved);
      patchUser?.({ experience: saved } as Parameters<NonNullable<typeof patchUser>>[0]);
      void queryClient.invalidateQueries({ queryKey: ['dehub-profile'] });
      if (done) toast.success(done);
      return saved;
    } catch (error) {
      toast.error((error as Error)?.message || t('experience.failed', { defaultValue: "That didn't save. Try again." }));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const locale = i18n.language || 'en';

  return (
    <div data-setting-anchor="experience">
      <h3 className={SETTINGS_HEADING_CLASS}>{t('experience.title', { defaultValue: 'Experience' })}</h3>
      <p className="-mt-2 mb-4 text-xs text-zinc-500">
        {t('experience.hint', { defaultValue: 'Where you work or worked. The logos show under your bio.' })}
      </p>
      <ExperienceList
        list={list}
        locale={locale}
        disabled={saving}
        onOpen={(index) => setEditing({ index })}
        onRemove={(index) => void persist(list.filter((_, i) => i !== index), t('experience.removed', { defaultValue: 'Job removed' }))}
      />
      {list.length < MAX_EXPERIENCE && (
        <button
          type="button"
          onClick={() => setEditing({ index: null })}
          className={cn(
            'flex h-10 items-center gap-1.5 rounded-full border border-white/10 pl-3 pr-4 text-sm font-medium text-zinc-200 transition-colors [@media(hover:hover)]:hover:bg-white/5 [@media(hover:hover)]:hover:text-white',
            list.length > 0 && 'mt-3',
          )}
        >
          <Plus className="size-4" />
          {t('experience.add', { defaultValue: 'Add experience' })}
        </button>
      )}
      {editing && (
        <ExperienceFormSheet
          initial={editing.index == null ? null : list[editing.index]}
          saving={saving}
          onClose={() => setEditing(null)}
          onRemove={
            editing.index == null
              ? undefined
              : async () => {
                  const ok = await persist(list.filter((_, i) => i !== editing.index), t('experience.removed', { defaultValue: 'Job removed' }));
                  if (ok) setEditing(null);
                }
          }
          onSave={async (entry) => {
            // Saved as you go: a new job becomes a saved one after its first
            // save, so later changes edit it instead of adding it again.
            const next = editing.index == null ? [...list, entry] : list.map((e, i) => (i === editing.index ? entry : e));
            const saved = await persist(sortExperience(next));
            if (!saved) return false;
            const at = saved.findIndex((e) => e.company === entry.company && e.title === entry.title && e.start === entry.start);
            setEditing((cur) => (cur ? { index: at >= 0 ? at : cur.index } : cur));
            return true;
          }}
        />
      )}
    </div>
  );
}

/** The saved jobs, each opening its form. Also rendered on the state gallery. */
export function ExperienceList({
  list,
  locale,
  disabled,
  onOpen,
  onRemove,
}: {
  list: ExperienceEntry[];
  locale: string;
  disabled?: boolean;
  onOpen: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  const { t } = useTranslation();
  if (!list.length) return null;
  return (
    <ul className="space-y-2">
      {list.map((entry, index) => (
        <li key={`${entry.company}-${entry.start}-${index}`} className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onOpen(index)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left transition-colors [@media(hover:hover)]:hover:bg-white/[0.07]"
          >
            <ExperienceLogo logo={entry.logo} company={entry.company} className="h-10 w-10 rounded-[8px]" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-white">{entry.title}</span>
              <span className="truncate text-[13px] text-zinc-300">
                {entry.company}
                {entry.accountUsername ? <span className="text-zinc-400"> · @{entry.accountUsername}</span> : null}
              </span>
              <span className="truncate text-xs text-zinc-400">{experienceDates(entry, t, locale)}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-zinc-500" aria-hidden />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(index)}
            aria-label={`${t('experience.remove', { defaultValue: 'Remove job' })} ${entry.company}`}
            className="flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors [@media(hover:hover)]:hover:bg-white/5 [@media(hover:hover)]:hover:text-red-400"
          >
            <Trash className="size-[18px]" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The add / edit form for one job, in a sheet. */
export function ExperienceFormSheet({
  initial,
  saving,
  onClose,
  onSave,
  onRemove,
  defaultOpen = true,
}: {
  initial: ExperienceEntry | null;
  saving: boolean;
  onClose: () => void;
  /** Resolves false when the save failed. */
  onSave: (entry: ExperienceEntry) => Promise<boolean | void> | boolean | void;
  onRemove?: () => void;
  defaultOpen?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const [draft, setDraft] = useState<Draft>(() => draftOf(initial));
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const locale = i18n.language || 'en';

  useEffect(() => () => {
    if (draft.logoPreview) URL.revokeObjectURL(draft.logoPreview);
  }, [draft.logoPreview]);

  const thisYear = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: thisYear + 2 - 1950 }, (_, i) => String(thisYear + 1 - i)), [thisYear]);
  const months = useMemo(
    () => Array.from({ length: 12 }, (_, i) => ({ value: pad(i + 1), label: formatMonth(`2024-${pad(i + 1)}`, locale).replace(/\s*2024\s*/, '').trim() })),
    [locale],
  );

  // What is missing before this job can save, or null when it is complete.
  const problem = (d: Draft): string | null => {
    if (!d.company.trim()) return t('experience.needCompany', { defaultValue: 'Add the company name' });
    if (!d.title.trim()) return t('experience.needTitle', { defaultValue: 'Add your title' });
    if (!d.startMonth || !d.startYear) return t('experience.needStart', { defaultValue: 'Pick when you started' });
    if (!d.current) {
      if (!d.endMonth || !d.endYear) return t('experience.needEnd', { defaultValue: 'Pick when you finished, or switch on "I work here now"' });
      if (`${d.endYear}-${d.endMonth}` < `${d.startYear}-${d.startMonth}`) return t('experience.endBeforeStart', { defaultValue: 'The end date is before the start date' });
    }
    return null;
  };
  const logoKey = (d: Draft) => (d.logoFile ? `file:${d.logoFile.name}:${d.logoFile.size}:${d.logoFile.lastModified}` : d.logo);
  const keyOfDraft = (d: Draft) =>
    JSON.stringify([d.company.trim(), d.title.trim(), d.startMonth, d.startYear, d.current, d.current ? '' : d.endMonth, d.current ? '' : d.endYear, logoKey(d), d.tag?.username || d.tag?.address || null]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [savedKey, setSavedKey] = useState(() => keyOfDraft(draftOf(initial)));
  const draftKey = keyOfDraft(draft);
  const changed = draftKey !== savedKey;
  const missing = changed ? problem(draft) : null;

  const submit = async (): Promise<boolean> => {
    const d = draftRef.current;
    if (problem(d)) return false;
    const start = `${d.startYear}-${d.startMonth}`;
    const end = d.current ? null : `${d.endYear}-${d.endMonth}`;
    let logo = d.logo;
    if (d.logoFile) {
      setUploading(true);
      try {
        const { uploadExperienceLogo } = await import('@/lib/api/dehub/profile-experience');
        logo = await uploadExperienceLogo(d.logoFile);
        // Uploaded once: later saves reuse the address.
        setDraft((cur) => (cur.logoFile === d.logoFile ? { ...cur, logo, logoFile: null } : cur));
      } catch (error) {
        toast.error((error as Error)?.message || t('experience.logoFailed', { defaultValue: "That logo didn't upload. Try another picture." }));
        return false;
      } finally {
        setUploading(false);
      }
    }
    const ok = await onSave({
      company: d.company.trim(),
      title: d.title.trim(),
      start,
      end,
      logo,
      account: d.tag?.username || d.tag?.address || null,
      accountUsername: d.tag?.username ?? null,
    });
    if (ok === false) return false;
    setSavedKey(keyOfDraft({ ...d, logo, logoFile: null }));
    return true;
  };

  // Typing saves 5 s after the last key; a logo, date, switch or tag at once.
  const pickKey = JSON.stringify([draft.startMonth, draft.startYear, draft.current, draft.endMonth, draft.endYear, logoKey(draft), draft.tag?.address ?? null]);
  const lastPickRef = useRef(pickKey);
  const pickChanged = lastPickRef.current !== pickKey;
  useEffect(() => { lastPickRef.current = pickKey; });
  const autoSave = useAutoSave({
    pendingKey: changed && !missing ? draftKey : null,
    delay: pickChanged ? 0 : AUTO_SAVE_TYPING_MS,
    save: submit,
  });

  const close = () => {
    // Anything still waiting goes now. A job that can't save yet says why.
    if (changed && missing) toast.error(missing);
    else autoSave.flush();
    setOpen(false);
    window.setTimeout(onClose, 220);
  };

  const busy = saving || uploading;
  const logoShown = draft.logoPreview ?? draft.logo;

  return (
    <Drawer open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <DrawerContent column glass hideHandle={false} scrollable className="px-4 pt-1 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <DrawerHeader className="px-1">
          <div className="flex items-center justify-between gap-3">
            <DrawerTitle className="text-left text-white">
              {initial ? t('experience.edit', { defaultValue: 'Edit experience' }) : t('experience.add', { defaultValue: 'Add experience' })}
            </DrawerTitle>
            <AutoSaveStatus status={autoSave.status} onRetry={autoSave.retry} className="h-6" />
          </div>
        </DrawerHeader>
        <div data-experience-form className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <ExperienceLogo logo={logoShown} company={draft.company} className="h-14 w-14 rounded-[10px]" />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" className="h-10 rounded-[10px]" onClick={() => fileRef.current?.click()}>
                {logoShown ? t('experience.changeLogo', { defaultValue: 'Change logo' }) : t('experience.addLogo', { defaultValue: 'Add logo' })}
              </Button>
              {logoShown && (
                <Button type="button" variant="ghost" className="h-10 rounded-[10px] text-zinc-300" onClick={() => set({ logo: null, logoFile: null, logoPreview: null })}>
                  {t('experience.removeLogo', { defaultValue: 'Remove' })}
                </Button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                set({ logoFile: file, logoPreview: URL.createObjectURL(file) });
              }}
            />
          </div>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-white">{t('experience.company', { defaultValue: 'Company' })}</span>
            <input value={draft.company} maxLength={MAX_COMPANY} onChange={(e) => set({ company: e.target.value })} placeholder={t('experience.companyPlaceholder', { defaultValue: 'Company name' })} className={FIELD} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-white">{t('experience.jobTitle', { defaultValue: 'Title' })}</span>
            <input value={draft.title} maxLength={MAX_TITLE} onChange={(e) => set({ title: e.target.value })} placeholder={t('experience.titlePlaceholder', { defaultValue: 'Founder, designer, CEO…' })} className={FIELD} />
          </label>

          <MonthYear
            label={t('experience.start', { defaultValue: 'Started' })}
            month={draft.startMonth}
            year={draft.startYear}
            months={months}
            years={years}
            onChange={(m, y) => set({ startMonth: m, startYear: y })}
          />
          <label className="flex items-center justify-between gap-4">
            <span className="text-sm text-white">{t('experience.current', { defaultValue: 'I work here now' })}</span>
            <Switch checked={draft.current} onCheckedChange={(on) => set({ current: on })} />
          </label>
          {!draft.current && (
            <MonthYear
              label={t('experience.end', { defaultValue: 'Finished' })}
              month={draft.endMonth}
              year={draft.endYear}
              months={months}
              years={years}
              onChange={(m, y) => set({ endMonth: m, endYear: y })}
            />
          )}

          <AccountTagField tag={draft.tag} onChange={(tag) => set({ tag })} />

          {/* One line, always there, so the buttons never move under a thumb. */}
          <p role="status" className={cn('min-h-[18px] text-xs', missing ? 'text-zinc-400' : 'text-transparent')}>
            {missing ?? ' '}
          </p>
          <div className="flex gap-2 pt-1">
            {onRemove && (
              <Button type="button" variant="destructive" className="h-[42px] flex-1 rounded-[10px]" disabled={busy} onClick={onRemove}>
                {t('experience.remove', { defaultValue: 'Remove job' })}
              </Button>
            )}
            <Button type="button" className="h-[42px] flex-1 rounded-[10px]" loading={uploading} onClick={close}>
              {t('autoSave.done', { defaultValue: 'Done' })}
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function MonthYear({
  label,
  month,
  year,
  months,
  years,
  onChange,
}: {
  label: string;
  month: string;
  year: string;
  months: Array<{ value: string; label: string }>;
  years: string[];
  onChange: (month: string, year: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-white">{label}</span>
      <div className="flex gap-2">
        <select aria-label={`${label} ${t('experience.month', { defaultValue: 'Month' })}`} value={month} onChange={(e) => onChange(e.target.value, year)} className={cn(FIELD, 'flex-1')}>
          <option value="">{t('experience.month', { defaultValue: 'Month' })}</option>
          {months.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
        <select aria-label={`${label} ${t('experience.year', { defaultValue: 'Year' })}`} value={year} onChange={(e) => onChange(month, e.target.value)} className={cn(FIELD, 'flex-1')}>
          <option value="">{t('experience.year', { defaultValue: 'Year' })}</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

/** Optional: the company's own Riftn account, found by name. */
function AccountTagField({ tag, onChange }: { tag: Tag | null; onChange: (tag: Tag | null) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Tag[]>([]);

  useEffect(() => {
    const q = query.trim().replace(/^@/, '');
    if (q.length < 2) {
      setResults([]);
      return;
    }
    let live = true;
    const timer = window.setTimeout(async () => {
      try {
        const { searchUsers } = await import('@/lib/api/dehub/users');
        const res = await searchUsers({ q, limit: 6 });
        if (!live) return;
        setResults(
          (res.data || [])
            .map((u) => ({
              address: String(u.address || u.wallet_address || '').toLowerCase(),
              username: u.username || undefined,
              displayName: (u as { displayName?: string }).displayName || undefined,
              avatarImageUrl: (u as { avatarImageUrl?: string }).avatarImageUrl || undefined,
            }))
            .filter((u) => u.address),
        );
      } catch {
        if (live) setResults([]);
      }
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-white">{t('experience.tag', { defaultValue: "Company's Riftn account" })}</span>
      {tag ? (
        <div className="flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] pl-2 pr-1">
          <CoAuthorFace user={tag} className="h-7 w-7" />
          <span className="min-w-0 flex-1 truncate text-sm text-white">@{tag.username || tag.address}</span>
          <button type="button" onClick={() => onChange(null)} aria-label={t('experience.untag', { defaultValue: 'Remove tag' })} className="flex size-9 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:text-white">
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('experience.tagPlaceholder', { defaultValue: 'Optional: search @username' })}
            autoCapitalize="none"
            autoCorrect="off"
            className={FIELD}
          />
          {results.length > 0 && (
            <ul className="mt-2 overflow-hidden rounded-xl border border-white/10">
              {results.map((u, i) => (
                <li key={u.address} className={cn(i > 0 && 'border-t border-white/10')}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(u);
                      setQuery('');
                      setResults([]);
                    }}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left [@media(hover:hover)]:hover:bg-white/[0.05]"
                  >
                    <CoAuthorFace user={u} className="h-8 w-8" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold text-white">{u.displayName || u.username || u.address}</span>
                      {u.username && <span className="truncate text-xs text-zinc-400">@{u.username}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1.5 text-xs text-zinc-500">{t('experience.tagHint', { defaultValue: 'People can tap the logo to open it.' })}</p>
        </>
      )}
    </div>
  );
}
