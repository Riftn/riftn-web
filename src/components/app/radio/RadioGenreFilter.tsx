/**
 * Radio genres: the same row of words as the other Music tabs' orders.
 *
 * @module components/app/radio/RadioGenreFilter
 */
import { useTranslation } from 'react-i18next';
import { RADIO_GENRES, type RadioGenreId } from '@/lib/api/radio-browser';
import { FadeRow } from '@/components/ui/fade-row';

interface RadioGenreFilterProps {
  activeGenre: RadioGenreId;
  onGenreChange: (genre: RadioGenreId) => void;
}

export function RadioGenreFilter({ activeGenre, onGenreChange }: RadioGenreFilterProps) {
  const { t } = useTranslation();
  return (
    <FadeRow data-audio-chart-sort role="group" aria-label={t('books.genres')}>
      {RADIO_GENRES.map(genre => (
        <button key={genre.id} type="button" aria-pressed={genre.id === activeGenre} onClick={() => onGenreChange(genre.id)}>{genre.label}</button>
      ))}
    </FadeRow>
  );
}
