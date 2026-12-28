import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import '@/styles/chat-tabs.css';

export interface GlowTab<T extends string = string> {
  id: T;
  label: ReactNode;
  /** Hover / screen reader text when the label is not plain words. */
  hint?: string;
}

/**
 * A row of plain labels where the selected one is lit with a short glowing
 * underline in the theme's accent: the same look as the Messages and Chat
 * tabs (chat-tabs.css), instead of a filled white chip.
 */
export function GlowTabs<T extends string>({ tabs, value, onChange, className, label, before }: {
  tabs: GlowTab<NoInfer<T>>[];
  value: T;
  onChange: (id: NoInfer<T>) => void;
  className?: string;
  /** Names the row for screen readers. */
  label?: string;
  /** Leading controls on the same row (an on/off filter drawn as a tab). */
  before?: ReactNode;
}) {
  return (
    <FadeRow
      role="tablist"
      aria-label={label}
      data-chat-tabs
      data-glow-tabs
      // -mx-3 lines the first label up with the content edge; the bottom
      // padding leaves room for the glow so the scroller doesn't cut it.
      className={cn('scrollbar-hide -mx-3 flex min-w-0 items-center overflow-x-auto pb-1.5', className)}
    >
      {before}
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          data-chat-tab
          aria-selected={tab.id === value}
          title={tab.hint}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </FadeRow>
  );
}
