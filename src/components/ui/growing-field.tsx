import { forwardRef, useCallback, useLayoutEffect, useRef, type KeyboardEvent, type TextareaHTMLAttributes } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

type FieldElement = HTMLInputElement | HTMLTextAreaElement;

type BaseProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onKeyDown' | 'onChange' | 'value' | 'rows'> & {
  value: string;
  onValue: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<FieldElement>) => void;
  /** Tallest the box gets before it scrolls, in px. */
  max?: number;
};

/**
 * Follows its words on phones, a line at a time, then scrolls. Measured by
 * hand because older iPhones have no `field-sizing`.
 */
export const GrowingTextarea = forwardRef<HTMLTextAreaElement, BaseProps & { rows?: number }>(
  function GrowingTextarea({ value, onValue, max = 134, rows = 1, className, ...props }, ref) {
    const isMobile = useIsMobile();
    const field = useRef<HTMLTextAreaElement | null>(null);
    const setField = useCallback((el: HTMLTextAreaElement | null) => {
      field.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    }, [ref]);

    useLayoutEffect(() => {
      const el = field.current;
      if (!el) return;
      if (!isMobile) {
        el.style.height = '';
        el.style.overflowY = '';
        return;
      }
      const before = el.style.height;
      el.style.transition = 'none';
      el.style.height = 'auto';
      const words = el.scrollHeight + el.offsetHeight - el.clientHeight;
      const from = before || `${el.offsetHeight}px`;
      const next = words ? `${Math.min(words, max)}px` : '';
      el.style.height = from;
      void el.offsetHeight;
      el.style.transition = '';
      el.style.height = next;
      el.style.overflowY = words > max ? 'auto' : 'hidden';
    }, [value, max, isMobile]);

    return (
      <textarea
        {...props}
        ref={setField}
        rows={rows}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        className={cn(className, isMobile && 'transition-[height] duration-200 ease-out motion-reduce:transition-none')}
      />
    );
  },
);

/**
 * A box for a short message: one line on desktop, and on phones a box that
 * grows so everything typed stays in view.
 */
export const MessageField = forwardRef<FieldElement, BaseProps & {
  /** Return key. */
  onSend?: () => void;
  /** On touch, return starts a new line instead of sending. */
  returnBreaks?: boolean;
  /** Classes for the growing box only. */
  growClassName?: string;
}>(function MessageField({ onSend, returnBreaks, growClassName, className, onKeyDown, onValue, max, ...props }, ref) {
  const isMobile = useIsMobile();
  const keyDown = (event: KeyboardEvent<FieldElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== 'Enter' || !onSend || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (isMobile && (event.shiftKey || (returnBreaks && window.matchMedia('(pointer: coarse)').matches))) return;
    event.preventDefault();
    onSend();
  };
  if (!isMobile) {
    const { value, ...rest } = props;
    return (
      <input
        {...(rest as object)}
        ref={ref as React.Ref<HTMLInputElement>}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        onKeyDown={keyDown}
        className={className}
      />
    );
  }
  return (
    <GrowingTextarea
      {...props}
      ref={ref as React.Ref<HTMLTextAreaElement>}
      max={max}
      onValue={onValue}
      onKeyDown={keyDown}
      enterKeyHint={returnBreaks ? 'enter' : onSend ? 'send' : undefined}
      className={cn('resize-none', className, growClassName)}
    />
  );
});
