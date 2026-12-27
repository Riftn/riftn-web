/** A handle alone is still a people search. Only a leading handle scopes posts. */
export function parseAuthorSearch(query: string) {
  const match = /^@([a-z0-9_]{1,30})\s+([\s\S]+)$/i.exec(query.trim());
  return match ? { author: match[1].toLowerCase(), keywords: match[2] } : null;
}

interface AuthoredPost {
  minterUsername?: string | null;
  creator?: { username?: string | null } | null;
  minterUser?: { username?: string | null } | null;
}

// Narrow only results already returned by global search for this viewer.
// Never match a display name, quoted author or mention in the post body.
export function byAuthor<T extends AuthoredPost>(posts: T[], author: string): T[] {
  return posts.filter(post => {
    const username = post.minterUsername || post.minterUser?.username || post.creator?.username;
    return username?.replace(/^@/, '').toLowerCase() === author;
  });
}
