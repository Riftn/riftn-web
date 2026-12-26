import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useNavOrderEditor } from '@/hooks/use-nav-order';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { barEditor } from '@/lib/barEditor';
import { barItemId, DEFAULT_BAR_IDS, fixedBarIds, NAV_LABEL_KEYS, orderedBarItems } from '../MobileBottomNav';

export default function BarOrderGrid() {
  const { t } = useTranslation();
  const { theme } = useAppTheme();
  const { order, save } = useNavOrderEditor('bar', DEFAULT_BAR_IDS);
  const [selected, select] = useState('');
  // The parent unmounts this editor in Kids Mode.
  const items = useMemo(() => orderedBarItems(order, false), [order]);
  const editor = useMemo(() => {
    const media = theme === 'scroller' || theme === 'immersive';
    return barEditor(items.map(barItemId), media ? fixedBarIds(theme === 'scroller') : []);
  }, [items, theme]);
  const drag = useDragReorder({
    ids: editor.ids,
    onCommit(next) {
      const restored = editor.restore(next);
      if (restored) save(restored);
    },
  });
  const byId = new Map(items.map(item => [barItemId(item), item]));
  const active = editor.ids.includes(selected) ? selected : editor.ids[0];
  const index = editor.ids.indexOf(active);
  const label = (id: string) => {
    const name = byId.get(id)!.label;
    return t(NAV_LABEL_KEYS[name] ?? name, name);
  };
  if (!active) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm">{t('nav.reorderHint')}</p>
      <p role="status" className="text-center text-sm">{label(active)} · {index + 1} / {editor.ids.length}</p>
      <div className="flex gap-2">
        {([-1, 1] as const).map(step => (
          <button key={step} type="button" className="min-h-11 flex-1 rounded-xl border px-2 text-sm disabled:opacity-40"
            disabled={!!drag.draggingId || index + step < 0 || index + step >= editor.ids.length}
            onClick={() => {
              const moved = editor.move(active, step);
              if (moved) { select(active); save(moved); }
            }}>
            {step < 0 ? t('editor.film.earlier') : t('editor.film.later')}
          </button>
        ))}
      </div>
      <div className="grid max-h-[45dvh] max-w-[28rem] gap-1 overflow-y-auto overscroll-contain p-1"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(5rem, 100%), 1fr))' }}>
        {drag.order.map(id => {
          const Glyph = byId.get(id)?.icon;
          if (!Glyph || !editor.ids.includes(id)) return null;
          return (
            <button key={id} type="button" {...drag.itemProps(id)} aria-pressed={id === active}
              onClick={() => select(id)}
              className="flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-transparent p-1 text-xs aria-pressed:border-current">
              <Glyph className="size-6" />
              <span className="max-w-full [overflow-wrap:anywhere]">{label(id)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
