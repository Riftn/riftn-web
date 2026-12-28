import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { AppState } from '@/components/app/AppState';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Check } from 'lucide-react';
import Plus from '@/components/ui/cut-icons/add';
import Music from '@/components/ui/cut-icons/music';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { useAuth } from '@/contexts/AuthContext';
import { useBookmarkFolders } from '@/hooks/use-bookmark-folders';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { searchPlaylistSongs } from '@/lib/music-search';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/app/LoadFailed';

type Scope = 'all' | 'mine';

/**
 * Adds songs already on Riftn to a playlist: audio posts and music videos,
 * the owner's own or anyone's, searched by title, description or creator.
 */
export function PlaylistSongPicker({ playlistId, open, onOpenChange }: {
  playlistId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [scope, setScope] = useState<Scope>('all');
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim(), 300);
  const creator = scope === 'mine' ? walletAddress?.toLowerCase() : undefined;
  const results = useQuery({
    queryKey: ['playlist-song-picker', scope, creator, query],
    queryFn: () => searchPlaylistSongs(query, creator),
    enabled: open && (scope === 'all' || !!creator),
    staleTime: 60_000,
  });
  const { addToFolderAsync } = useBookmarkFolders();
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [adding, setAdding] = useState<string | null>(null);

  const add = async (id: string) => {
    if (added.has(id) || adding) return;
    setAdding(id);
    try {
      const result = await addToFolderAsync({ folderId: playlistId, tokenId: Number(id), suppressToast: true });
      if (!result?.status) throw new Error();
      setAdded(prev => new Set(prev).add(id));
    } catch {
      toast.error(t('bookmarks.playlist.addFailed', { defaultValue: 'Could not add that song. Try again.' }));
    } finally {
      setAdding(null);
    }
  };

  const items = results.data ?? [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-4 sm:p-5 gap-3 max-h-[85dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{t('bookmarks.playlist.fromRiftnTitle', { defaultValue: 'Add songs from Riftn' })}</DialogTitle>
        </DialogHeader>
        <div className="shrink-0">
        <GlowTabs<Scope>
          tabs={[
            { id: 'all', label: t('bookmarks.playlist.scopeAll', { defaultValue: 'Everyone' }) },
            { id: 'mine', label: t('bookmarks.playlist.scopeMine', { defaultValue: 'My posts' }) },
          ]}
          value={scope}
          onChange={setScope}
        />
        </div>
        <Input
          autoFocus
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder={t('bookmarks.playlist.searchSongs', { defaultValue: 'Search songs, music videos or artists' })}
          aria-label={t('bookmarks.playlist.searchSongs', { defaultValue: 'Search songs, music videos or artists' })}
        />
        <div className="min-h-[200px] flex-1 overflow-y-auto -mx-1 px-1" data-testid="playlist-song-results">
          {results.isFetching && !items.length ? (
            <PageRowsLoading rows={4} className="p-2" />
          ) : results.isLoadingError ? (
            <LoadFailed icon="audio" onRetry={results.refetch} size="section" />
          ) : !items.length ? (
            <AppState icon="audio" size="drawer" title={t('bookmarks.playlist.noSongs', { defaultValue: 'No songs or music videos found.' })} />
          ) : (
            <ul className="space-y-1">
              {items.map(item => {
                const done = added.has(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void add(item.id)}
                      disabled={done || adding === item.id}
                      className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-foreground/5 disabled:cursor-default"
                    >
                      <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[20%] bg-foreground/10">
                        {item.thumbnail
                          ? <img src={item.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />
                          : <Music className="absolute inset-0 m-auto h-5 w-5 text-muted-foreground" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{item.title || '—'}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.channel}
                          {' · '}
                          {item.isAudio
                            ? t('bookmarks.playlist.kindSong', { defaultValue: 'Song' })
                            : t('bookmarks.playlist.kindVideo', { defaultValue: 'Music video' })}
                        </span>
                      </span>
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center text-foreground"
                        aria-label={done
                          ? t('bookmarks.playlist.added', { defaultValue: 'Added' })
                          : t('bookmarks.playlist.add', { defaultValue: 'Add' })}
                      >
                        {adding === item.id ? <Loader2 className="h-4 w-4 animate-spin" />
                          : done ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
