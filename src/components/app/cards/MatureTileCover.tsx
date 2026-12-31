/**
 * The cover a small tile wears when its post is rated mature: grids, search
 * results and quotes, where there is no room for the full warning card.
 * Opening the tile leads to the post, which asks there (MatureContentGate).
 */
import { useTranslation } from 'react-i18next';
import EyeOff from '@/components/ui/cut-icons/hidden';
import { useMatureContent } from '@/hooks/use-mature-content';
import { useMatureWarning } from '@/lib/mature-warning-pref';
import { cdnImage } from '@/lib/media-url';
import { cn } from '@/lib/utils';

/** Same rule as useMatureGate, asked once for a whole grid of posts. */
export function useMatureCover(): (contentRating?: string) => boolean {
  const { showMatureContent } = useMatureContent();
  const [warnFirst] = useMatureWarning();
  return (contentRating) => contentRating === 'mature' && (!showMatureContent || warnFirst);
}

export function MatureTileCover({ preview, className }: { preview?: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <span data-mature-cover data-keep-dark className={cn('absolute inset-0 block overflow-hidden bg-zinc-900', className)}>
      {preview && (
        <img src={cdnImage(preview, { width: 64 })} alt="" loading="lazy" decoding="async" draggable={false}
          className="pointer-events-none h-full w-full scale-125 select-none object-cover opacity-70 blur-[22px]" />
      )}
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/35 px-2 text-center text-white">
        <EyeOff className="h-5 w-5" />
        <span className="text-[10px] font-semibold leading-[13px]">{t('copy.9b8b53102e77', { defaultValue: 'Mature content' })}</span>
      </span>
    </span>
  );
}
