/**
 * Where to read a fal queue request back from.
 *
 * fal serves status and result under the model's owner/app root, not the full
 * endpoint path the job was submitted to — its own client strips the path the
 * same way. A render sent to `bytedance/seedance-2.5/text-to-video` is read
 * back from `queue.fal.run/bytedance/seedance-2.5/requests/<id>`. Polls built
 * from the full path are what left a paid render sitting in "starting".
 *
 * The submit response carries the exact URLs, so they are stored on the ticket
 * and preferred. The owner/app root only serves tickets written before that.
 */
export function falQueueUrls(
  appId: string,
  requestId: string,
  stored?: { statusUrl?: unknown; responseUrl?: unknown } | null,
): { statusUrl: string; responseUrl: string } {
  const root = `https://queue.fal.run/${appId.split('/').slice(0, 2).join('/')}/requests/${requestId}`;
  return {
    statusUrl: falQueueUrl(stored?.statusUrl) ?? `${root}/status`,
    responseUrl: falQueueUrl(stored?.responseUrl) ?? root,
  };
}

/** The FAL_KEY goes with every poll, so only fal's own queue host is accepted. */
function falQueueUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'queue.fal.run' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Why a render came back with nothing. The site has its own words for each. */
export type RefusedReason = 'picture-unreadable' | 'picture-too-small' | 'picture-too-large' | 'not-allowed' | 'refused';

const REASONS: Record<string, RefusedReason> = {
  image_load_error: 'picture-unreadable',
  unsupported_image_format: 'picture-unreadable',
  file_download_error: 'picture-unreadable',
  image_too_small: 'picture-too-small',
  image_too_large: 'picture-too-large',
  file_too_large: 'picture-too-large',
  content_policy_violation: 'not-allowed',
};

const WORDS: Record<RefusedReason, string> = {
  'picture-unreadable': 'The model could not read this picture. Try a JPG or PNG',
  'picture-too-small': 'This picture is too small for the model. Try a bigger one',
  'picture-too-large': 'This picture is too big for the model. Try a smaller one',
  'not-allowed': "The model's safety rules blocked this one. Try other words or another picture",
  refused: 'The model could not make this one. Try again, or pick another model',
};

export type FalReading =
  | { status: 'starting' | 'processing' }
  | { status: 'succeeded'; result: Record<string, unknown> }
  | { status: 'failed'; error: string; reason: RefusedReason; providerError: { type: string; message: string } };

/** A refusal in our words, with fal's own kept beside it for whoever looks into it. */
export function falRefusal(status: { error?: unknown; error_type?: unknown }, body: unknown): Extract<FalReading, { status: 'failed' }> {
  const detail = (body as { detail?: unknown } | null)?.detail;
  const first = (Array.isArray(detail) ? detail[0] : undefined) as { type?: unknown; msg?: unknown } | undefined;
  const type = String(first?.type ?? (body as { error_type?: unknown } | null)?.error_type ?? status.error_type ?? 'unknown').slice(0, 80);
  const message = String(first?.msg ?? (typeof detail === 'string' ? detail : undefined) ?? status.error ?? '').slice(0, 300);
  const reason = REASONS[type] ?? 'refused';
  return { status: 'failed', error: WORDS[reason], reason, providerError: { type, message } };
}

/**
 * Where a queued request stands. fal has no FAILED: a refused request is
 * COMPLETED with an `error`, and its result answers with the error itself.
 * Read as a finished render, that threw on every poll, so nothing ever settled
 * and the tokens stayed held for six hours.
 */
export async function readFalQueue(falKey: string, urls: { statusUrl: string; responseUrl: string }): Promise<FalReading> {
  const headers = { Authorization: `Key ${falKey}` };
  const asked = await fetch(urls.statusUrl, { headers });
  if (!asked.ok) throw new Error(`fal.ai status error (${asked.status}): ${await asked.text()}`);
  const status = await asked.json() as { status?: string; error?: unknown; error_type?: unknown };
  if (status.status === 'IN_QUEUE') return { status: 'starting' };
  if (status.status !== 'COMPLETED' && status.status !== 'FAILED') return { status: 'processing' };

  const answer = await fetch(urls.responseUrl, { headers });
  if (answer.ok && !status.error && status.status === 'COMPLETED') return { status: 'succeeded', result: await answer.json() };
  const text = await answer.text();
  // Without fal's word that the request failed, only an answer about the request
  // itself counts as one. Anything else is a bad moment, so ask again later.
  if (!status.error && status.status === 'COMPLETED' && ![400, 413, 415, 422].includes(answer.status)) {
    throw new Error(`fal.ai result error (${answer.status}): ${text}`);
  }
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* Not every refusal is JSON. */ }
  const refusal = falRefusal(status, body);
  console.warn('[fal] refused', urls.responseUrl, answer.status, JSON.stringify(refusal.providerError));
  return refusal;
}
