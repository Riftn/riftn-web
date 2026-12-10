/**
 * A feed text post on its creator's post background, for readers who switched
 * on Settings > Appearance > "Post backgrounds in feeds" (lib/feed-post-bg-setting).
 * The post's own backdrop wins, else the creator's profile backdrop: the same
 * look the post has on their profile and on its own page.
 *
 * Loaded only once the setting is on, so the backdrop list and its CSS stay
 * off Home's first load.
 */
import { useMemo, type ReactElement } from 'react';
import { parsePostBg, postBgFromStored } from '@/lib/post-backgrounds';
import { PostBgLayer, ProfilePostBgArtContext, postBgHostProps } from '@/components/app/profile/PostBackground';
import type { TextPost } from '@/types/feed.types';

export default function FeedPostBg({ post, children }: { post: TextPost; children: ReactElement }) {
  const bg = useMemo(
    () => postBgFromStored(post.postBg) ?? parsePostBg(post.authorPostBg),
    [post.postBg, post.authorPostBg],
  );
  if (!bg) return children;
  const light = bg.tone === 'light';
  const art = /^https?:/.test(post.author.avatarSeed || '') ? post.author.avatarSeed : null;
  return (
    <ProfilePostBgArtContext.Provider value={art}>
      {/* The card keeps the theme's own words, which are built for dark, so a
          light backdrop gets a veil and reads as dark (same as the app). */}
      <div data-feed-post-bg className="rounded-xl p-3" {...postBgHostProps(light ? { ...bg, tone: 'dark' } : bg, post.id)}>
        <PostBgLayer bg={bg} seed={post.id} />
        {light && <span aria-hidden className="pointer-events-none absolute inset-0 -z-[1] rounded-[inherit]" style={{ background: 'rgba(0, 0, 0, 0.42)' }} />}
        {children}
      </div>
    </ProfilePostBgArtContext.Provider>
  );
}
