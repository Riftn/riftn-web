interface PaidMetadata {
  is_ppv?: boolean;
  ppv_price?: number;
  ppv_currency?: string;
  streamInfo?: {
    isPayPerView?: boolean;
    payPerViewAmount?: number;
    payPerViewTokenSymbol?: string;
  } | null;
}

export function isPaidPost(post: PaidMetadata) {
  return !!(post.is_ppv || post.streamInfo?.isPayPerView);
}

export function paidPostFields(post: PaidMetadata) {
  return {
    isPPV: isPaidPost(post),
    ppvPrice: post.ppv_price ?? post.streamInfo?.payPerViewAmount,
    ppvCurrency: post.ppv_currency || post.streamInfo?.payPerViewTokenSymbol || 'DHB',
  };
}

type ViewerPost = PaidMetadata & { isOwner?: boolean; isUnlocked?: boolean; paidViewer?: string };

/** A detail page can start with a cached feed row from a different account. */
export function paidPostForViewer<T extends ViewerPost>(post: T, viewer: string): T {
  if (!isPaidPost(post) || (viewer && post.paidViewer === viewer)) return post;
  return { ...post, isOwner: false, isUnlocked: false };
}
