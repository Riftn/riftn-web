/**
 * The joined date on a profile, folded behind a small info icon so the
 * header stays short. Tap (or hover with a mouse) to see it.
 */
import { useState } from 'react';
import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function JoinedInfo({ date }: { date?: string | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!date) return null;
  const text = `${t('profile.joined')} ${date}`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-profile-joined-info
          aria-label={text}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false); }}
          className="-m-1.5 grid h-7 w-7 place-items-center rounded-full text-zinc-500 transition-colors hover:text-white focus-visible:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 data-[state=open]:text-white"
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        onOpenAutoFocus={(e) => e.preventDefault()}
        collisionPadding={{ top: 12, bottom: 96, left: 12, right: 12 }}
        className="w-auto rounded-xl border border-white/10 px-3 py-2 text-[12.5px]"
      >
        {text}
      </PopoverContent>
    </Popover>
  );
}
