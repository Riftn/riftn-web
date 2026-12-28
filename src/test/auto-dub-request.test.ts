import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const { from, wallet } = vi.hoisted(() => ({ from: vi.fn(), wallet: vi.fn() }));
vi.mock('../../supabase/functions/_shared/transcripts.ts', () => ({
  admin: () => ({ from, storage: { from: () => ({ createSignedUploadUrl: sign }) } }),
  json: (body: unknown, status = 200) => Response.json(body, { status }),
  normalizeLang: (lang: string) => lang.split('-')[0],
  DEHUB_CDN_BASE: 'https://media.test/',
}));
vi.mock('../../supabase/functions/_shared/auth.ts', () => ({ rateLimitByIp: async () => null }));
vi.mock('../../supabase/functions/_shared/byok.ts', () => ({ optionalWallet: wallet }));

let handler: (request: Request) => Promise<Response>;
const dispatch = vi.fn(async () => new Response(null, { status: 202 }));
const sign = vi.fn(async () => ({ data: { signedUrl: 'https://media.test/upload' } }));
const upsert = vi.fn();
const update = vi.fn();
const pendingFilter = vi.fn().mockReturnThis();
let translated = true;
let won = true;
const pending = { id: 'dub', transcript_id: 't', language: 'es', status: 'pending', attempts: 0 };
let dub: Record<string, unknown> | null;
let kind: 'stage' | 'video';

beforeAll(async () => {
  vi.stubGlobal('fetch', dispatch);
  vi.stubGlobal('Deno', {
    serve: (fn: typeof handler) => { handler = fn; },
    env: { get: () => undefined },
  });
  const path = '../../supabase/functions/auto-dub/index.ts';
  await import(/* @vite-ignore */ path);
});
afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.clearAllMocks();
  wallet.mockResolvedValue('viewer');
  kind = 'stage';
  translated = won = true;
  dub = null;
  upsert.mockImplementation(() => { dub ??= pending; });
  from.mockImplementation((table: string) => {
    const rows: Record<string, unknown> = {
      video_dub_worker: { worker_url: 'https://worker.test/jobs', secret: 'fixture' },
      transcripts: { id: 't', source_kind: kind, source_ref: 'recording', source_lang: 'en', status: 'ready', visibility: 'public' },
      video_dubs: dub,
      audio_spaces: { status: 'ended', recording_url: 'https://media.test/replay' },
      transcript_translations: { status: translated ? 'ready' : 'processing', segments: [{ text: 'Hola' }] },
    };
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: rows[table] }),
      upsert, update,
    };
    update.mockReturnValue({
      eq: vi.fn().mockReturnThis(), is: pendingFilter,
      select: async () => ({ data: won ? [{ id: 'dub' }] : [] }),
    });
    return query;
  });
});

async function request(marker?: unknown) {
  const response = await handler(new Request('https://backend.test/auto-dub', {
    method: 'POST',
    // The transcript determines the source even if the caller claims otherwise.
    body: JSON.stringify({ action: 'request', transcriptId: 't', sourceKind: 'video', lang: 'ES', stageDubRequested: marker }),
  }));
  expect(response.status).toBe(200);
  return response.json();
}

function expectReadOnly() {
  for (const operation of [upsert, update, sign, dispatch]) expect(operation).not.toHaveBeenCalled();
}

it.each([undefined, null, false, 'true', 1, {}])('requires literal true for a new Stage dub (%j)', async marker => {
  expect(await request(marker)).toMatchObject({ status: 'unavailable' });
  expectReadOnly();
});

it('does not let the marker replace sign-in', async () => {
  wallet.mockResolvedValue(null);
  expect(await request(true)).toMatchObject({ status: 'unavailable' });
  expectReadOnly();
});

it.each([true, false])('plays cached Stage audio without intent (signed in %s)', async signedIn => {
  wallet.mockResolvedValue(signedIn ? 'viewer' : null);
  dub = { status: 'ready', audio_url: 'shared.m4a', provider: 'chatterbox-multilingual-v3' };
  expect(await request()).toMatchObject({ status: 'ready', audioUrl: 'shared.m4a' });
  expectReadOnly();
});

it.each(['pending', 'processing'])('leaves an existing %s Stage job in the queue', async status => {
  dub = { ...pending, status, last_attempt_at: '2020-01-01T00:00:00Z' };
  expect(await request()).toMatchObject({ status });
  expectReadOnly();
});

it('does not restart a failed Stage job on a passive lookup', async () => {
  dub = { ...pending, status: 'failed', attempts: 1 };
  expect(await request()).toMatchObject({ status: 'unavailable' });
  expectReadOnly();
});

it.each(['stage', 'video'] as const)('dispatches an authorized %s request to its worker', async source => {
  kind = source;
  expect(await request(source === 'stage' ? true : undefined)).toMatchObject({ status: 'processing', submit: 'submitted' });
  expect(upsert).toHaveBeenCalledWith({ transcript_id: 't', language: 'es' }, expect.objectContaining({ ignoreDuplicates: true }));
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(dispatch).toHaveBeenCalledWith(source === 'stage' ? 'https://worker.test/stage-jobs' : 'https://worker.test/jobs', expect.anything());
});

it('keeps a Stage request eligible for the drain while translation finishes', async () => {
  translated = false;
  expect(await request(true)).toMatchObject({ status: 'pending', submit: 'waiting-translation' });
  expect(update).toHaveBeenCalledExactlyOnceWith({ last_attempt_at: expect.any(String) });
  expect(pendingFilter).toHaveBeenCalledWith('last_attempt_at', null);
  expect(sign).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
});

it('recovers an unattempted row only on an explicit Stage request', async () => {
  dub = { ...pending, last_attempt_at: null };
  expect(await request()).toMatchObject({ status: 'unavailable' });
  expectReadOnly();
  expect(await request(true)).toMatchObject({ status: 'processing' });
  expect(dispatch).toHaveBeenCalledTimes(1);
});

it.each(['queued', 'concurrent'])('does not resubmit a %s Stage request', async scenario => {
  dub = { ...pending, last_attempt_at: scenario === 'queued' ? '2026-01-01T00:00:00Z' : null };
  won = false;
  expect(await request(true)).toMatchObject({ status: 'pending' });
  expect(update).toHaveBeenCalledTimes(scenario === 'queued' ? 0 : 1);
  expect(sign).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
});
