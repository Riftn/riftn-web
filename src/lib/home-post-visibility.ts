type Rated = { contentRating?: unknown };
type HomePost = Rated & {
  stream?: Rated;
  quotedPost?: Rated;
  quoteRevoked?: boolean;
};

// Recheck the original row on every cache read, before deriving any previews.
// Older posts have no rating. An opt-in applies only to the mature rating.
export function homePostVisible(value: unknown, allowMature: boolean): boolean {
  const post = value as HomePost | null;
  if (!post) return false;
  const allowed = (rating: unknown) => rating == null || rating === 'safe' || rating === 'general'
    || (rating === 'mature' && allowMature === true);
  return allowed(post.contentRating) && allowed(post.stream?.contentRating)
    && (post.quoteRevoked === true || allowed(post.quotedPost?.contentRating));
}
