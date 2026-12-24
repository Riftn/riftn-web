/**
 * Highlight words in the post editor and a small bar appears over them:
 * Bold, Italic and Link. Link asks for an address and turns the words into
 * linked words, saved as `[words](https://…)` and shown in posts as
 * underlined words, not a link icon.
 *
 * On touch screens the bar sits under the selection, because the phone's own
 * copy / paste bubble takes the space above it.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Bold, Italic } from 'lucide-react';
import CutLink from '@/components/ui/cut-icons/link';
import Check from '@/components/ui/cut-icons/check';
import X from '@/components/ui/cut-icons/close';
import { safePostLinkUrl, type PostTextStyle } from '@/lib/post-text-format';
import { cn } from '@/lib/utils';

type Spot = { left: number; top: number; below: boolean };

const BAR_HEIGHT = 44;
const GAP = 8;

function coarsePointer() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
}

/** The selection inside `editor`, when there is a non-empty one. */
function editorSelection(editor: HTMLElement | null): Range | null {
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
  if (!range.toString().trim() && !range.cloneContents().querySelector?.('[data-link-chip]')) return null;
  return range;
}

function spotFor(range: Range): Spot | null {
  const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 || r.height > 0);
  const box = range.getBoundingClientRect();
  const first = rects[0] ?? box;
  const last = rects[rects.length - 1] ?? box;
  if (!box.width && !box.height) return null;
  const below = coarsePointer() || first.top < BAR_HEIGHT + GAP + 8;
  const anchor = below ? last : first;
  return {
    left: Math.round(below ? anchor.left + anchor.width / 2 : box.left + box.width / 2),
    top: Math.round(below ? anchor.bottom + GAP + (coarsePointer() ? 28 : 0) : anchor.top - GAP - BAR_HEIGHT),
    below,
  };
}

