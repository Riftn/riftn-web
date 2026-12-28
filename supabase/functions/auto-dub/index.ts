// deno-lint-ignore-file no-explicit-any
//
// Auto-dub: dubbed audio for video posts, in the speaker's own voice.
//
// The transcript stack already produces the words (`transcripts`) and the
// translated words (`transcript_translations`), so a dub is only the missing
// third step — speech. That step runs on a rented GPU, not here: this function
// decides WHAT to dub, hands the worker a self-contained job, and records the
// answer. The worker holds no database key; it uploads through a signed URL
// minted per job and reports back with a shared secret.
//
// Entry points, one file:
//   {}                                    the sweep, on cron every 10 minutes
//   { action: 'request', transcriptId | tokenId, lang }
//                                         a viewer asking for a language now
//                                         Stage creation requires stageDubRequested: true
//   { action: 'complete', secret, dubId, ok, path | error }
//                                         the worker reporting a finished job,
//                                         which also sends it the next in line
//   { action: 'upload', secret, dubId, jobId }
//                                         the worker renewing its upload URL
//   { action: 'drain' }                   the line's own cron, every 10 minutes
import { admin, corsHeaders, json, normalizeLang, parseTarget, DEHUB_CDN_BASE } from '../_shared/transcripts.ts';
import { rateLimitByIp } from '../_shared/auth.ts';
import { optionalWallet } from '../_shared/byok.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RUNPOD_API_KEY = Deno.env.get('RUNPOD_API_KEY') ?? '';
const RUNPOD_ENDPOINT_ID = Deno.env.get('RUNPOD_DUB_ENDPOINT_ID') ?? '';
const WORKER_SECRET = Deno.env.get('DUB_WORKER_SECRET') ?? '';
const WORKER_URL = Deno.env.get('DUB_WORKER_URL') ?? '';
const PROVIDER = 'chatterbox-multilingual-v3';
const BUCKET = 'video-dubs';
/** Without a worker nothing ever leaves `pending`, so opening rows only grows
 *  a queue nobody drains. Players speak dubs on-device in the meantime. */
type WorkerConfig = { url: string; secret: string; key: string; endpoint: string; configured: boolean };
let workerCache: { value: WorkerConfig; expires: number } | null = null;
async function workerConfig(db: any): Promise<WorkerConfig> {
  if (workerCache && workerCache.expires > Date.now()) return workerCache.value;
  const { data } = await db.from('video_dub_worker').select('worker_url, secret, runpod_api_key, runpod_endpoint_id').eq('id', 1).maybeSingle();
  const rawUrl = WORKER_URL || data?.worker_url || '';
  const url = rawUrl.startsWith('https://') ? rawUrl : '';
  const secret = WORKER_SECRET || data?.secret || '';
  const key = RUNPOD_API_KEY || data?.runpod_api_key || '';
  const endpoint = RUNPOD_ENDPOINT_ID || data?.runpod_endpoint_id || '';
  const value = { url, secret, key, endpoint, configured: !!secret && (!!url || (!!key && !!endpoint)) };
  workerCache = { value, expires: Date.now() + 60_000 };
  return value;
}

/** Every language the synthesiser speaks. The picker offers more; a language
 *  outside this set can have subtitles but not a voice. */
export const DUB_LANGS = [
  'ar', 'da', 'de', 'el', 'en', 'es', 'fi', 'fr', 'he', 'hi', 'it', 'ja', 'ko', 'ms', 'nl', 'no', 'pl', 'pt', 'ru', 'sv', 'sw', 'tr', 'zh',
];
/** Filled for every eligible video without anybody asking. */
const AUTO_LANGS = (Deno.env.get('DUB_AUTO_LANGS') || 'en,es,pt,fr,de,ar,hi,zh')
  .split(',').map((s) => s.trim()).filter((l) => DUB_LANGS.includes(l));
/** Sweeper ceiling. Longer videos are still dubbed, but only on request. */
const MAX_AUTO_SECONDS = Number(Deno.env.get('DUB_MAX_SECONDS') || 180);
const MAX_REQUEST_SECONDS = 900;

