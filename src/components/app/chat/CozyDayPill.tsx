import { useTranslation } from 'react-i18next';
import { shortDay } from '@/lib/short-date';

export function cozyDayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** "Today", "Yesterday", "Nov 5", or "Nov 5, 2025" for another year. */
function cozyDayLabel(iso: string, copy: (key: string, opts: Record<string, unknown>) => string) {
  const d = new Date(iso);
  const now = new Date();
  const key = cozyDayKey(iso);
  if (key === cozyDayKey(now.toISOString())) return copy('fullscreenChat.today', { defaultValue: 'Today' });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (key === cozyDayKey(y.toISOString())) return copy('fullscreenChat.yesterday', { defaultValue: 'Yesterday' });
  return shortDay(d);
}

/** The day marker between days in the cozy thread; sticks to the top while scrolling. */
export function CozyDayPill({ iso }: { iso: string }) {
  const { t: _copy } = useTranslation();
  return (
    <div data-chat-day-pill className="sticky top-2 z-10 flex justify-center py-2 pointer-events-none">
      <span className="rounded-lg bg-black/55 px-3 py-1 text-xs font-medium text-white/85 backdrop-blur-md">
        {cozyDayLabel(iso, _copy)}
      </span>
    </div>
  );
}
