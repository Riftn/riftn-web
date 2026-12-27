/**
 * /app/post/:postId/reactions — every reaction to a Riftn video: recorded
 * reaction posts and live streams that put it on screen. Newest first.
 */
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { MonitorPlay, Radio } from 'lucide-react';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { LoadsAhead } from '@/components/app/LoadsAhead';
import { OriginalVideoRow } from '@/components/app/page-kit/OriginalVideoRow';
import { SEOHead } from '@/components/SEOHead';
import { getNFTInfo } from '@/lib/api/dehub';
import { formatCount } from '@/lib/format-count';
import { buildImageUrl } from '@/lib/media-url';
import { getRemixCounts, listRemixes, type RemixLink } from '@/lib/remix-links';
import { usePersonHandle } from '@/hooks/use-person-name';
import { LoadFailed } from '@/components/app/LoadFailed';

function ReactionRow({ link }: { link: RemixLink }) {
  const { t } = useTranslation();
  const postId = link.remixTokenId ?? link.streamTokenId;
  const { data: post } = useQuery({
    queryKey: ['nft-info', String(postId)],
    queryFn: () => getNFTInfo(String(postId)),
    enabled: !!postId,
    staleTime: 5 * 60_000,
  });
  const thumb = post ? buildImageUrl(postId!, post.thumbnail_url || post.imageUrl, 480) : '';
  const name = usePersonHandle(link.remixerAddress, { username: link.remixerUsername });
  const live = link.kind === 'react_live';
  return (
    <li>
      <Link to={`/app/post/${postId}`} className="flex items-center gap-3 p-3 [@media(hover:hover)]:hover:bg-white/5">
        <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-white/5">
          {thumb && <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />}
          {live && link.active && (
            <span className="absolute left-1 top-1 inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
              <Radio className="h-3 w-3" aria-hidden="true" />
              {t('reactions.liveNow', 'Live')}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-medium text-white">{post?.name || t('reactions.untitled', 'Reaction')}</p>
          <p className="mt-1 truncate text-[13px] text-zinc-400">
            {[name, new Date(link.createdAt).toLocaleDateString(), live && !link.active && t('reactions.wasLive', 'Was live')].filter(Boolean).join(' · ')}
          </p>
        </div>
      </Link>
    </li>
  );
}

export default function PostReactionsPage() {
  const { postId = '' } = useParams();
  const { t } = useTranslation();
  const { data: original } = useQuery({
    queryKey: ['nft-info', postId],
    queryFn: () => getNFTInfo(postId),
    enabled: /^\d+$/.test(postId),
    staleTime: 5 * 60_000,
  });
  const reactions = useInfiniteQuery({
    queryKey: ['reactions', postId],
    queryFn: ({ pageParam }) => listRemixes(postId, 'react', pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
    enabled: /^\d+$/.test(postId),
  });
  const { data: counts } = useQuery({
    queryKey: ['remix-counts', postId],
    queryFn: () => getRemixCounts([postId]),
    enabled: /^\d+$/.test(postId),
  });
  const rows = reactions.data?.pages.flatMap((p) => p.links) ?? [];
  const total = counts?.[postId]?.reactions ?? rows.length;
  const title = original?.name?.trim() || t('reactions.thisVideo', 'this video');
  const creator = original?.mintername || original?.minterUsername;
  const url = `https://riftn.com/app/post/${postId}/reactions`;
  const image = original ? buildImageUrl(postId, original.thumbnail_url || original.imageUrl, 1200) : undefined;

  return (
    <main className="text-white">
      <SEOHead
        title={t('reactions.pageTitle', { title, defaultValue: 'Reactions to {{title}} | Riftn' })}
        description={t('reactions.pageDescription', {
          title,
          creator: creator ? `@${creator}` : 'Riftn',
          defaultValue: 'Watch creators react to “{{title}}” by {{creator}} on Riftn, recorded and live.',
        })}
        image={image}
        url={url}
        type="website"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `Reactions to ${title}`,
          url,
          about: { '@type': 'VideoObject', name: title, url: `https://riftn.com/app/post/${postId}` },
        }}
      />
      <PageIsland
        back
        backFallback={`/app/post/${postId}`}
        title={<>{t('reactions.heading', 'Reactions')}{total > 0 && <span className="ms-2 text-white/50">{formatCount(total)}</span>}</>}
      />
      <PageBody measure className="space-y-3">
        <OriginalVideoRow postId={postId} post={original} fallbackName={t('reactions.thisVideo', 'this video')} />
        <PageSection flush>
          {reactions.isLoading ? (
            <PageRowsLoading rows={4} className="p-3" />
          ) : reactions.isLoadingError ? (
            <LoadFailed onRetry={reactions.refetch} size="section" />
          ) : rows.length === 0 ? (
            <PageEmpty icon={<MonitorPlay className="h-10 w-10" aria-hidden="true" />} title={t('reactions.empty', 'No reactions yet.')} />
          ) : (
            <ul className="divide-y divide-white/10">
              {rows.map((link) => <ReactionRow key={link.id} link={link} />)}
            </ul>
          )}
        </PageSection>
        {reactions.hasNextPage && (
          <LoadsAhead onReach={reactions.fetchNextPage} busy={reactions.isFetchingNextPage || reactions.isFetchNextPageError}>
            <KitButton variant="quiet" disabled={reactions.isFetchingNextPage} onClick={() => void reactions.fetchNextPage()}>
              {t('reactions.more', 'Show more')}
            </KitButton>
          </LoadsAhead>
        )}
      </PageBody>
    </main>
  );
}
