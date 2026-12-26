// Which transcripts to check on this sweep, and what to change. No network and
// no Deno in here, so tests can import it.

/** The sweep runs this often. */
const RUN_EVERY_MS = 15 * 60 * 1000;

/** First and last row of this run's stretch. Each run takes the next one and starts over at the end. */
export function nextBatch(total: number, size: number, now = Date.now()): [number, number] {
  const batches = Math.max(1, Math.ceil(total / size));
  const from = (Math.floor(now / RUN_EVERY_MS) % batches) * size;
  return [from, from + size - 1];
}

export interface Checked {
  id: string;
  held: string;
  /** What the post says now, null when the API did not answer. */
  now: string | null;
}

/**
 * The rows whose visibility moved. When every post of a full stretch seems to
 * be gone, the lookup is broken rather than the posts, so nothing changes.
 */
export function visibilityChanges(rows: Checked[]): { id: string; now: string }[] {
  const answered = rows.filter((row): row is Checked & { now: string } => row.now !== null);
  if (answered.length >= 10 && answered.every((row) => row.now === 'private')) return [];
  return answered.filter((row) => row.now !== row.held).map(({ id, now }) => ({ id, now }));
}
