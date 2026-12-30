/** Where a creator types a song's words: composer and Edit post. */
import { useTranslation } from 'react-i18next';
import { LYRICS_MAX } from '@/lib/own-lyrics';
import { cn } from '@/lib/utils';

export function LyricsField({ value, onChange, className, id }: { value: string; onChange: (text: string) => void; className?: string; id?: string }) {
  const { t } = useTranslation();
  return (
    <textarea
      id={id}
      data-lyrics-field
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={t('audioPost.lyrics')}
      aria-label={t('audioPost.lyrics')}
      maxLength={LYRICS_MAX}
      rows={value ? 6 : 2}
      className={cn('block w-full resize-none text-base text-white outline-none transition-[height] sm:text-sm', className)}
    />
  );
}
