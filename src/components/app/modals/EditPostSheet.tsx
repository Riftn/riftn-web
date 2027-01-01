import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Maximize2, Minimize2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { OverlayOpenTracker } from '@/lib/overlay-open';
import '@/styles/edit-post-sheet.css';
import { lockDocumentScroll } from '@/lib/body-scroll-lock';

/** Open 280ms ease-out, close 200ms ease-in (house motion). */
const CLOSE_MS = 200;

export function useEditorSize(open: boolean) {
  const { t } = useTranslation();
  const [height, setHeight] = useState<number>();
  const drag = useRef<{ y: number; height: number; moved: boolean } | null>(null);
  useEffect(() => { if (!open) setHeight(undefined); }, [open]);
  const full = height === 100;
  const control = (
    <button type="button" data-vaul-no-drag className="grid size-11 shrink-0 touch-none cursor-ns-resize place-items-center"
      aria-label={full ? t('common.restore', 'Restore') : t('common.expand', 'Expand')}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        const sheet = e.currentTarget.closest('[role="dialog"]');
        if (!sheet) return;
        drag.current = { y: e.clientY, height: sheet.getBoundingClientRect().height, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        const start = drag.current;
        if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const delta = start.y - e.clientY;
        if (Math.abs(delta) < 4 && !start.moved) return;
        start.moved = true;
        const viewport = window.visualViewport?.height || window.innerHeight;
        setHeight(Math.min(100, Math.max(50, (start.height + delta) * 100 / viewport)));
      }}
      onPointerCancel={() => { drag.current = null; }}
      onClick={e => {
        if (!e.detail || !drag.current?.moved) setHeight(full ? undefined : 100);
        drag.current = null;
      }}>
      {full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
    </button>
  );
  return { height, control };
}

export interface EditPostTab {
  id: string;
  label: string;
  content: ReactNode;
}

/**
 * The phone editor: a tall sheet split into tabs, with Cancel and Save pinned
 * under the list. Each tab is short, so there is little to scroll, and Save
 * never runs off the bottom.
 *
 * Not a vaul drawer: vaul moves the whole sheet while the iPhone keyboard
 * comes and goes. This one is sized to the visual viewport instead, so the
 * keyboard only makes the list shorter and the Save bar rides on top of it.
 */
export function EditPostSheet({
  open,
  onClose,
  onSave,
  saving,
  busy,
  title,
  saveLabel,
  cancelLabel,
  closeLabel,
  tabs,
}: {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  busy: boolean;
  title: string;
  saveLabel: string;
  cancelLabel: string;
  closeLabel: string;
  tabs: EditPostTab[];
}) {
  const [mounted, setMounted] = useState(open);
  const size = useEditorSize(open);
  const [shown, setShown] = useState(false);
  const [tab, setTab] = useState(tabs[0]?.id);
  if (open && !mounted) setMounted(true);

  // Slide up after the first paint, slide down before unmounting. Each
  // opening starts on the first tab.
  useEffect(() => {
    if (open) {
      setTab(tabs[0]?.id);
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const id = window.setTimeout(() => setMounted(false), CLOSE_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Follow the visible area: the keyboard shortens it from the bottom.
  const [box, setBox] = useState<{ top: number; height: number; keyboard: boolean } | null>(null);
  useEffect(() => {
    if (!mounted) return;
    const vv = window.visualViewport;
    if (!vv) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setBox((prev) => {
          const next = {
            top: Math.round(vv.offsetTop),
            height: Math.round(vv.height),
            keyboard: window.innerHeight - vv.height > 120,
          };
          return prev && prev.top === next.top && prev.height === next.height && prev.keyboard === next.keyboard ? prev : next;
        });
      });
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [mounted]);

  // Safari can finish revealing the field before the list shrinks above
  // Save. Adjust only this list, leaving the page and the selection alone.
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!open || !box?.keyboard || !body) return;
    const reveal = () => {
      const field = document.activeElement;
      if (!field || !body.contains(field) || !field.matches('#edit-title, #edit-description')) return;
      const bounds = body.getBoundingClientRect();
      const rect = field.getBoundingClientRect();
      if (rect.top < bounds.top) body.scrollTop -= bounds.top - rect.top;
      else if (rect.bottom > bounds.bottom) body.scrollTop += Math.min(rect.top - bounds.top, rect.bottom - bounds.bottom);
    };
    reveal();
    body.addEventListener('focusin', reveal);
    return () => body.removeEventListener('focusin', reveal);
  }, [open, box?.keyboard, box?.height]);

  // The page behind does not scroll while the sheet is up.
  useEffect(() => {
    if (!mounted) return;
    // Counted, not saved-and-restored: a sheet opened over another lock
    // saved "hidden" as the value to restore and left the page stuck.
    return lockDocumentScroll('edit-post-sheet');
  }, [mounted]);

  // Escape (and Android Back, which the overlay tracker turns into Escape).
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // A sheet opened from here (the Shop board) closes first.
      if (document.querySelector('[data-vaul-drawer], [role="dialog"]:not([data-edit-post-sheet]), [role="alertdialog"]')) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  const current = tabs.find((item) => item.id === tab) ?? tabs[0];

  return createPortal(
    <div
      data-edit-post-root
      data-shown={shown ? 'true' : undefined}
      className="fixed inset-x-0 top-0 z-[100] h-[100dvh]"
      style={box ? { top: box.top, height: box.height } : undefined}
    >
      <OverlayOpenTracker />
      <div data-edit-post-scrim aria-hidden className="absolute inset-0 bg-black/20 backdrop-blur-md" onClick={busy || saving ? undefined : onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-edit-post-sheet
        style={size.height ? { top: `max(env(safe-area-inset-top), ${100 - size.height}%)` } : undefined}
        data-keyboard={box?.keyboard ? 'true' : undefined}
        className="absolute inset-x-0 bottom-0 top-[calc(env(safe-area-inset-top)+40px)] flex flex-col overflow-hidden rounded-t-[20px] border border-b-0 border-white/10 bg-black/60 shadow-2xl backdrop-blur-[24px]"
      >
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-white/25" />
        <div className="flex h-11 shrink-0 items-center pl-3 pr-2">
          <h2 className="min-w-0 flex-1 truncate text-base font-bold text-white">{title}</h2>
          {size.control}
          <button
            type="button"
            data-ep-close
            onClick={onClose}
            disabled={busy || saving}
            aria-label={closeLabel}
            className="flex h-9 w-9 items-center justify-center text-zinc-400 hover:text-white disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div role="tablist" data-ep-tabs className="mx-3 mb-2 flex shrink-0 gap-1 rounded-[10px] p-[3px]">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === current?.id}
              data-active={item.id === current?.id ? 'true' : undefined}
              onClick={() => setTab(item.id)}
              className="h-[30px] flex-1 rounded-lg text-[13px] font-semibold"
            >
              {item.label}
            </button>
          ))}
        </div>
        <div ref={bodyRef} data-ep-body className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
          {/* Keyed by tab, so each one fades in where the last one was. */}
          <div key={current?.id} role="tabpanel" data-ep-panel>
            {current?.content}
          </div>
        </div>
        <div data-ep-bar className="flex shrink-0 gap-2 border-t px-3 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
          <button type="button" data-kit-button="quiet" onClick={onClose} disabled={busy || saving} className="flex-1">
            {cancelLabel}
          </button>
          <button
            type="button"
            data-kit-button="primary"
            onClick={onSave}
            disabled={saving || busy}
            aria-busy={saving || undefined}
            className="flex-[1.4]"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {saveLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
