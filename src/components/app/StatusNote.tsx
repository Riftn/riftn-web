import type { ComponentType, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatusNoteProps {
  /** `warning` asks for care, `error` says it failed or can cost the account. */
  tone?: 'warning' | 'error';
  icon?: ComponentType<{ className?: string }>;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  role?: 'alert' | 'status';
}

/**
 * The one look for a warning or an error next to the thing it is about: a small
 * coloured icon and plain words. No tinted box, so it can sit inside a pane, a
 * sheet or a drawer without becoming a box in a box.
 */
export function StatusNote({ tone = 'warning', icon: Icon = AlertTriangle, title, children, className, role }: StatusNoteProps) {
  return (
    <div role={role} data-status-note={tone} className={cn('flex items-start gap-2 text-left text-[13px] leading-snug text-zinc-300', className)}>
      <Icon aria-hidden="true" className={cn('mt-px h-4 w-4 shrink-0', tone === 'error' ? 'text-red-400' : 'text-amber-400')} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-white">{title}</p>}
        {children}
      </div>
    </div>
  );
}