const SWEEP_BUDGET = 20;
/** How many recent transcripts the sweep opens rows for per run. */
const SWEEP_SCAN = 40;
const MAX_ATTEMPTS = 4;
/** A fifteen-minute video can take hours on the CPU host. Calling a render
 *  stale any sooner hands its row to a second attempt and drops the first
 *  one's audio when it reports back. */
const STALE_PROCESSING_MS = 6 * 60 * 60 * 1000;
/** Dubs handed over each time the worker reports a finished one. */
const DRAIN_BUDGET = 2;
const DRAIN_SCAN = 60;
/** Sort value for a recording whose length was never measured. */
const UNKNOWN_SECONDS = 24 * 60 * 60;
/** Backoff after a failed attempt: 10 min, 1 h, 6 h. */
const RETRY_MS = [10, 60, 360].map((m) => m * 60 * 1000);

interface DubRow {
  id: string;
  transcript_id: string;
  language: string;
  status: string;
  attempts: number;
  last_attempt_at: string | null;
  updated_at: string;
  job_id?: string | null;
  /** A finished dub whose audio should be made again (its lines were fixed,
   *  or a better voice sample is now possible). It stays `ready` and keeps
   *  playing the audio it has until the new render lands. */
  needs_redo?: boolean;
}
const ROW = 'id, transcript_id, language, status, attempts, last_attempt_at, updated_at, job_id, needs_redo';
const WAITING = { submitted: 0, busy: 0, skipped: 0, error: 0, 'waiting-translation': 0 };

function retryable(row: DubRow): boolean {
  if (row.attempts >= MAX_ATTEMPTS) return false;
  if (row.status === 'ready') return false;
  const since = Date.now() - (row.last_attempt_at ? Date.parse(row.last_attempt_at) : 0);
  if (row.status === 'processing') return since > STALE_PROCESSING_MS;
  if (row.status === 'failed') return since > (RETRY_MS[Math.min(row.attempts - 1, RETRY_MS.length - 1)] ?? RETRY_MS[2]);
  return row.status === 'pending';
}

function publicUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

/* ─────────────────────────────── submit ─────────────────────────────────── */

/** `busy`: the worker has no free place. The row stays in line, costs no
 *  attempt, and goes out again when the worker next reports a finished dub. */
type Submit = 'submitted' | 'waiting-translation' | 'skipped' | 'busy' | 'error';

/**
 * Hand one row to the worker. Returns without spending anything when the
 * translation is not there yet — it kicks one off and the next sweep finds it.
 */
