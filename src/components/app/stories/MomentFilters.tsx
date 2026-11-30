/**
 * Filters people make, inside the Moment creator.
 *
 * - FilterOverlay: the wash, vignette and frame drawn over the preview, the
 *   same way story-compose draws them into the shared file.
 * - FilterRow: "Make a filter", your filters, then the most used ones.
 * - FilterMaker: name it, set the look, wash, vignette, face prop and frame,
 *   see it live on your photo, save. Saved filters are public and shareable.
 */
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ImagePlus, Link2, Loader2, Plus, X } from 'lucide-react';
import Check from '@/components/ui/cut-icons/check';
import { useAuth } from '@/contexts/AuthContext';
import { CALL_FACE_FILTERS } from '@/lib/calls/call-background';
import {
  createFilter,
  filterLink,
  hasOverlay,
  listFilters,
  LOOK_RANGES,
  myFilters,
  NEUTRAL_LOOK,
  TINT_COLORS,
  tintCss,
  vignetteCss,
  type MadeFilter,
  type MadeFilterLook,
  type MadeFilterRecipe,
} from '@/lib/made-filters';
import type { FaceFilterId } from '@/lib/studio/face-filters';

/** What the preview needs: a saved filter, or the one being made. */
export type FilterPreview = Pick<MadeFilter, 'tint' | 'vignette' | 'frameUrl'>;

export function FilterOverlay({ filter }: { filter: FilterPreview | null }) {
  if (!filter) return null;
  const tint = tintCss(filter.tint);
  const vignette = vignetteCss(filter.vignette);
  return (
    <>
      {tint && <div className="absolute inset-0 pointer-events-none" style={{ background: tint }} aria-hidden />}
      {vignette && <div className="absolute inset-0 pointer-events-none" style={{ background: vignette }} aria-hidden />}
      {filter.frameUrl && <img src={filter.frameUrl} alt="" className="absolute inset-0 w-full h-full object-cover pointer-events-none" draggable={false} aria-hidden />}
    </>
  );
}

export async function copyFilterLink(filter: Pick<MadeFilter, 'id' | 'name'>, t: (key: string, opts: Record<string, unknown>) => string) {
  const url = filterLink(filter.id);
  try {
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: filter.name, url });
      return;
    }
  } catch { /* fall back to copying */ }
  try {
    await navigator.clipboard.writeText(url);
    toast.success(t('madeFilters.linkCopied', { defaultValue: 'Link copied. Anyone with it can use your filter.' }));
  } catch {
    toast(url);
  }
}

