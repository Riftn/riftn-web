import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { Textarea, type TextareaProps } from '@/components/ui/textarea';
import { createLinkScanRegex } from '../TranslatableText';

const ICON = '🔗';

interface Paste {
  before: string;
  url: string;
  after: string;
  revealed?: boolean;
}

/**
 * Only the just-pasted URL is folded, and only for display. The surrounding
 * composer always owns the full address for drafts, previews and sending.
 * Backspace immediately after the icon opts into the post editor's <url>
 * format. The next normal edit returns to plain textarea editing.
 */
export const ChatLinkTextarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function ChatLinkTextarea({ value, onPaste, onChange, onBlur, onSelect, maxLength, ...props }, ref) {
    const paste = useRef<Paste | null>(null);
    const [folded, setFolded] = useState<Paste | null>(null);
    const stored = folded?.revealed ? '<' + folded.url + '>' : folded?.url ?? '';
    const shown = folded?.revealed ? folded.url : ICON;
    const active = folded && value === folded.before + stored + folded.after ? folded : null;
    const caret = useRef<{ field: HTMLTextAreaElement; offset: number } | null>(null);

    useLayoutEffect(() => {
      if (folded && !active) setFolded(null);
      if (caret.current) {
        const { field, offset } = caret.current;
        field.setSelectionRange(offset, offset);
        caret.current = null;
      }
    }, [folded, active]);

    return (
      <Textarea
        {...props}
        ref={ref}
        value={active ? active.before + shown + active.after : value}
        maxLength={active && maxLength ? maxLength - stored.length + shown.length : maxLength}
        onSelect={event => {
          const field = event.currentTarget;
          // Restore real offsets before a selection is copied, cut or formatted.
          if (active && field.value === active.before + shown + active.after &&
              (field.selectionStart !== active.before.length + shown.length || field.selectionEnd !== field.selectionStart)) {
            const start = active.before.length;
            field.setRangeText(stored, start, start + shown.length, 'preserve');
            setFolded(null);
          }
          onSelect?.(event);
        }}
        onBlur={event => {
          setFolded(null);
          onBlur?.(event);
        }}
        onPaste={event => {
          onPaste?.(event);
          paste.current = null;
          if (event.defaultPrevented || active) return;
          const field = event.currentTarget;
          const url = event.clipboardData.getData('text/plain');
          if (!url || /[\s<>]/.test(url) || url.replace(/^https?:\/\//i, '').split('/')[0].includes('@')) return;
          const before = field.value.slice(0, field.selectionStart);
          const after = field.value.slice(field.selectionEnd);
          if (maxLength && before.length + url.length + after.length + 2 > maxLength) return;
          if (before && !/[\s("'*\[]$/.test(before)) return;
          if (createLinkScanRegex().exec(url)?.[0] === url) paste.current = { before, url, after };
        }}
        onChange={event => {
          const field = event.currentTarget;
          const pending = paste.current;
          paste.current = null;
          if (pending && field.value === pending.before + pending.url + pending.after) {
            setFolded(pending);
            caret.current = { field, offset: pending.before.length + ICON.length };
          } else if (active) {
            const { before, after, url } = active;
            const offset = before.length;
            const inputType = (event.nativeEvent as InputEvent).inputType;
            setFolded(null);
            if (!active.revealed && inputType === 'deleteContentBackward' && field.value === before + after) {
              field.setRangeText('<' + url + '>', offset, offset, 'end');
              setFolded({ ...active, revealed: true });
              caret.current = { field, offset: offset + url.length };
            } else if (field.value.startsWith(before + shown)) {
              field.setRangeText(stored, offset, offset + shown.length, 'preserve');
            } else if (field.value.endsWith(shown + after)) {
              const end = field.value.length - after.length;
              field.setRangeText(stored, end - shown.length, end, 'preserve');
            }
          }
          onChange?.(event);
        }}
      />
    );
  },
);
