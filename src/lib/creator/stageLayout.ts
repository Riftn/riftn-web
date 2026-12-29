import type { GenerationJob } from '@/store/generationStore';

/** As many as one press of Create can start. */
export const STAGE_SEATS = 4;
export const STAGE_GAP = 8;
/** Sound and transcripts have no picture: a low band is enough. */
const NO_PICTURE = 3.4;

type StageJob = Pick<GenerationJob, 'id' | 'status' | 'hidden' | 'createdAt' | 'finishedAt'>;

/**
 * Who is on the stage next. A new run takes it over from finished pictures; one
 * still being made keeps its place; a run that was already waiting in the row
 * below never pushes off a picture that has only just come.
 */
export function nextOnStage(shown: readonly string[], jobs: readonly StageJob[]): string[] {
  const known = new Map(jobs.filter((job) => !job.hidden).map((job) => [job.id, job]));
  const stay = shown.filter((id) => known.has(id) && known.get(id)!.status !== 'cancelled');
  const busy = stay.filter((id) => known.get(id)!.status === 'running');
  const ended = Math.max(0, ...stay.map((id) => (known.get(id)!.status === 'running' ? 0 : known.get(id)!.finishedAt ?? 0)));
  const fresh = [...known.values()]
    .filter((job) => job.status === 'running' && !stay.includes(job.id) && job.createdAt >= ended)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((job) => job.id);
  if (!fresh.length || busy.length >= STAGE_SEATS) return stay;
  return [...busy, ...fresh].slice(0, STAGE_SEATS);
}

/** "w:h" as a number. Null for work that ends in no picture. */
export function jobRatio(job: Pick<GenerationJob, 'kind' | 'aspect'>): number | null {
  if (job.kind === 'audio') return null;
  const [w, h] = job.aspect.split(':').map(Number);
  if (w > 0 && h > 0) return w / h;
  return job.kind === 'video' ? 16 / 9 : 1;
}

export interface StageCell {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The seats, in CSS pixels, for a stage this wide in a window this tall. */
export function stageLayout(seats: number, ratio: number | null, width: number, windowHeight: number): { height: number; cells: StageCell[] } {
  const phone = width < 600;
  const rows = phone && seats > 2 ? 2 : 1;
  const columns = Math.ceil(seats / rows);
  const tallest = Math.max(220, Math.min(560, windowHeight * 0.6));
  const cellWidth = (width - STAGE_GAP * (columns - 1)) / columns;
  const shape = ratio ?? NO_PICTURE;
  const lowest = seats > 1 ? 132 : 200;
  const row = Math.round(Math.max(lowest, Math.min((tallest - STAGE_GAP * (rows - 1)) / rows, cellWidth / shape)));
  const cells = Array.from({ length: seats }, (_, n) => {
    const column = n % columns;
    const line = Math.floor(n / columns);
    // An odd one out takes the rest of its row.
    const last = n === seats - 1;
    const left = Math.round(column * (cellWidth + STAGE_GAP));
    const right = last ? width : Math.round(column * (cellWidth + STAGE_GAP) + cellWidth);
    return { left, top: line * (row + STAGE_GAP), width: right - left, height: row };
  });
  return { height: rows * row + STAGE_GAP * (rows - 1), cells };
}