async function submit(db: any, row: DubRow, worker: WorkerConfig): Promise<Submit> {
  if (!worker.configured) {
    console.warn('auto-dub: worker not configured');
    return 'error';
  }

  const { data: t } = await db
    .from('transcripts')
    .select('id, source_kind, source_ref, status, source_lang, duration_seconds, segments, visibility, speaker_map')
    .eq('id', row.transcript_id)
    .maybeSingle();
  if (!t || t.status !== 'ready' || t.visibility !== 'public' || !['video', 'stage'].includes(t.source_kind)) {
    await db.from('video_dubs').update({ status: 'failed', error: 'transcript not dubbable', attempts: MAX_ATTEMPTS }).eq('id', row.id);
    return 'skipped';
  }

  let sourceUrl = `${DEHUB_CDN_BASE}videos/${t.source_ref}.mp4`;
  const cloneSpeakers: string[] = [];
  if (t.source_kind === 'stage') {
    const { data: stage } = await db.from('audio_spaces').select('recording_url, status').eq('id', t.source_ref).maybeSingle();
    if (!stage?.recording_url || stage.status !== 'ended') return 'skipped';
    sourceUrl = stage.recording_url;
    const entries = Object.entries(t.speaker_map ?? {}) as [string, { wallet?: string }][];
    const wallets = entries.map(([, entry]) => entry.wallet?.toLowerCase()).filter(Boolean);
    if (wallets.length) {
      const { data: voices } = await db.from('custom_voices').select('wallet_address').eq('is_stage_voice', true).in('wallet_address', wallets);
      const consented = new Set((voices ?? []).map((voice: { wallet_address: string }) => voice.wallet_address.toLowerCase()));
      cloneSpeakers.push(...entries.filter(([, entry]) => entry.wallet && consented.has(entry.wallet.toLowerCase())).map(([id]) => id));
    }
  }

  const { data: tr } = await db
    .from('transcript_translations')
    .select('status, segments')
    .eq('transcript_id', row.transcript_id)
    .eq('language', row.language)
    .maybeSingle();

  if (tr?.status !== 'ready') {
    // The caption path owns translation. Reuse that exact regional-language
    // row instead of starting another translation or waking the disabled sweep.
    return 'waiting-translation';
  }

  const jobId = crypto.randomUUID();
  const path = `${row.id}/${jobId}.m4a`;
  const { data: signed, error: signErr } = await db.storage
    .from(BUCKET)
    .createSignedUploadUrl(path, { upsert: true });
  if (signErr || !signed?.signedUrl) {
    console.error('signed upload url failed', signErr);
    return 'error';
  }

  // Compare-and-set before dispatch: several viewers can request the same dub.
  const redo = row.status === 'ready';
  const taken = { job_id: jobId, provider: PROVIDER, attempts: row.attempts + 1, last_attempt_at: new Date().toISOString() };
  const claim = db.from('video_dubs')
    .update(redo ? taken : { ...taken, status: 'processing', error: null })
    .eq('id', row.id).eq('status', row.status).eq('attempts', row.attempts);
  const { data: claimed, error: claimError } = await (redo ? claim.eq('needs_redo', true) : claim).select('id');
  if (claimError) return 'error';
  if (!claimed?.length) return 'skipped';

  const input = {
    dubId: row.id,
    jobId,
    path,
    lang: row.language.split('-')[0],
    sourceLang: normalizeLang(t.source_lang) ?? 'en',
    videoUrl: sourceUrl,
    sourceKind: t.source_kind,
    cloneSpeakers,
    segments: tr.segments ?? [],
    sourceSegments: t.segments ?? [],
    uploadUrl: signed.signedUrl,
    callbackUrl: `${SUPABASE_URL}/functions/v1/auto-dub`,
    secret: worker.secret,
  };

  let res: Response;
  try {
    const destination = t.source_kind === 'stage' && worker.url
      ? worker.url.replace(/\/jobs\/?$/, '/stage-jobs') : worker.url;
    res = await fetch(destination || `https://api.runpod.ai/v2/${worker.endpoint}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${worker.url ? worker.secret : worker.key}` },
    body: JSON.stringify({ input }),
    signal: AbortSignal.timeout(20000),
    });
  } catch {
    // The worker may have accepted a request whose response was lost. Keep
    // the claim until its callback or expiry instead of duplicating synthesis.
    return 'submitted';
  }
  if (!res.ok) {
    await res.body?.cancel();
    console.error(`dub worker ${res.status}`);
    const mine = () => db.from('video_dubs');
    if (res.status >= 500) {
      // Busy or restarting. Give the row back as it was claimed, with no
      // attempt spent. A quiet render keeps its job id so its own callback can
      // still land; a redo goes on playing the audio it has.
      const held = row.status !== 'pending';
      await mine().update({
        status: held ? row.status : 'pending',
        job_id: held ? row.job_id ?? null : null,
        attempts: row.attempts,
        last_attempt_at: held ? row.last_attempt_at : new Date().toISOString(),
      }).eq('id', row.id).eq('job_id', jobId);
      return 'busy';
    }
    // A refused redo keeps its audio; the spent attempt is what stops it looping.
    if (!redo) {
      await mine().update({ status: 'failed', error: `dub worker ${res.status}` })
        .eq('id', row.id).eq('job_id', jobId).eq('status', 'processing');
    }
    return 'error';
  }
  await res.body?.cancel();
  return 'submitted';
}

/* ─────────────────────────────── the line ───────────────────────────────── */

/**
 * Hand the worker its next dubs. Runs whenever the worker reports one finished,
 * so the line moves without a cron. A row is in line when a viewer asked for
 * it and the worker had no room (`pending` with an attempt time), or when its
 * render went quiet. Shortest videos go first: one long render would otherwise
 * hold every short one behind it for hours.
 */