export function PostSelectionToolbar({ editorRef, onFormat, onLink, onAcronym }: {
  editorRef: RefObject<HTMLDivElement | null>;
  onFormat: (style: PostTextStyle) => void;
  onLink: (range: Range, url: string) => boolean;
  /** Your own acronym: the selected words get a meaning shown on hover. */
  onAcronym?: (range: Range, meaning: string) => boolean;
}) {
  const { t } = useTranslation();
  const [spot, setSpot] = useState<Spot | null>(null);
  // Which box is open in place of the buttons: an address or a meaning.
  const [asking, setAsking] = useState<null | 'link' | 'acronym'>(null);
  const linking = asking !== null;
  const [address, setAddress] = useState('');
  const [invalid, setInvalid] = useState(false);
  const savedRange = useRef<Range | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const linkingRef = useRef(false);
  linkingRef.current = linking;

  const refresh = useCallback(() => {
    if (linkingRef.current) return;
    const range = editorSelection(editorRef.current);
    if (!range) {
      setSpot(null);
      return;
    }
    savedRange.current = range.cloneRange();
    setSpot(spotFor(range));
  }, [editorRef]);

  useEffect(() => {
    document.addEventListener('selectionchange', refresh);
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
    return () => {
      document.removeEventListener('selectionchange', refresh);
      window.removeEventListener('scroll', refresh, true);
      window.removeEventListener('resize', refresh);
    };
  }, [refresh]);

  // Keep the bar on screen.
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar || !spot) return;
    const width = bar.offsetWidth;
    const left = spot.left - width / 2;
    const max = window.innerWidth - width - 8;
    setShift(left < 8 ? 8 - left : left > max ? max - left : 0);
  }, [spot, linking]);

  // The bar lives inside the composer's dialog: a modal dialog makes the rest
  // of the page untouchable and keeps focus inside itself, so a bar on <body>
  // could not be pressed or typed into. The dialog's blur makes it the frame
  // `position: fixed` is measured from, so correct for wherever it sits.
  const host = editorRef.current?.closest<HTMLElement>('[role="dialog"]') ?? (typeof document !== 'undefined' ? document.body : null);
  const [frame, setFrame] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar || !spot) return;
    const box = bar.getBoundingClientRect();
    const dx = box.left + box.width / 2 - (spot.left + shift);
    const dy = box.top - Math.max(8, spot.top);
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) setFrame((f) => ({ x: f.x + dx, y: f.y + dy }));
  }, [spot, shift, linking]);

  const close = () => {
    setAsking(null);
    setAddress('');
    setInvalid(false);
    linkingRef.current = false;
  };

  const restoreSelection = () => {
    const editor = editorRef.current;
    const range = savedRange.current;
    if (!editor || !range || !editor.contains(range.commonAncestorContainer)) return false;
    editor.focus({ preventScroll: true });
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return true;
  };

  const format = (style: PostTextStyle) => {
    if (!restoreSelection()) return;
    onFormat(style);
    refresh();
  };

  const startLink = (kind: 'link' | 'acronym' = 'link') => {
    if (!savedRange.current) return;
    linkingRef.current = true;
    setAsking(kind);
    setInvalid(false);
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  const submitLink = () => {
    const range = savedRange.current;
    if (asking === 'acronym') {
      if (!range || !address.trim() || !onAcronym) {
        setInvalid(true);
        return;
      }
      close();
      if (onAcronym(range, address)) setSpot(null);
      return;
    }
    const url = safePostLinkUrl(address);
    if (!url || !range) {
      setInvalid(true);
      return;
    }
    close();
    if (onLink(range, url)) setSpot(null);
  };

  const cancelLink = () => {
    close();
    restoreSelection();
    refresh();
  };

  if (!spot || !host) return null;

  // Keep the editor's selection when a button is pressed.
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault();
  const buttonClass = 'h-9 min-w-9 px-2 inline-flex items-center justify-center rounded-lg text-popover-foreground hover:bg-accent hover:text-accent-foreground transition-colors';

  return createPortal(
    <div
      ref={barRef}
      role="toolbar"
      aria-label={t('postComposer.formatSelection', { defaultValue: 'Format selection' })}
      data-post-text-menu=""
      data-post-selection-toolbar=""
      className="fixed z-[210] flex items-center gap-0.5 rounded-xl border border-border bg-popover text-popover-foreground p-1 shadow-xl"
      style={{ left: spot.left + shift - frame.x, top: Math.max(8, spot.top) - frame.y, transform: 'translateX(-50%)', height: BAR_HEIGHT, pointerEvents: 'auto' }}
      onPointerDown={(e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); }}
      onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); }}
    >
      {linking ? (
        <form
          noValidate
          className="flex items-center gap-1"
          onSubmit={(e) => { e.preventDefault(); submitLink(); }}
        >
          <input
            ref={inputRef}
            // Plain text: the browser's own URL check refused `riftn.com/…`
            // without https://, which safePostLinkUrl accepts and completes.
            type="text"
            inputMode={asking === 'acronym' ? 'text' : 'url'}
            maxLength={asking === 'acronym' ? 200 : undefined}
            autoComplete="off"
            autoCapitalize={asking === 'acronym' ? 'sentences' : 'none'}
            spellCheck={asking === 'acronym'}
            value={address}
            onChange={(e) => { setAddress(e.target.value); setInvalid(false); }}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); cancelLink(); } }}
            placeholder={asking === 'acronym'
              ? t('postComposer.acronymMeaning', { defaultValue: 'What it means' })
              : t('postComposer.linkAddress', { defaultValue: 'Paste a link' })}
            aria-label={asking === 'acronym'
              ? t('postComposer.acronymMeaning', { defaultValue: 'What it means' })
              : t('postComposer.linkAddress', { defaultValue: 'Paste a link' })}
            aria-invalid={invalid}
            className={cn(
              'h-9 w-56 max-w-[60vw] rounded-lg border border-border bg-transparent px-2 text-sm text-popover-foreground caret-current outline-none placeholder:text-muted-foreground',
              invalid && 'ring-1 ring-red-500',
            )}
          />
          <button type="submit" className={buttonClass} aria-label={asking === 'acronym' ? t('postComposer.addAcronym', { defaultValue: 'Acronym' }) : t('postComposer.addLink', { defaultValue: 'Add link' })}>
            <Check size={18} />
          </button>
          <button type="button" className={buttonClass} onPointerDown={keep} onClick={cancelLink} aria-label={t('common.cancel', { defaultValue: 'Cancel' })}>
            <X size={18} />
          </button>
        </form>
      ) : (
        <>
          <button type="button" className={buttonClass} onPointerDown={keep} onMouseDown={keep} onClick={() => format('b')}
            aria-label={t('editor.textSelection.bold', { defaultValue: 'Bold' })} title={t('editor.textSelection.bold', { defaultValue: 'Bold' })}>
            <Bold size={18} strokeWidth={2.5} />
          </button>
          <button type="button" className={buttonClass} onPointerDown={keep} onMouseDown={keep} onClick={() => format('i')}
            aria-label={t('editor.textSelection.italic', { defaultValue: 'Italic' })} title={t('editor.textSelection.italic', { defaultValue: 'Italic' })}>
            <Italic size={18} />
          </button>
          <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />
          <button type="button" className={cn(buttonClass, 'gap-1.5 text-sm')} onPointerDown={keep} onMouseDown={keep} onClick={() => startLink('link')}
            aria-label={t('postComposer.addLink', { defaultValue: 'Add link' })}>
            <CutLink size={18} />
            <span>{t('postComposer.addLink', { defaultValue: 'Add link' })}</span>
          </button>
          {onAcronym && (
            <button type="button" className={cn(buttonClass, 'text-sm')} onPointerDown={keep} onMouseDown={keep} onClick={() => startLink('acronym')}
              title={t('postComposer.acronymHint', { defaultValue: 'Give these words a meaning people see on hover' })}
              aria-label={t('postComposer.addAcronym', { defaultValue: 'Acronym' })}>
              <span className="underline decoration-dotted underline-offset-[3px]">{t('postComposer.addAcronym', { defaultValue: 'Acronym' })}</span>
            </button>
          )}
        </>
      )}
    </div>,
    host,
  );
}
