/** Paid, held, subscriber-only and followers-only posts can't go on a public moment. */
export function isGatedPost(post: { streamInfo?: Record<string, unknown> | null; plans?: unknown; visibility?: string | null }): boolean {
  const info = (post.streamInfo || {}) as Record<string, unknown>;
  const amount = Number(info.lockAmount ?? info.lockContentAmount);
  return !!info.isPayPerView
    || (!!info.isLockContent && Number.isFinite(amount) && amount > 0)
    || (Array.isArray(post.plans) && post.plans.length > 0)
    || (!!post.visibility && post.visibility !== 'public');
}