async function drain(db: any, worker: WorkerConfig): Promise<Record<string, number>> {
  const sent: Record<string, number> = { ...WAITING };
  if (!worker.configured) return sent;
  // Before the line existed a busy worker failed the row and spent an attempt.
  await db.from('video_dubs').update({ status: 'pending', attempts: 0, error: null })
    .eq('status', 'failed').like('error', 'dub worker 5%');
  const staleBefore = new Date(Date.now() - STALE_PROCESSING_MS).toISOString();
  // A last attempt that never reported back is over. Left as `processing`, the
  // player says the dub is on its way for good.
  await db.from('video_dubs').update({ status: 'failed', error: 'no answer after the last attempt' })
    .eq('status', 'processing').lt('last_attempt_at', staleBefore).gte('attempts', MAX_ATTEMPTS);
  if ((await freePlaces(worker)) === 0) return { ...sent, busy: 1 };

  const [waiting, quiet, redo] = await Promise.all([
    db.from('video_dubs').select(ROW).eq('status', 'pending').not('last_attempt_at', 'is', null)
      .lt('attempts', MAX_ATTEMPTS).order('last_attempt_at', { ascending: false }).limit(DRAIN_SCAN),
    db.from('video_dubs').select(ROW).eq('status', 'processing').lt('last_attempt_at', staleBefore)
      .lt('attempts', MAX_ATTEMPTS).order('last_attempt_at', { ascending: false }).limit(10),
    // `last_attempt_at` moves when a redo is handed over, which keeps it from
    // being handed over twice while it renders.
    db.from('video_dubs').select(ROW).eq('status', 'ready').eq('needs_redo', true)
      .lt('attempts', MAX_ATTEMPTS).or(`last_attempt_at.is.null,last_attempt_at.lt."${staleBefore}"`)
      .order('updated_at', { ascending: false }).limit(DRAIN_SCAN),
  ]);
  const asked = [...(waiting.data ?? []), ...(quiet.data ?? [])] as DubRow[];
  const again = (redo.data ?? []) as DubRow[];
  if (!asked.length && !again.length) return sent;

  const { data: lengths } = await db.from('transcripts').select('id, duration_seconds, source_kind')
    .in('id', [...new Set([...asked, ...again].map((row) => row.transcript_id))]);
  // A length nobody measured (stage recordings) counts as long, not as zero:
  // an hours-long stage must not jump ahead of every short video.
  const seconds = new Map<string, number>((lengths ?? []).map((t: any) => [t.id, Number(t.duration_seconds) > 0 ? Number(t.duration_seconds) : UNKNOWN_SECONDS]));
  const stage = new Set<string>((lengths ?? []).filter((t: any) => t.source_kind === 'stage').map((t: any) => t.id));
  // Stable sort: equal lengths keep the most recently asked for first.
  const shortestFirst = (a: DubRow, b: DubRow) => (seconds.get(a.transcript_id) ?? UNKNOWN_SECONDS) - (seconds.get(b.transcript_id) ?? UNKNOWN_SECONDS);
  // A viewer is waiting on the first group. A redo still has its old audio
  // playing until its turn comes, so it goes after them.
  const rows = [...asked.sort(shortestFirst), ...again.sort(shortestFirst)];

  // Videos and stages render on separate workers. One being full says nothing
  // about the other, so a busy stage worker never holds the video line.
  const full = new Set<'video' | 'stage'>();
  let tried = 0;
  for (const row of rows) {
    if (sent.submitted >= DRAIN_BUDGET || tried >= DRAIN_BUDGET * 6) break;
    const kind = stage.has(row.transcript_id) ? 'stage' : 'video';
    if (full.has(kind)) continue;
    tried++;
    const result = await submit(db, row, worker);
    sent[result]++;
    if (result === 'busy') {
      full.add(kind);
      if (full.size === 2) break;
    } else if (result === 'error' && sent.error >= 2) break;
  }
  return sent;
}

/** Places the worker has open, or null when it does not say (an older build,
 *  or the RunPod queue, which takes whatever it is given). */
