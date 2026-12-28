import { useMemo, useState } from 'react';
import { AppState } from '@/components/app/AppState';
import { useTranslation } from 'react-i18next';
import { Pin } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';

/*
 * Every pinned message of a group chat, in a drawer. Search and a type filter narrow it;
 * a tap jumps to the message in the chat (older history loads first).
 *
 * Shows only what the server returns today (pinned lines plus who pinned them
 * and when). Pin titles, types, expiry, private saves and read state have no
 * server field yet, so they are not shown or faked here.
 */

import { filterPins, type PinsFilter as Filter, type PinsPanelItem } from '@/lib/community-pins';
import { fitImage } from '@/lib/media-url';

export function CommunityPinsPanel({ open, onOpenChange, items, onJump }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: PinsPanelItem[];
  onJump: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const shown = useMemo(() => filterPins(items, query, filter), [items, query, filter]);
  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: t('common.all', { defaultValue: 'All' }) },
    { key: 'text', label: t('communities.chat.pinsText', { defaultValue: 'Text' }) },
    { key: 'media', label: t('communities.chat.pinsMedia', { defaultValue: 'Media' }) },
    { key: 'links', label: t('communities.chat.pinsLinks', { defaultValue: 'Links' }) },
  ];
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) : '');

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent scrollable column glass data-community-pins-panel className="px-4 pb-6">
        <DrawerHeader className="pl-0 pb-3 text-left">
          <DrawerTitle>{t('communities.chat.pinnedMessages', { defaultValue: 'Pinned messages' })} · {items.length}</DrawerTitle>
        </DrawerHeader>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('communities.chat.searchPins', { defaultValue: 'Search pins' })}
          className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"
        />
        <div className="mt-3 flex gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              data-pin-filter={f.key}
              onClick={() => setFilter(f.key)}
              className={cn('h-8 rounded-lg border px-3 text-[13px] font-medium', filter === f.key ? 'border-white bg-white text-black' : 'border-white/10 bg-white/5 text-zinc-300')}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="mt-3 space-y-1">
          {shown.length === 0 ? (
            <AppState
              icon="pinned"
              size="drawer"
              title={items.length ? t('communities.chat.noPinMatches', { defaultValue: 'No pins match' }) : t('communities.chat.noPins', { defaultValue: 'Nothing pinned yet' })}
            />
          ) : shown.map((p) => (
            <button
              key={p.id}
              type="button"
              data-pin-item={p.id}
              onClick={() => { onJump(p.id); onOpenChange(false); }}
              className="flex w-full items-start gap-2.5 rounded-xl p-2 text-left hover:bg-accent"
            >
              {p.image_url ? (
                <img src={fitImage(p.image_url, 48)} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              ) : (
                <Pin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.sender}</span>
                <span className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{p.preview}</span>
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  {when(p.pinned_at)}
                  {p.reactionCount > 0 ? ` · ${formatCount(p.reactionCount)} ${t('communities.chat.reactions', { defaultValue: 'reactions' })}` : ''}
                </span>
              </span>
            </button>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
