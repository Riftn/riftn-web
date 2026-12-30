import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A row that opens in place. What it holds is only built once it has been opened. */
export function Fold({ id, label, open, onToggle, children }: { id: string; label: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const [built, setBuilt] = useState(open);
  if (open && !built) setBuilt(true);
  return (
    <div id={id} className="scroll-mt-24">
      <h2>
        <button type="button" aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle} className="flex min-h-[52px] w-full items-center gap-3 text-start text-[15px] font-medium">
          <span className="min-w-0 flex-1">{label}</span>
          <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 opacity-60 transition-transform duration-300 motion-reduce:transition-none', open && 'rotate-180')} />
        </button>
      </h2>
      <div id={`${id}-body`} {...(open ? {} : { inert: '' })} className={cn('grid transition-[grid-template-rows,opacity] duration-300 [transition-timing-function:cubic-bezier(0.45,0,0.1,1)] motion-reduce:transition-none', open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
        <div className="min-h-0 overflow-hidden">{built && <div className="pb-4 pt-1">{children}</div>}</div>
      </div>
    </div>
  );
}
