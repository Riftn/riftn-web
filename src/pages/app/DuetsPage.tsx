/**
 * Every duet of one video, /app/post/<id>/duets: the original at the top and
 * the duets people made of it, newest first.
 *
 * Crawlers get the same title, description and share card from the edge
 * worker (CLOUDFLARE_WORKER_SEO.js, duets branch).
 */
import { useTranslation } from 'react-i18next';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Columns2 } from 'lucide-react';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { LoadsAhead } from '@/components/app/LoadsAhead';
import { OriginalVideoRow } from '@/components/app/page-kit/OriginalVideoRow';
import { PersonName } from '@/components/app/person/PersonName';
import { SEOHead } from '@/components/SEOHead';
import { getNFTInfo } from '@/lib/api/dehub';
import { getTextPostShareImageUrl } from '@/lib/api/dehub/og-image';
import { buildImageUrl } from '@/lib/media-url';
import { listRemixes } from '@/lib/remix-links';
import { duetsPath } from '@/lib/duet';
import { LoadFailed } from '@/components/app/LoadFailed';
import { isMissing } from '@/lib/missing';

const TILES = 'grid grid-cols-2 gap-3 sm:grid-cols-3';

export default function DuetsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { postId = '' } = useParams();
  const valid = /^[1-9]\d{0,14}$/.test(postId);
  const { data: source, isLoading, isError, refetch } = useQuery({
    queryKey: ['nft-info', postId], enabled: valid,
    queryFn: () => getNFTInfo(postId).catch(error => { if (isMissing(error)) return null; throw error; }),
  });
  const duets = useInfiniteQuery({
    queryKey: ['remix-links', postId, 'duet'], enabled: valid, initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await listRemixes(postId, 'duet', pageParam);
      const posts = await Promise.all(page.links.map(link => getNFTInfo(String(link.remixTokenId)).catch(() => null)));
      return { ...page, items: page.links.map((link, i) => ({ link, post: posts[i] })).filter(item => item.post) };
    },
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
  });

  if (!valid || (!isLoading && !source)) {
    return (
      <div className="text-white">
        <SEOHead title={t('duet.notFoundTitle', 'Video not found | Riftn')} noindex noCanonical />
        <PageIsland back backFallback="/shorts" title={t('duet.pageHeading', 'Duets')} />
        <PageBody measure>
          {isError ? <LoadFailed onRetry={refetch} size="section" /> : <PageEmpty
            icon={<Columns2 className="h-10 w-10" aria-hidden="true" />}
            title={t('duet.notFound', 'This video is not available.')}
            action={<KitButton onClick={() => navigate('/shorts')}>{t('duet.browseShorts', 'Browse Shorts')}</KitButton>}
          />}
        </PageBody>
      </div>
    );
  }

  const creator = source?.minterUsername || source?.mintername;
  const name = source?.name || t('duet.video', 'Video');
  const title = creator
    ? t('duet.pageTitle', 'Duets of {{title}} by @{{creator}}', { title: name, creator })
    : t('duet.pageTitleNoCreator', 'Duets of {{title}}', { title: name });
  const description = t('duet.pageDescription', 'Watch every duet of this video on Riftn, or record your own side by side.');
  const items = duets.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <div className="text-white">
      <SEOHead
        title={`${title} | Riftn`}
        description={description}
        image={getTextPostShareImageUrl(postId)}
        url={`https://riftn.com${duetsPath(postId)}`}
        type="video.other"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          description,
          about: { '@type': 'VideoObject', name, url: `https://riftn.com/app/post/${postId}` },
        }}
      />
      <PageIsland back backFallback={`/app/post/${postId}`} title={t('duet.pageHeading', 'Duets')} />
      <PageBody measure className="space-y-3">
        <OriginalVideoRow postId={postId} post={source} fallbackName={t('duet.video', 'Video')} />
        <PageSection className="p-3">
          {duets.isLoading ? (
            <div data-page-loading aria-hidden="true" className={TILES}>
              {Array.from({ length: 6 }, (_, i) => <div key={i} className="theme-skeleton aspect-[9/16] rounded-lg" />)}
            </div>
          ) : duets.isError && !duets.data ? (
            <LoadFailed onRetry={duets.refetch} />
          ) : items.length === 0 ? (
            <PageEmpty icon={<Columns2 className="h-10 w-10" aria-hidden="true" />} title={t('duet.empty', 'No duets yet.')} />
          ) : (
            <ul className={TILES}>
              {items.map(({ link, post }) => (
                <li key={link.id}>
                  <Link to={`/app/post/${link.remixTokenId}`} className="block">
                    <span className="block aspect-[9/16] overflow-hidden rounded-lg bg-white/5">
                      {post?.imageUrl && <img src={buildImageUrl(String(link.remixTokenId), post.imageUrl, 360)} alt={post.name || ''} loading="lazy" className="h-full w-full object-cover" />}
                    </span>
                    <span className="block truncate pt-1.5 text-[13px] text-zinc-400">
                      <PersonName handle address={link.remixerAddress} person={{ username: link.remixerUsername || post?.minterUsername || post?.mintername }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PageSection>
        {duets.hasNextPage && (
          <LoadsAhead className="flex flex-col" onReach={duets.fetchNextPage} busy={duets.isFetchingNextPage || duets.isFetchNextPageError}>
            <KitButton variant="quiet" onClick={() => void duets.fetchNextPage()} disabled={duets.isFetchingNextPage}>
              {t('duet.loadMore', 'Load more')}
            </KitButton>
          </LoadsAhead>
        )}
      </PageBody>
    </div>
  );
}
