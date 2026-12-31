/**
 * An abbreviation in a post (ICYMI, DYOR...) with its meaning: hover on a
 * mouse, tap on a touchscreen. The tap never opens the post underneath.
 */
import { useContext, useRef, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { editPost } from '@/lib/api/dehub';
import { applyOptimisticEdit } from '@/lib/optimistic-edit';
import { ownPostForAcronyms } from '@/lib/acronym-edit';
import { replaceAcronymMeaning } from '@/lib/post-text-format';
import type { EditPostResult } from '@/components/app/modals/EditPostModal';

/**
 * `custom`: the author wrote this one (`[GM]{Good morning}`). On their own
 * post the author can change the meaning from the hover card.
 */
export function AcronymHint({ acronym, meaning, custom = false }: { acronym: string; meaning: string; custom?: boolean }) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  // Optional: a few surfaces render post text outside the app's query provider.
  const queryClient = useContext(QueryClientContext);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(meaning);
  const [saving, setSaving] = useState(false);
  const tokenId = () => triggerRef.current?.closest('[data-stats-token]')?.getAttribute('data-stats-token') ?? null;
  const ownPost = open && custom ? ownPostForAcronyms(tokenId()) : undefined;
  const save = async () => {
    const id = tokenId();
    const post = ownPostForAcronyms(id);
    if (!id || !post) return;
    const next = replaceAcronymMeaning(post.description, acronym, meaning, draft);
    if (!next) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const result = await editPost(id, { description: next });
      if (!result.result) throw new Error();
      if (queryClient) applyOptimisticEdit(queryClient, id, { name: post.name, description: next } as EditPostResult);
      setEditing(false);
      setOpen(false);
    } catch {
      toast.error(t('postComposer.acronymSaveFailed', { defaultValue: 'Could not save the meaning. Try again.' }));
    } finally {
      setSaving(false);
    }
  };
  const hoverTimer = useRef<number | null>(null);
  const clearTimer = () => {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  };
  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setEditing(false); }}>
      <PopoverTrigger asChild>
        <span
          ref={triggerRef}
          role="button"
          tabIndex={0}
          aria-label={`${acronym}: ${meaning}`}
          data-no-navigate="true"
          className="cursor-help underline decoration-dotted decoration-current/50 underline-offset-[3px]"
          onClick={(e) => { e.stopPropagation(); e.preventDefault(); clearTimer(); setOpen((v) => !v); }}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerEnter={(e) => {
            if (e.pointerType !== 'mouse') return;
            clearTimer();
            hoverTimer.current = window.setTimeout(() => setOpen(true), 250);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== 'mouse') return;
            clearTimer();
            if (editing) return;
            hoverTimer.current = window.setTimeout(() => setOpen(false), 150);
          }}
        >
          {acronym}
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        className="w-auto max-w-[260px] px-3 py-2 text-sm"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
        onPointerEnter={clearTimer}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !editing) setOpen(false); }}
      >
        {editing ? (
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <span className="font-semibold shrink-0">{acronym}</span>
            <input
              autoFocus
              value={draft}
              maxLength={200}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setEditing(false); } }}
              aria-label={t('postComposer.acronymMeaning', { defaultValue: 'What it means' })}
              className="h-8 w-44 rounded-md bg-muted px-2 text-sm outline-none"
            />
            <button type="submit" disabled={saving} className="h-8 rounded-md px-2 text-sm font-semibold hover:bg-accent disabled:opacity-50">
              {t('common.save', { defaultValue: 'Save' })}
            </button>
          </form>
        ) : (
          <>
            <span className="font-semibold">{acronym}</span>
            <span className="text-white/70"> · {meaning}</span>
            {ownPost && (
              <button
                type="button"
                className="ml-2 text-xs font-semibold underline underline-offset-2 opacity-80 hover:opacity-100"
                onClick={(e) => { e.stopPropagation(); setDraft(meaning); setEditing(true); }}
              >
                {t('common.edit', { defaultValue: 'Edit' })}
              </button>
            )}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
