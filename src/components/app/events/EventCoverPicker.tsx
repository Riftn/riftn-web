import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, X } from 'lucide-react';
import { Label } from '@/components/ui/label';

interface EventCoverPickerProps {
  /** Object URL of a new pick, or the event's saved picture. */
  preview: string | null;
  onPick: (file: File) => void;
  onRemove: () => void;
  disabled?: boolean;
}

/** Event picture field: pick, preview, replace by tapping, remove with the X. */
export function EventCoverPicker({ preview, onPick, onRemove, disabled }: EventCoverPickerProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  // Object URLs of earlier picks are released when they are replaced.
  useEffect(() => {
    return () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onPick(file);
  };

  return (
    <div>
      <Label className="text-zinc-400 text-xs">{t('events.coverImage')}</Label>
      <div className="relative mt-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          aria-label={preview ? t('events.changeCover') : t('events.addCoverPhoto')}
          className="flex w-full items-center justify-center h-32 rounded-xl border border-dashed border-white/10 [@media(hover:hover)]:hover:bg-white/[0.03] transition-colors overflow-hidden disabled:opacity-45"
        >
          {preview ? (
            <img src={preview} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="flex flex-col items-center text-zinc-400">
              <ImagePlus className="w-6 h-6 mb-1" />
              <span className="text-xs">{t('events.addCoverPhoto')}</span>
            </span>
          )}
        </button>
        {preview && (
          <button
            type="button"
            data-on-media
            data-keep-dark
            disabled={disabled}
            onClick={onRemove}
            aria-label={t('events.removeCover')}
            title={t('events.removeCover')}
            className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm active:scale-[0.97]"
          >
            <X data-item-x className="h-4 w-4" />
          </button>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleChange} />
      </div>
    </div>
  );
}
