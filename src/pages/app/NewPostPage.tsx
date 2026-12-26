/**
 * New Post Page
 * =============
 * The page behind dehub.io/newpost/<n> — an off-chain post's own URL.
 *
 * The slug is resolved to its internal tokenId (everything renders by that),
 * and then:
 *
 * - still off-chain → the post renders HERE, at the /newpost URL. That is the
 *   point of the slug: an unminted post never presents under the NFT-style
 *   /post/<tokenId>.
 * - minted since → replace-navigate to /app/post/<tokenId>. The slug mapping
 *   is kept server-side forever, so every link shared pre-mint lands right.
 */

import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PostPageLoading } from '@/components/app/QuietPostLoading';
import { SEOHead } from '@/components/SEOHead';
import { resolveNewPost } from '@/lib/api/dehub';
import SinglePostPage from './SinglePostPage';
import { PostMissing } from '@/components/app/PostMissing';

export default function NewPostPage() {
  const { n } = useParams<{ n: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['newpost-resolve', n],
    queryFn: () => resolveNewPost(n!),
    enabled: !!n && /^\d+$/.test(n),
    // The slug→tokenId mapping never changes; whether it is minted can, so
    // let a revisit re-check without hammering.
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <>
        <SEOHead title="Riftn" noindex noCanonical />
        <PostPageLoading />
      </>
    );
  }

  if (!data) {
    return (
      <div data-empty-panes className="p-3">
        <SEOHead title={`${t('postInfo.notFound')} | Riftn`} description={t('postInfo.notFound')} noindex noCanonical />
        <PostMissing onRetry={isError ? refetch : undefined} onHome={() => navigate('/app')} />
      </div>
    );
  }

  if (data.minted) {
    return <Navigate to={`/app/post/${data.tokenId}`} replace />;
  }

  return <SinglePostPage overrideId={String(data.tokenId)} />;
}
