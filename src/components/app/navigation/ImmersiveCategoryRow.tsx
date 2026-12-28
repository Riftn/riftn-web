import { useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getCategories } from '@/lib/api/dehub';
import type { DeHubCategory } from '@/lib/api/dehub';
import { orderByInterests, useFeedInterests } from '@/lib/feed-interests';
import { topicLabel } from '@/lib/topic-label';
import { ImmersiveTopics } from './ImmersiveTopics';

// The server lists hundreds of topics, most used first. The row keeps the top
// of that list; the filter panel still searches all of them.
const ROW_LIMIT = 30;

function shown(name: string, t: Parameters<typeof topicLabel>[1]) {
  const label = topicLabel(name, t);
  return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}

/**
 * Immersive desktop's category carousel: All plus the most used topics, in the
 * row after the feed buttons. Picking one sets the same category filter the
 * feed's filter panel does.
 */
export function ImmersiveCategoryRow({ host, selected, onPick }: {
  host: HTMLElement | null;
  selected: readonly string[];
  onPick: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const interests = useFeedInterests();
  const putInterestsFirst = useCallback((list: DeHubCategory[]) => orderByInterests(list, interests), [interests]);
  const { data: categories = [] } = useQuery({
    queryKey: ['dehub-categories'],
    queryFn: getCategories,
    select: putInterestsFirst,
    staleTime: 30 * 60 * 1000,
    enabled: !!host,
  });

  const items = useMemo(() => {
    const list = categories.filter(cat => String(cat.id).toLowerCase() !== 'all');
    const top = list.slice(0, ROW_LIMIT);
    // A topic picked from the filter panel stays visible here even when it is
    // far down the list.
    const picked = list.filter(cat => selected.includes(cat.id) && !top.includes(cat));
    return [...picked, ...top];
  }, [categories, selected]);

  if (!host || items.length === 0) return null;
  return createPortal(
    <ImmersiveTopics>
      <button type="button" aria-pressed={selected.length === 0} onClick={() => onPick(null)}>
        {t('filters.all')}
      </button>
      {items.map(cat => {
        const on = selected.includes(cat.id);
        return (
          <button key={cat.id} type="button" aria-pressed={on} onClick={() => onPick(on ? null : cat.id)}>
            {shown(cat.name, t)}
          </button>
        );
      })}
    </ImmersiveTopics>,
    host,
  );
}