async function freePlaces(worker: WorkerConfig): Promise<number | null> {
  if (!worker.url) return null;
  try {
    const res = await fetch(worker.url.replace(/\/jobs\/?$/, '/'), { signal: AbortSignal.timeout(5000) });
    const free = res.ok ? (await res.json())?.dubFree : null;
    return typeof free === 'number' ? free : null;
  } catch {
    return null;
  }
}

/** The worker frees its place a moment after it reports, so wait for that. */
function drainSoon(db: any, worker: WorkerConfig) {
  const work = new Promise((resolve) => setTimeout(resolve, 5000))
    .then(() => drain(db, worker))
    .catch((error) => console.error('auto-dub drain failed', error));
  // @ts-ignore EdgeRuntime is provided by Supabase
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work);
}

/* ─────────────────────────────── sweep ──────────────────────────────────── */

async function sweep(db: any, worker: WorkerConfig) {
  if (!worker.configured) return { opened: 0, considered: 0, idle: 'worker not configured' };

  /* 1. open rows for recent, short, public videos in the auto languages */
  const { data: recent } = await db
    .from('transcripts')
    .select('id, source_lang, duration_seconds')
    .eq('source_kind', 'video')
    .eq('status', 'ready')
    .eq('visibility', 'public')
    .not('source_lang', 'is', null)
    .lte('duration_seconds', MAX_AUTO_SECONDS)
    .gt('duration_seconds', 2)
    .order('updated_at', { ascending: false })
    .limit(SWEEP_SCAN);

  const wanted: { transcript_id: string; language: string }[] = [];
  for (const t of recent ?? []) {
    const src = normalizeLang(t.source_lang);
    for (const lang of AUTO_LANGS) {
      if (lang === src) continue;
      wanted.push({ transcript_id: t.id, language: lang });
    }
  }
  if (wanted.length) {
    // ignoreDuplicates: existing rows keep their status and attempts.
    await db.from('video_dubs').upsert(wanted, { onConflict: 'transcript_id,language', ignoreDuplicates: true });
  }

  /* 2. work the queue: oldest attempt first, newest rows first among fresh ones */
  const { data: queue } = await db
    .from('video_dubs')
    .select(ROW)
    .in('status', ['pending', 'processing', 'failed'])
    .lt('attempts', MAX_ATTEMPTS)
    .order('last_attempt_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: false })
    .limit(SWEEP_BUDGET * 4);

  const results: Record<Submit, number> = { submitted: 0, 'waiting-translation': 0, skipped: 0, busy: 0, error: 0 };
  let considered = 0;
  for (const row of (queue ?? []) as DubRow[]) {
    if (results.submitted >= SWEEP_BUDGET) break;
    if (!retryable(row)) continue;
    considered++;
    const r = await submit(db, row, worker);
    results[r]++;
    if (r === 'busy') break; // no room; the line moves when the worker reports back
    if (r === 'error' && results.error >= 3) break; // the worker is down; stop burning attempts
  }
  return { opened: wanted.length, considered, ...results };
}

/* ─────────────────────────────── request ────────────────────────────────── */

async function request(db: any, body: any, worker: WorkerConfig, signedIn: boolean) {
  const lang = String(body?.lang ?? '').trim().toLowerCase().replace(/_/g, '-');
  if (!/^[a-z]{2}(-[a-z0-9]{2,8}){0,2}$/.test(lang) || lang.length > 16 || !DUB_LANGS.includes(lang.split('-')[0])) return json({ error: 'unsupported dub language' }, 400);

  const transcriptId = typeof body?.transcriptId === 'string' ? body.transcriptId : null;
  const target = transcriptId ? null : parseTarget(body);
  if (!transcriptId && !target) return json({ error: 'transcriptId or tokenId required' }, 400);

  const lookup = db.from('transcripts').select('id, status, source_lang, duration_seconds, visibility, source_kind');
  const { data: t } = await (transcriptId
    ? lookup.eq('id', transcriptId)
    : lookup.eq('source_kind', 'video').eq('source_ref', target!.ref)
  ).maybeSingle();
  if (!t || !['video', 'stage'].includes(t.source_kind)) return json({ error: 'no playable transcript' }, 404);
  if (t.status !== 'ready') return json({ ok: true, status: 'no-transcript' }, 409);
  if (t.visibility !== 'public') return json({ error: 'only public videos can use the shared dub cache' }, 403);
  if (normalizeLang(t.source_lang) === normalizeLang(lang)) return json({ ok: true, status: 'same-as-source' });
  if (Number(t.duration_seconds ?? 0) > (t.source_kind === 'stage' ? 7200 : MAX_REQUEST_SECONDS)) return json({ ok: true, status: 'too-long' });

  if (!worker.configured) return json({ ok: true, status: 'unavailable' });
  // Older Stage clients also call this endpoint for transcript preferences.
  // Keep those requests read-only, even for signed-in viewers. The queue
  // continues to handle work already accepted for this recording.
  const stageLookup = t.source_kind === 'stage' && body.stageDubRequested !== true;
  if (!signedIn || stageLookup) {
    const { data: made } = await db.from('video_dubs').select('status, audio_url, provider, last_attempt_at')
      .eq('transcript_id', t.id).eq('language', lang).maybeSingle();
    if (made?.status === 'ready' && made.provider === PROVIDER) return json({ ok: true, status: 'ready', audioUrl: made.audio_url });
    // A dub somebody signed in already asked for is on its way for everyone:
    // rendering, or waiting in the line.
    const coming = made?.status === 'processing' || (made?.status === 'pending' && !!made.last_attempt_at);
    return json({ ok: true, status: coming ? made.status : 'unavailable' });
  }
  await db.from('video_dubs')
    .upsert({ transcript_id: t.id, language: lang }, { onConflict: 'transcript_id,language', ignoreDuplicates: true });
  const { data: row } = await db
    .from('video_dubs')
    .select(`${ROW}, audio_url, provider`)
    .eq('transcript_id', t.id)
    .eq('language', lang)
    .maybeSingle();
  if (!row) return json({ error: 'could not open dub row' }, 500);
  if (row.status === 'ready' && row.provider === PROVIDER) return json({ ok: true, status: 'ready', audioUrl: row.audio_url });
  if (row.status === 'ready') return json({ ok: true, status: 'unavailable' });
  if (!retryable(row)) return json({ ok: true, status: row.status });

  if (t.source_kind === 'stage' && row.status === 'pending') {
    // Register the viewer's request before checking the translation. The
    // drain can then pick it up even if the viewer leaves before it is ready.
    // Only the first viewer should try immediate dispatch.
    if (row.last_attempt_at) return json({ ok: true, status: 'pending' });
    const { data: queued, error } = await db.from('video_dubs')
      .update({ last_attempt_at: new Date().toISOString() })
      .eq('id', row.id).eq('status', 'pending').is('last_attempt_at', null)
      .select('id');
    if (error) return json({ error: 'could not queue Stage dub' }, 500);
    if (!queued?.length) return json({ ok: true, status: 'pending' });
  }

  const r = await submit(db, row, worker);
  const status = r === 'error' ? 'failed' : r === 'waiting-translation' || r === 'busy' ? 'pending' : 'processing';
  return json({ ok: true, status, submit: r });
}

/* ─────────────────────────────── complete ───────────────────────────────── */

async function complete(db: any, body: any, worker: WorkerConfig) {
  if (!worker.secret || body?.secret !== worker.secret) return json({ error: 'forbidden' }, 403);
  const dubId = String(body?.dubId ?? '');
  const jobId = String(body?.jobId ?? '');
  if (!dubId || !jobId) return json({ error: 'dubId and jobId required' }, 400);
  const expectedPath = `${dubId}/${jobId}.m4a`;
  const row = await currentAttempt(db, dubId, jobId);
  // Not this row's current attempt: a newer one replaced it. Nothing to save,
  // but the worker is free again.
  if (!row) {
    drainSoon(db, worker);
    return json({ ok: true });
  }

  if (body?.ok === true && typeof body?.path === 'string') {
    if (body.path !== expectedPath) return json({ error: 'unexpected audio path' }, 400);
    const { error } = await db.from('video_dubs').update({
      status: 'ready',
      audio_url: publicUrl(body.path),
      voice: body?.voice === 'stock' ? 'stock' : 'cloned',
      duration_seconds: Number.isFinite(Number(body?.durationSeconds)) ? Math.round(Number(body.durationSeconds)) : null,
      error: null,
      needs_redo: false,
    }).eq('id', dubId).eq('job_id', jobId).eq('status', row.status);
    if (error) return json({ error: 'could not save dub' }, 500);
    drainSoon(db, worker);
    return json({ ok: true });
  }

  // A redo that failed keeps the audio it already had.
  if (row.status === 'processing') {
    const { error } = await db.from('video_dubs').update({
      status: 'failed',
      error: String(body?.error ?? 'worker failed').slice(0, 500),
    }).eq('id', dubId).eq('job_id', jobId).eq('status', 'processing');
    if (error) return json({ error: 'could not save dub failure' }, 500);
  } else {
    console.error(`dub redo failed: ${String(body?.error ?? 'worker failed').slice(0, 200)}`);
  }
  drainSoon(db, worker);
  return json({ ok: true });
}

/** The row an attempt belongs to while that attempt is still the current one:
 *  a first render in `processing`, or a redo of a `ready` dub. */
async function currentAttempt(db: any, dubId: string, jobId: string): Promise<{ status: string } | null> {
  const { data } = await db.from('video_dubs').select('status, needs_redo')
    .eq('id', dubId).eq('job_id', jobId).maybeSingle();
  if (data?.status === 'processing' || (data?.status === 'ready' && data.needs_redo === true)) return { status: data.status };
  return null;
}

/**
 * A signed upload URL lasts two hours and a long render outlives it. The
 * worker asks for a new one for the attempt it is still holding.
 */
async function freshUpload(db: any, body: any, worker: WorkerConfig) {
  if (!worker.secret || body?.secret !== worker.secret) return json({ error: 'forbidden' }, 403);
  const dubId = String(body?.dubId ?? '');
  const jobId = String(body?.jobId ?? '');
  if (!dubId || !jobId) return json({ error: 'dubId and jobId required' }, 400);
  if (!(await currentAttempt(db, dubId, jobId))) return json({ error: 'no such attempt' }, 404);
  const { data: signed, error } = await db.storage.from(BUCKET)
    .createSignedUploadUrl(`${dubId}/${jobId}.m4a`, { upsert: true });
  if (error || !signed?.signedUrl) return json({ error: 'could not sign upload' }, 500);
  return json({ ok: true, uploadUrl: signed.signedUrl });
}

/* ─────────────────────────────── handler ────────────────────────────────── */

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const db = admin();
    const action = String(body?.action ?? 'sweep');
    if (action === 'languages') return json({ languages: DUB_LANGS, auto: AUTO_LANGS });
    const worker = await workerConfig(db);
    if (action === 'request') {
      const limited = await rateLimitByIp(req, 'auto-dub', { limit: 60, windowMs: 60 * 60 * 1000 });
      if (limited) return limited;
      const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
      const signedIn = (!!SERVICE_KEY && bearer === SERVICE_KEY) || !!(await optionalWallet(req));
      return await request(db, body, worker, signedIn);
    }
    if (action === 'complete') return await complete(db, body, worker);
    if (action === 'upload') return await freshUpload(db, body, worker);
    if (action === 'drain') {
      // Moves the existing line only, so it needs no key; the cron calls it.
      const limited = await rateLimitByIp(req, 'auto-dub-drain', { limit: 30, windowMs: 60 * 60 * 1000 });
      if (limited) return limited;
      return json({ ok: true, ...(await drain(db, worker)) });
    }
    if (req.headers.get('authorization') !== `Bearer ${SERVICE_KEY}`) return json({ error: 'forbidden' }, 403);
    return json({ ok: true, ...(await sweep(db, worker)) });
  } catch (e: any) {
    console.error('auto-dub error', e);
    return json({ error: String(e?.message ?? e) }, 500);
  }
});
