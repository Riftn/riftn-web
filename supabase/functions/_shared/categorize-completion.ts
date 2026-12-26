import { aiChat } from './ai-chat.ts';
import { tryFree } from './free-models.ts';
import { createUsageMeter } from './ai-usage.ts';

export class CategorizationUnavailable extends Error {
  constructor() { super('Categorization providers unavailable; post remains pending'); }
}

/** Riftn's own OpenAI account, for a person waiting on the answer. */
const PAID_MODEL = 'openai/gpt-6-luna';

/**
 * Free models only, unless the caller opts in to `paidFallback`. The automatic
 * pass never does: a post nobody could read is simply retried later.
 */
export async function categorizeCompletion(
  body: Record<string, unknown>,
  publicContent: boolean,
  paidFallback = false,
): Promise<Response | null> {
  const free = await freeCompletion(body, publicContent);
  if (free || !paidFallback) return free;
  try {
    const paid = await aiChat({ ...body, model: PAID_MODEL }, {
      label: 'categorize', expectToolCall: 'categorize_post', noFree: true,
      signal: AbortSignal.timeout(30_000),
    });
    if (paid.ok) return paid;
    console.warn(`categorize: paid model answered ${paid.status}`);
    await paid.body?.cancel().catch(() => {});
  } catch {
    console.warn('categorize: paid model unreachable');
  }
  return null;
}

async function freeCompletion(
  body: Record<string, unknown>,
  publicContent: boolean,
): Promise<Response | null> {
  const meter = createUsageMeter('categorize', 'free-categorization');
  try {
    return await tryFree(body, {
      label: 'categorize', expectToolCall: 'categorize_post',
      publicContent, allowVision: true, textAlsoOnVision: true, meter,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      console.warn('categorize: provider deadline exceeded');
      return null;
    }
    throw error;
  } finally {
    meter.flush();
  }
}
