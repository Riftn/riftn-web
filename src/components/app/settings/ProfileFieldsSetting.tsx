import { Fragment, cloneElement, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Check, ChevronDown, ListPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import Plus from '@/components/ui/cut-icons/add';
import Trash from '@/components/ui/cut-icons/delete';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import { AuthContext } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import type { ProfileField } from '@/lib/api/dehub/profile-fields';
import {
  fieldLink,
  isLinkPreset,
  normalizeFieldValue,
  editableFieldValue,
  presetById,
  presetOf,
  type ProfileFieldPresetId,
} from '@/lib/profile-field-presets';
import { PROFILE_FIELD_ICONS } from '@/components/app/profile/profileFieldIcons';
import { SettingsButton, SettingsRow } from './SettingsRow';
import { AutoSaveStatus } from './AutoSaveStatus';
import { useAutoSave, AUTO_SAVE_TYPING_MS } from '@/hooks/use-auto-save';

export const MAX_PROFILE_FIELDS = 4;

/**
 * The kinds offered when adding or changing a field. Older saved fields of
 * another kind (Blog, Pronouns, …) still load and save as they are.
 */
const PICKER_PRESETS: ProfileFieldPresetId[] = ['website', 'location', 'shop', 'cashapp', 'custom'];

export type FieldRow = { key: number; preset: ProfileFieldPresetId; name: string; value: string; verifiedAt?: string | null };

let nextKey = 1;
const rowOf = (field: ProfileField): FieldRow => {
  const preset = presetOf(field.name);
  return {
    key: nextKey++,
    preset,
    name: preset === 'custom' ? field.name || '' : presetById(preset)!.name,
    // Shown without https://, which is put back on save.
    value: editableFieldValue(preset, field.value),
    verifiedAt: field.verifiedAt ?? null,
  };
};

/** What a row saves as, or null when the row is empty and so removed. */
export function rowToField(row: FieldRow): { name: string; value: string } | null {
  const value = normalizeFieldValue(row.preset, row.value);
  if (!value) return null;
  return { name: row.preset === 'custom' ? row.name.trim() : presetById(row.preset)!.name, value };
}

const keyOf = (fields: Array<{ name: string; value: string } | null>) =>
  JSON.stringify(fields.filter(Boolean).map((f) => [f!.name.trim(), f!.value.trim()]));

/**
 * Settings → Profile → Profile fields. Up to four lines on the profile, each
 * picked from a list (Website, Pronouns, …) or given a custom label. Website
 * and the other link kinds show with the profile's social links as an icon.
 * Saved on their own (PUT /profile-fields), because saving is also when the
 * server checks each link for a rel="me" back to this profile.
 */
export function ProfileFieldsSetting() {
  const { t } = useTranslation();
  // Not useAuth: the state gallery renders this without an AuthProvider.
  const auth = useContext(AuthContext);
  const user = auth?.user as (Record<string, unknown> & { profileFields?: ProfileField[]; username?: string; address?: string }) | null | undefined;
  const patchUser = auth?.patchUser;
  const queryClient = useQueryClient();
  const stored: ProfileField[] = Array.isArray(user?.profileFields) ? user.profileFields : [];
  const storedKey = JSON.stringify(stored);
  const [rows, setRows] = useState<FieldRow[]>(() => stored.slice(0, MAX_PROFILE_FIELDS).map(rowOf));
  // Set when the rows were changed here and not yet matched by a save, so a
  // fresh copy of the account (after any save) never wipes what is typed.
  const touchedRef = useRef(false);

  // Pick up the stored fields once the account has loaded (or after a save).
  useEffect(() => {
    setRows((prev) =>
      !touchedRef.current || keyOf(prev.map(rowToField)) === keyOf(stored)
        ? stored.slice(0, MAX_PROFILE_FIELDS).map(rowOf)
        : prev,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedKey]);

  const rowsKey = keyOf(rows.map(rowToField));
  const rowsKeyRef = useRef(rowsKey);
  rowsKeyRef.current = rowsKey;
  const dirty = rowsKey !== keyOf(stored);
  // A custom row needs its label before it can go; it shows the hint inline.
  const missingLabel = rows.some((r) => r.preset === 'custom' && r.value.trim() && !r.name.trim());
  const username = String(user?.username || user?.address || '').replace(/^@/, '');

  // Saves on its own, 5 s after the last change. The server checks each link
  // for its rel="me" on save, so the tick follows once it has gone.
  const autoSave = useAutoSave({
    pendingKey: dirty && !missingLabel ? rowsKey : null,
    delay: AUTO_SAVE_TYPING_MS,
    save: async () => {
      const sent = rowsKey;
      try {
        const { saveProfileFields } = await import('@/lib/api/dehub/profile-fields');
        const saved = await saveProfileFields(rows.map(rowToField).filter((f): f is { name: string; value: string } => !!f));
        if (rowsKeyRef.current === sent) {
          touchedRef.current = false;
          setRows(saved.map(rowOf));
        }
        patchUser?.({ profileFields: saved } as Parameters<NonNullable<typeof patchUser>>[0]);
        // The profile page reads its own copy of the account; refresh it so the
        // change (or the removal) shows there straight away.
        void queryClient.invalidateQueries({ queryKey: ['dehub-profile'] });
        return true;
      } catch (error) {
        toast.error((error as Error)?.message || t('profileFields.failed'));
        return false;
      }
    },
  });

  return (
    <div data-setting-anchor="profile-fields">
      <ProfileFieldsEditor
        rows={rows}
        onChange={(next) => {
          touchedRef.current = true;
          setRows(next);
        }}
        username={username}
        header={(add) => (
          <SettingsRow
            icon={<ListPlus />}
            title={t('profileFields.title')}
            // The save state takes the button's place while there is one to show.
            action={autoSave.status === 'idle' ? add : <AutoSaveStatus status={autoSave.status} onRetry={autoSave.retry} />}
          />
        )}
      />
      {missingLabel && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {t('profileFields.needsLabel', 'Give each custom field a label')}
        </p>
      )}

    </div>
  );
}

/** The rows and the add button, without the account: also rendered on the state gallery. */
export function ProfileFieldsEditor({
  rows,
  onChange,
  username,
  header,
}: {
  rows: FieldRow[];
  onChange: (next: FieldRow[] | ((prev: FieldRow[]) => FieldRow[])) => void;
  username: string;
  /** Draws the row above the list, with the add button in it. */
  header?: (add: ReactElement | null) => ReactNode;
}) {
  const { t } = useTranslation();
  const focusKey = useRef<number | null>(null);
  const inputs = useRef(new Map<number, HTMLInputElement>());

  useEffect(() => {
    if (focusKey.current == null) return;
    inputs.current.get(focusKey.current)?.focus();
    focusKey.current = null;
  });

  const add = (preset: ProfileFieldPresetId) =>
    onChange((prev) => {
      if (prev.length >= MAX_PROFILE_FIELDS) return prev;
      const key = nextKey++;
      focusKey.current = key;
      return [...prev, { key, preset, name: preset === 'custom' ? '' : presetById(preset)!.name, value: '', verifiedAt: null }];
    });

  const patch = (key: number, next: Partial<FieldRow>) =>
    onChange((prev) => prev.map((row) => (row.key === key ? { ...row, ...next, verifiedAt: null } : row)));

  const remove = (key: number) => onChange((prev) => prev.filter((row) => row.key !== key));

  const [hintOpen, setHintOpen] = useState(false);
  const showHint = rows.some((r) => r.preset !== 'cashapp' && !r.verifiedAt && fieldLink(normalizeFieldValue(r.preset, r.value)));
  // A <link> draws nothing on the page; the server takes an <a> as well.
  const snippet = `<link rel="me" href="https://riftn.com/${username}">`;

  const addButton = rows.length < MAX_PROFILE_FIELDS ? (
    <PresetChooser
      onPick={add}
      trigger={
        <SettingsButton className={cn(!header && rows.length > 0 && 'mt-3')}>
          <Plus className="size-4" />
          {t('profileFields.add')}
        </SettingsButton>
      }
    />
  ) : null;

  return (
    <div>
      {header?.(addButton)}
      {rows.length > 0 && (
        <ul className={cn('space-y-2', header && 'mt-3')}>
          {rows.map((row, index) => (
            <li key={row.key} className="flex items-center gap-2">
              <div className="flex h-11 min-w-0 flex-1 items-center rounded-xl border border-white/10 bg-white/[0.04] transition-colors">
                <PresetPicker
                  value={row.preset}
                  onPick={(preset) =>
                    patch(row.key, { preset, name: preset === 'custom' ? '' : presetById(preset)!.name })
                  }
                  compact={row.preset === 'custom'}
                  index={index}
                />
                {row.preset === 'custom' && (
                  <input
                    value={row.name}
                    onChange={(e) => patch(row.key, { name: e.target.value.slice(0, 30) })}
                    placeholder={t('profileFields.label')}
                    aria-label={`${t('profileFields.label')} ${index + 1}`}
                    maxLength={30}
                    className="h-full w-24 min-w-0 shrink-0 bg-transparent text-sm font-medium text-white placeholder:text-zinc-500 focus:outline-none sm:w-32"
                  />
                )}
                <span aria-hidden className="h-5 w-px shrink-0 bg-white/10" />
                <input
                  ref={(node) => {
                    if (node) inputs.current.set(row.key, node);
                    else inputs.current.delete(row.key);
                  }}
                  value={row.value}
                  onChange={(e) => patch(row.key, { value: e.target.value.slice(0, 200) })}
                  placeholder={placeholderFor(t, row.preset)}
                  aria-label={`${t('profileFields.content')} ${index + 1}`}
                  maxLength={200}
                  inputMode={isLinkPreset(row.preset) ? 'url' : undefined}
                  autoCapitalize={isLinkPreset(row.preset) ? 'none' : undefined}
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                {row.verifiedAt && (
                  <span title={t('profileFields.verified')} className="mr-3 shrink-0">
                    <BadgeCheck className="size-4 text-emerald-400" aria-label={t('profileFields.verified')} />
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => remove(row.key)}
                aria-label={`${t('profileFields.remove')} ${index + 1}`}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-white/5 hover:text-red-400 focus-visible:text-red-400"
              >
                <Trash className="size-[18px]" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {header ? null : addButton}
      {/* Any link saves and opens as it is. The check mark is an extra, so its steps wait for a tap. */}
      {showHint && !hintOpen && (
        <button type="button" onClick={() => setHintOpen(true)} className="mt-1 flex min-h-11 items-center gap-1.5 text-xs text-zinc-400 hover:text-white">
          <BadgeCheck className="size-4" aria-hidden />
          {t('profileFields.getCheck')}
        </button>
      )}
      {showHint && hintOpen && <p className="mt-3 break-all text-xs text-zinc-500">{t('profileFields.verifyHint', { snippet })}</p>}
    </div>
  );
}

function placeholderFor(t: (k: string, d: string) => string, preset: ProfileFieldPresetId): string {
  if (preset === 'cashapp') return t('profileFields.placeholderCashtag', '$cashtag');
  if (isLinkPreset(preset)) return t('profileFields.placeholderLink', 'yoursite.com');
  if (preset === 'pronouns') return t('profileFields.placeholderPronouns', 'they/them');
  if (preset === 'location') return t('profileFields.placeholderLocation', 'City, country');
  return t('profileFields.content', 'Content');
}

function PresetPicker({
  value,
  onPick,
  compact,
  index,
}: {
  value: ProfileFieldPresetId;
  onPick: (id: ProfileFieldPresetId) => void;
  compact: boolean;
  index: number;
}) {
  const { t } = useTranslation();
  const Icon = PROFILE_FIELD_ICONS[value];
  const label = t(`profileFields.presets.${value}`, presetById(value)?.name ?? 'Custom');
  return (
    <PresetChooser
      onPick={onPick}
      selected={value}
      trigger={
        <button
          type="button"
          aria-label={`${t('profileFields.type', 'Field type')} ${index + 1}: ${label}`}
          className="flex h-full shrink-0 items-center gap-1.5 rounded-l-xl pl-3 pr-2 text-sm font-medium text-zinc-200 transition-colors hover:text-white"
        >
          <Icon className="size-4 shrink-0" />
          {!compact && <span className="max-w-[6.5rem] truncate">{label}</span>}
          <ChevronDown className="size-3.5 shrink-0 text-zinc-500" />
        </button>
      }
    />
  );
}

const presetLabel = (t: (k: string, d: string) => string, id: ProfileFieldPresetId) =>
  id === 'custom'
    ? t('profileFields.presets.customOption', 'Custom label')
    : t(`profileFields.presets.${id}`, presetById(id)!.name);

/** A dropdown on desktop, a bottom sheet on mobile, like the app's other menus. */
function PresetChooser({
  trigger,
  onPick,
  selected,
}: {
  trigger: ReactElement<{ onClick?: () => void }>;
  onPick: (id: ProfileFieldPresetId) => void;
  selected?: ProfileFieldPresetId;
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  if (!isMobile) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <PresetMenu onPick={onPick} selected={selected} />
      </DropdownMenu>
    );
  }

  return (
    <>
      {cloneElement(trigger, { onClick: () => setOpen(true) })}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column glass className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader>
            <DrawerTitle>{t('profileFields.type', 'Field type')}</DrawerTitle>
          </DrawerHeader>
          <div className="p-2">
            {PICKER_PRESETS.map((id) => {
              const Icon = PROFILE_FIELD_ICONS[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onPick(id);
                  }}
                  className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-zinc-200 transition-colors hover:bg-white/5 active:bg-white/10"
                >
                  <Icon className="size-[18px] shrink-0 text-zinc-400" />
                  <span className="flex-1">{presetLabel(t, id)}</span>
                  {selected === id && <Check className="size-4 shrink-0 text-zinc-400" />}
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function PresetMenu({ onPick, selected }: { onPick: (id: ProfileFieldPresetId) => void; selected?: ProfileFieldPresetId }) {
  const { t } = useTranslation();
  return (
    <DropdownMenuContent align="start" className="z-[80] min-w-[12rem]">
      {PICKER_PRESETS.map((id) => {
        const Icon = PROFILE_FIELD_ICONS[id];
        return (
          <Fragment key={id}>
            {id === 'custom' && <DropdownMenuSeparator className="bg-white/10" />}
            {/* Dark hover, not the theme's light accent, so the grey icon stays visible. */}
            <DropdownMenuItem
              onSelect={() => onPick(id)}
              className="gap-2.5 py-2 text-zinc-200 focus:bg-white/10 focus:text-white"
            >
              <Icon className="size-4 shrink-0 text-zinc-400" />
              <span className="flex-1">{presetLabel(t, id)}</span>
              {selected === id && <Check className="size-4 shrink-0 text-zinc-400" />}
            </DropdownMenuItem>
          </Fragment>
        );
      })}
    </DropdownMenuContent>
  );
}
