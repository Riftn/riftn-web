type CommentRef = {
  id: string;
  feature_request_id: string;
  parent_id: string | null;
};

// Inputs are newest first, bounded by the mention time. A separately fetched
// parent is older than the window. The question itself is sent as the user message.
export function replyWindow<T extends CommentRef>(mention: CommentRef, recent: T[], limit: number): T[] {
  const rows = recent.filter((row) =>
    row.feature_request_id === mention.feature_request_id && row.id !== mention.id
  );
  const parent = rows.find((row) => row.id === mention.parent_id);
  if (limit <= 0) return [];
  if (!parent || rows.indexOf(parent) < limit) return rows.slice(0, limit);
  return [...rows.slice(0, limit - 1), parent];
}
