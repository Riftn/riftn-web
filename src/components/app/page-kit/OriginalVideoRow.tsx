import { Link } from 'react-router-dom';
import { usePersonHandle } from '@/hooks/use-person-name';
import type { DeHubNFT } from '@/lib/api/dehub';
import { buildImageUrl } from '@/lib/media-url';
import { PageSection } from './PageKit';

/** The video a page of duets or reactions is about: the whole row opens it. */
export function OriginalVideoRow({ postId, post, fallbackName }: { postId: string; post?: DeHubNFT | null; fallbackName: string }) {
  const creator = usePersonHandle(post?.minter, { username: post?.minterUsername || post?.mintername });
  const picture = post?.thumbnail_url || post?.imageUrl;
  return (
    <PageSection flush>
      <Link to={`/app/post/${postId}`} className="flex items-center gap-3 p-3 [@media(hover:hover)]:hover:bg-white/5">
        <span className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-white/5">
          {post && picture ? <img src={buildImageUrl(postId, picture, 320)} alt="" className="h-full w-full object-cover" /> : null}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold text-white">{post?.name?.trim() || fallbackName}</span>
          <span className="block min-h-5 truncate text-[13px] text-zinc-400">{creator}</span>
        </span>
      </Link>
    </PageSection>
  );
}
