import type { GenerationJob } from '@/store/generationStore';

/** Fewer finished ones than this say nothing about the next. */
const ENOUGH = 2;

/**
 * How long this kind of work usually takes this person, in seconds, from their
 * own finished runs on the same model. Null until there are enough to go by:
 * nothing upstream reports progress, so there is no other honest number.
 */
export function usualSeconds(jobs: GenerationJob[], job: Pick<GenerationJob, 'kind' | 'model'>): number | null {
  const took: number[] = [];
  for (const done of jobs) {
    if (done.status !== 'done' || done.kind !== job.kind || done.model !== job.model || !done.finishedAt) continue;
    const seconds = (done.finishedAt - done.createdAt) / 1000;
    // Longer than a render may run: the page was closed and came back for it.
    if (seconds >= 1 && seconds <= 900) took.push(seconds);
    if (took.length === 12) break;
  }
  if (took.length < ENOUGH) return null;
  took.sort((a, b) => a - b);
  return took[Math.floor(took.length / 2)];
}

/** "20 seconds", "2 minutes", in the reader's language and rounded to what a guess is worth. */
export function roughTime(seconds: number, language: string): string {
  const [value, unit] = seconds < 55 ? [Math.max(5, Math.round(seconds / 5) * 5), 'second'] : [Math.max(1, Math.round(seconds / 60)), 'minute'];
  try {
    return new Intl.NumberFormat(language, { style: 'unit', unit, unitDisplay: 'long' }).format(value);
  } catch {
    return new Intl.NumberFormat('en', { style: 'unit', unit, unitDisplay: 'long' }).format(value);
  }
}
