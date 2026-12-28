import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import X from '@/components/ui/cut-icons/close';
import { cn } from '@/lib/utils';

interface HostToolProps {
  icon: ReactNode;
  title: string;
  /** Sits beside the title, for example a second list to switch to. */
  aside?: ReactNode;
  children?: ReactNode;
}

/**
 * One of the tools a host has on a stage. A thin line sets it apart from the
 * one above, and its whole title row opens and closes it, as in the app.
 */
export function HostToolFold({ icon, title, aside, open, onOpenChange, children }: HostToolProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <section className="space-y-3 border-t border-white/10 pt-3">
      <div className="relative flex min-h-9 items-center gap-2 text-sm font-medium text-white">
        {icon}
        {/* The button reaches over the whole row; what sits beside the title stays tappable on top of it. */}
        <button type="button" aria-expanded={open} onClick={() => onOpenChange(!open)} className="min-w-0 flex-1 truncate text-left after:absolute after:inset-0">
          {title}
        </button>
        {aside && <div className="relative z-[1] flex shrink-0 items-center">{aside}</div>}
        <ChevronDown aria-hidden className={cn('pointer-events-none h-4 w-4 shrink-0 text-white/60 transition-transform', open && 'rotate-180')} />
      </div>
      {children}
    </section>
  );
}

/** The same tool floating over a live video: it has a surface of its own and a cross. */
export function HostToolPanel({ icon, title, aside, onClose, children }: HostToolProps & { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <section className="animate-in slide-in-from-bottom-2 space-y-3 rounded-xl border border-white/10 bg-white/5 p-3 duration-200">
      <div className="flex items-center gap-2">
        <h3 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium text-white">
          {icon}
          <span className="min-w-0 truncate">{title}</span>
        </h3>
        {aside}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </section>
  );
}
