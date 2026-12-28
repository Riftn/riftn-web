import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getPostQuotes } from '@/lib/api/dehub';
import { lyricAuthor } from '@/lib/lyric-songs';

export function LyricSongs({ tokenId, viewer, onMakeSong }: {
  tokenId: string;
  viewer?: string | null;
  onMakeSong: () => void;
}) {
  const { t } = useTranslation();
  const quotes = useInfiniteQuery({
    queryKey: ['lyric-songs', tokenId, viewer],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => getPostQuotes(tokenId, pageParam, 50),
    getNextPageParam: (page, _, pageNumber) => page.pagination?.hasMore ? pageNumber + 1 : undefined,
  });
  const songs = quotes.data?.pages.flatMap(page => page.result).filter(post =>
    post.streamInfo?.lyricSong === true && !post.quoteRevoked && ['audio', 'feed-audio'].includes(post.postType)
  ) ?? [];
  return (
    <div className="mt-3 space-y-2" onClick={event => event.stopPropagation()}>
      <button type="button" className="rounded-[10px] bg-white px-4 py-2 text-sm font-semibold text-black" onClick={onMakeSong}>
        {t('lyricSongs.make', { defaultValue: 'Make a song' })}
      </button>
      {songs.length > 0 && (
        <>
          <h4 className="text-sm font-semibold">{t('lyricSongs.row', { defaultValue: 'Songs from these lyrics' })}</h4>
          <div className="flex gap-2 overflow-x-auto">
            {songs.map(song => (
              <Link key={song.tokenId} to={`/app/post/${song.tokenId}`} className="max-w-52 shrink-0 rounded-[10px] border border-white/15 px-3 py-2 text-sm font-semibold">
                <span className="block truncate">{song.name?.trim() || song.description}</span>
                <span className="block truncate text-white/60">@{lyricAuthor(song)}</span>
              </Link>
            ))}
          </div>
        </>
      )}
      {quotes.isError ? (
        <button type="button" onClick={() => void quotes.refetch()}>{t('lyricSongs.retry', { defaultValue: 'Retry songs' })}</button>
      ) : quotes.hasNextPage && (
        <button type="button" disabled={quotes.isFetchingNextPage} onClick={() => void quotes.fetchNextPage()}>
          {t('lyricSongs.more', { defaultValue: 'Find more songs' })}
        </button>
      )}
    </div>
  );
}
