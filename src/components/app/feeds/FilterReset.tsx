import { useTranslation } from 'react-i18next';

/**
 * "Reset filters" for a filter panel. It sits on the first heading's line,
 * where nothing else is: at the foot it lay over the last row of chips. Only
 * there while something is set, and it never moves the rows. The panel itself
 * must be `relative`.
 */
export function FilterReset({ shown, onReset, className = 'right-0 top-0' }: { shown: boolean; onReset: () => void; className?: string }) {
  const { t } = useTranslation();
  if (!shown) return null;
  return (
    <button
      type="button"
      onClick={onReset}
      className={`absolute z-50 px-1 text-xs text-zinc-500 before:absolute before:-inset-3 before:content-[''] [@media(hover:hover)]:hover:text-white ${className}`}
      style={{ marginTop: 0 }}
    >
      {t('filters.resetFilters')}
    </button>
  );
}
