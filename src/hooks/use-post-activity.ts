import { useQuery } from '@tanstack/react-query';
import { getPostActivity, type PostActivityLine } from '@/lib/api/dehub/post-activity';

const NONE: PostActivityLine[] = [];

/** Activity lines for one post, oldest first. Empty while loading or on error. */
export function usePostActivity(tokenId: string | number | undefined, enabled = true): PostActivityLine[] {
  const id = tokenId == null ? '' : String(tokenId);
  const valid = enabled && /^\d+$/.test(id);
  const { data } = useQuery({
    queryKey: ['post-activity', id],
    queryFn: () => getPostActivity(id),
    enabled: valid,
    staleTime: 30_000,
    retry: false,
  });
  return valid && data ? data : NONE;
}
