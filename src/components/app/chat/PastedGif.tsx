import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { outsideImage } from '@/lib/outside-image';

/** A pasted GIF waiting above the chat box, playing, until Send or remove. */
export function PastedGif({ url, onRemove, className }: { url: string; onRemove: () => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <div data-attach-preview="gif" className={cn('relative mb-2 w-fit', className)}>
      <img src={outsideImage(url)} alt={t('emojiPicker.tabGif', 'GIF')} className="h-20 max-w-[200px] rounded-lg object-cover" />
      <button
        type="button"
        data-keep-dark
        onClick={onRemove}
        aria-label={t('copy.595b066a8838', { defaultValue: 'Remove attachment' })}
        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-md border border-white/20 bg-zinc-800 text-white"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
