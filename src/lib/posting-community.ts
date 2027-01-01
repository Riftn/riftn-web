/**
 * The community whose page is open, when the reader is a member of it.
 * A new post started there belongs to it, whichever button started it.
 */
let open: string | null = null;

/** Called by the community page. Returns the undo for when the page closes. */
export function setPostingCommunity(slug: string): () => void {
  open = slug;
  return () => { if (open === slug) open = null; };
}

export const postingCommunity = (): string | undefined => open ?? undefined;
