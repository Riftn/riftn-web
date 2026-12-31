import { Check, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';

/** One row that opens the file chooser. The browser's own "Choose file, no file chosen" never shows. */
export function FilePick({ label, accept, picked = false, disabled, onPick }: {
  label: string;
  accept: string;
  /** A file is in: the row gets a tick, and tapping it again swaps the file. */
  picked?: boolean;
  disabled?: boolean;
  onPick: (file: File | undefined) => void;
}) {
  return (
    <label className={cn(
      'relative flex min-h-11 w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-current',
      disabled ? 'opacity-50' : 'cursor-pointer',
    )}>
      <Upload aria-hidden className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {picked && <Check aria-hidden className="h-4 w-4 shrink-0" />}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file can be picked again after it was taken out.
          event.target.value = '';
          onPick(file);
        }}
      />
    </label>
  );
}
