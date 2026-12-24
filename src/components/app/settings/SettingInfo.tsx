import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * The small "i" beside a setting. The row stays one short line; what it does
 * and what to know about it opens here. The dot is 16px, the tap area 44px.
 */
export function SettingInfo({ label, children }: { /** The setting's name, for screen readers. */ label?: string; children: ReactNode }) {
  const { t } = useTranslation();
  const name = t('settings.moreInfo', 'More info');
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-setting-info
          aria-label={label ? `${name}: ${label}` : name}
          // Inside a row that is itself a label or a fold, this tap is only ours.
          onClick={(event) => event.stopPropagation()}
          className="relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors after:absolute after:-inset-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 [@media(hover:hover)]:hover:text-white"
        >
          <Info aria-hidden className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        alignOffset={-12}
        sideOffset={8}
        collisionPadding={12}
        className="w-[min(18rem,calc(100vw-1.5rem))] border border-white/15 bg-zinc-900/90 space-y-2 break-words p-3 text-sm font-normal leading-5"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
