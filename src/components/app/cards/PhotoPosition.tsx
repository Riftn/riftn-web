import { useTranslation } from 'react-i18next';

export function PhotoPosition({ index, total }: { index: number; total: number }) {
  const { t } = useTranslation();
  const current = Math.min(index, total - 1);
  const count = Math.min(total, 7);
  const start = Math.max(0, Math.min(current - Math.floor(count / 2), total - count));

  return (
    <div role="status" aria-atomic="true" className="pointer-events-none flex h-[18px] items-center justify-center gap-[5px] text-foreground">
      <span className="sr-only">{t('chatSearch.photo')} {t('chatSearch.position', { current: current + 1, total })}</span>
      {Array.from({ length: count }, (_, slot) => {
        const active = start + slot === current;
        const more = (slot === 0 && start > 0) || (slot === count - 1 && start + count < total);
        const size = active ? 6 : more ? 3 : 4;
        return (
          <span key={slot} aria-hidden="true" className="rounded-full bg-current"
            style={{ width: size, height: size, opacity: active ? 0.9 : 0.45 }} />
        );
      })}
    </div>
  );
}