export function FilterRow({ selected, onSelect, onMake, videoOnly }: {
  selected: MadeFilter | null;
  onSelect: (filter: MadeFilter | null) => void;
  onMake: () => void;
  /** A video Moment: only filters with a wash, vignette or frame do anything. */
  videoOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const mine = useQuery({ queryKey: ['made-filters', 'mine'], queryFn: myFilters, enabled: isAuthenticated, staleTime: 60_000 });
  const popular = useQuery({ queryKey: ['made-filters', 'popular'], queryFn: () => listFilters({ sort: 'popular' }, isAuthenticated), staleTime: 60_000 });
  const list = useMemo(() => {
    const seen = new Set<string>();
    const all = [...(selected ? [selected] : []), ...(mine.data?.items ?? []), ...(popular.data?.items ?? [])];
    return all.filter(f => !seen.has(f.id) && seen.add(f.id) && (!videoOnly || hasOverlay(f)));
  }, [selected, mine.data, popular.data, videoOnly]);

  return (
    <div className="flex gap-2 overflow-x-auto pb-2" role="group" aria-label={t('madeFilters.title', { defaultValue: 'Filters people made' })}>
      <button type="button" data-sc-chip data-st-dark-glass onClick={onMake}>
        <Plus className="size-4" />{t('madeFilters.make', { defaultValue: 'Make a filter' })}
      </button>
      {selected && (
        <button type="button" data-sc-chip data-st-dark-glass onClick={() => onSelect(null)} aria-label={t('madeFilters.remove', { defaultValue: 'Take the filter off' })}>
          <X className="size-4" />
        </button>
      )}
      {list.map(f => (
        <button key={f.id} type="button" data-sc-chip data-st-dark-glass aria-pressed={selected?.id === f.id} onClick={() => onSelect(selected?.id === f.id ? null : f)}
          title={f.author.username ? `${f.name} · @${f.author.username}` : f.name}>
          {selected?.id === f.id && <Check className="size-4" />}
          <span className="max-w-[140px] truncate">{f.name}</span>
        </button>
      ))}
      {(mine.isLoading || popular.isLoading) && <span data-sc-chip data-st-dark-glass aria-hidden><Loader2 className="size-4 animate-spin" /></span>}
    </div>
  );
}

const SLIDERS: { key: keyof MadeFilterLook; label: string; tKey: string }[] = [
  { key: 'brightness', label: 'Light', tKey: 'madeFilters.light' },
  { key: 'contrast', label: 'Contrast', tKey: 'madeFilters.contrast' },
  { key: 'saturation', label: 'Colour', tKey: 'madeFilters.colour' },
  { key: 'sepia', label: 'Warm', tKey: 'madeFilters.warm' },
  { key: 'grayscale', label: 'Black and white', tKey: 'madeFilters.mono' },
  { key: 'hueRotate', label: 'Hue', tKey: 'madeFilters.hue' },
];

export interface MakerDraft extends MadeFilterRecipe {
  frameFile: Blob | null;
  frameUrl: string | null;
}

export const emptyDraft = (): MakerDraft => ({ name: '', look: { ...NEUTRAL_LOOK }, tint: null, vignette: 0, face: 'none', frameFile: null, frameUrl: null });

/**
 * The maker panel. `draft` lives in the creator so the preview shows it live;
 * this edits it and saves.
 */
export function FilterMaker({ draft, onChange, onSaved, onCancel }: {
  draft: MakerDraft;
  onChange: (draft: MakerDraft) => void;
  onSaved: (filter: MadeFilter) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<MakerDraft>) => onChange({ ...draft, ...patch });
  const setLook = (key: keyof MadeFilterLook, value: number) => set({ look: { ...draft.look, [key]: value } });

  const pickFrame = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error(t('madeFilters.frameNotPicture', { defaultValue: 'Pick a picture for the frame.' })); return; }
    if (file.size > 8_000_000) { toast.error(t('madeFilters.frameTooBig', { defaultValue: 'Use a frame picture under 8 MB.' })); return; }
    set({ frameFile: file, frameUrl: URL.createObjectURL(file) });
  };

  const save = async () => {
    if (saving) return;
    if (!isAuthenticated) { toast(t('madeFilters.signIn', { defaultValue: 'Sign in to save and share filters.' })); return; }
    if (!draft.name.trim()) { toast.error(t('madeFilters.nameFirst', { defaultValue: 'Give your filter a name first.' })); return; }
    setSaving(true);
    try {
      const { filter } = await createFilter({ name: draft.name.trim(), look: draft.look, tint: draft.tint, vignette: draft.vignette, face: draft.face }, draft.frameFile);
      queryClient.invalidateQueries({ queryKey: ['made-filters'] });
      toast.success(t('madeFilters.saved', { defaultValue: 'Filter saved. Anyone can find it, use it and share it.' }), {
        action: { label: t('madeFilters.copyLink', { defaultValue: 'Copy link' }), onClick: () => void copyFilterLink(filter, t) },
      });
      onSaved(filter);
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t('madeFilters.saveFailed', { defaultValue: "Couldn't save the filter. Try again." }));
    } finally {
      setSaving(false);
    }
  };

  const tintColor = draft.tint?.color ?? null;
  return (
    <div className="flex flex-col gap-3 text-white">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold flex-1">{t('madeFilters.makeTitle', { defaultValue: 'Make a filter' })}</span>
        <button type="button" data-sc-btn data-st-dark-glass onClick={onCancel} aria-label={t('common.cancel', { defaultValue: 'Cancel' })}><X className="w-5 h-5" /></button>
      </div>
      <input
        value={draft.name}
        onChange={e => set({ name: e.target.value.slice(0, 40) })}
        maxLength={40}
        placeholder={t('madeFilters.namePlaceholder', { defaultValue: 'Name it (for example: Summer gala)' })}
        aria-label={t('madeFilters.name', { defaultValue: 'Filter name' })}
        className="h-11 rounded-[10px] bg-white/10 px-3 text-[16px] text-white placeholder:text-white/60 outline-none"
      />
      {SLIDERS.map(({ key, label, tKey }) => {
        const [min, max] = LOOK_RANGES[key];
        return (
          <label key={key} className="flex items-center gap-3 text-[13px]">
            <span className="w-28 shrink-0 text-white/85">{t(tKey, { defaultValue: label })}</span>
            <input type="range" min={min} max={max} step={1} value={draft.look[key]} onChange={e => setLook(key, Number(e.target.value))} className="flex-1 accent-white" />
          </label>
        );
      })}
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-white/85">{t('madeFilters.wash', { defaultValue: 'Colour wash' })}</span>
        <div className="flex gap-2 flex-wrap" role="group">
          <button type="button" aria-pressed={!tintColor} onClick={() => set({ tint: null })} aria-label={t('madeFilters.noWash', { defaultValue: 'No wash' })}
            className="size-8 rounded-full grid place-items-center bg-white/10" style={{ boxShadow: !tintColor ? '0 0 0 2px #fff' : '0 0 0 1px rgba(255,255,255,.35)' }}>
            <X className="size-4" />
          </button>
          {TINT_COLORS.map(color => (
            <button key={color} type="button" aria-pressed={tintColor === color} aria-label={color}
              onClick={() => set({ tint: { color, amount: draft.tint?.amount || 20 } })}
              className="size-8 rounded-full" style={{ background: color, boxShadow: tintColor === color ? '0 0 0 2px #fff' : '0 0 0 1px rgba(255,255,255,.35)' }} />
          ))}
        </div>
        {draft.tint && (
          <label className="flex items-center gap-3 text-[13px]">
            <span className="w-28 shrink-0 text-white/85">{t('madeFilters.washStrength', { defaultValue: 'Wash strength' })}</span>
            <input type="range" min={5} max={60} step={1} value={draft.tint.amount} onChange={e => set({ tint: { color: draft.tint!.color, amount: Number(e.target.value) } })} className="flex-1 accent-white" />
          </label>
        )}
      </div>
      <label className="flex items-center gap-3 text-[13px]">
        <span className="w-28 shrink-0 text-white/85">{t('madeFilters.vignette', { defaultValue: 'Dark edges' })}</span>
        <input type="range" min={0} max={100} step={1} value={draft.vignette} onChange={e => set({ vignette: Number(e.target.value) })} className="flex-1 accent-white" />
      </label>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-white/85">{t('madeFilters.frame', { defaultValue: 'Frame (a picture laid over the whole Moment)' })}</span>
        <div className="flex gap-2">
          <button type="button" data-sc-chip data-st-dark-glass onClick={() => fileRef.current?.click()}>
            <ImagePlus className="size-4" />{draft.frameUrl ? t('madeFilters.changeFrame', { defaultValue: 'Change frame' }) : t('madeFilters.addFrame', { defaultValue: 'Add a frame' })}
          </button>
          {draft.frameUrl && (
            <button type="button" data-sc-chip data-st-dark-glass onClick={() => set({ frameFile: null, frameUrl: null })}>
              <X className="size-4" />{t('madeFilters.removeFrame', { defaultValue: 'Remove frame' })}
            </button>
          )}
        </div>
        <span className="text-[12px] text-white/70">{t('madeFilters.frameHint', { defaultValue: 'A tall PNG with a see-through middle works best, like a border with your event or brand name.' })}</span>
        <input ref={fileRef} type="file" accept="image/png,image/webp,image/gif,image/jpeg" hidden onChange={e => { pickFrame(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-white/85">{t('madeFilters.faceProp', { defaultValue: 'Face prop (shows on video calls)' })}</span>
        <div className="flex gap-2 overflow-x-auto" role="group">
          {CALL_FACE_FILTERS.map(choice => (
            <button key={choice.id} type="button" data-sc-chip data-st-dark-glass aria-pressed={draft.face === choice.id} onClick={() => set({ face: choice.id as FaceFilterId })}>
              {draft.face === choice.id && <Check className="size-4" />}
              {choice.id !== 'none' && <span aria-hidden>{choice.emoji}</span>}
              {t(choice.labelKey, choice.label)}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[12px] text-white/70">{t('madeFilters.publicNote', { defaultValue: 'Saved filters are public. Anyone can use and share them, and anyone can report one.' })}</p>
      <div className="flex gap-2">
        <button type="button" data-sc-chip data-st-dark-glass onClick={onCancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
        <button type="button" data-sc-share onClick={save} disabled={saving}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {t('madeFilters.save', { defaultValue: 'Save filter' })}
        </button>
      </div>
    </div>
  );
}

/** "Copy link" chip under the row, for the picked filter. */
export function FilterShareChip({ filter }: { filter: MadeFilter }) {
  const { t } = useTranslation();
  return (
    <button type="button" data-sc-chip data-st-dark-glass onClick={() => void copyFilterLink(filter, t)}>
      <Link2 className="size-4" />{t('madeFilters.shareThis', { defaultValue: 'Share this filter' })}
    </button>
  );
}
