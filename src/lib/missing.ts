/**
 * "It isn't there" and "we couldn't ask" are two different answers. The API
 * hangs its HTTP status on what it throws (`httpStatus`): any 4xx is an answer
 * about the thing itself. No status at all (offline, timed out), a 5xx, or
 * "too many requests" says nothing about it, so a page must offer Retry
 * instead of telling people the post, bounty or pack does not exist.
 * The database says the same with a code: no such row, or an id that can't be one.
 */
const NO_SUCH_ROW = ['PGRST116', '22P02'];

export function isMissing(error: unknown): boolean {
  const { httpStatus: status, code } = (error ?? {}) as { httpStatus?: number; code?: string };
  if (code && NO_SUCH_ROW.includes(code)) return true;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429;
}
