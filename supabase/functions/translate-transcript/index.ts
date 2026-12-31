// deno-lint-ignore-file no-explicit-any
//
// On-demand transcript translation, one implementation.
//
// There used to be two: the video path cached into a JSONB blob on the parent
// row and answered in the response body, the stage path wrote
// `stage_transcript_translations` and let the client poll. Same work, two
// caches, two failure modes. Everything now lands in
// `transcript_translations`, which is readable straight from PostgREST — so a
// second viewer asking for the same language costs a cached row read and no
// model call at all.
//
// Four request shapes are accepted, because two of them are already in the
// wild:
//   { transcriptId, lang } what a client that has already read the row sends
//   { kind, ref, lang }    the contract for a client that has not
//   { tokenId, lang }      cached web bundles — answered in the body, as before
//   { stageId, language }  the shipped mobile build — answered by the row
import {
  admin,
  corsHeaders,
  json,
  normalizeLang,
  parseTarget,
  type Segment,
  type Target,
} from '../_shared/transcripts.ts';
import { languageNameFor } from '../_shared/language-names.ts';
import { aiChat } from '../_shared/ai-chat.ts';
import { meteredCompletionFetch } from '../_shared/ai-usage.ts';
import { rateLimitByIp } from '../_shared/auth.ts';
import {
  CHUNK_MAX_CHARS,
  looksUntranslated,
  MAX_SPLITS,
  packItems,
  packTranscript,
  type SplitBudget,
  translateBatch,
  UNCHANGED_NOTE,
} from './lines.ts';

const FAL_KEY = Deno.env.get('FAL_KEY');

const MODEL = 'google/gemini-2.5-flash-lite';
/** First choice, then the one that steps in when it does not answer. The first
 *  costs about a tenth of the second and only takes the default temperature. */
const FAL_MODEL = 'anthropic/claude-haiku-5.5';
const FAL_BACKUP_MODEL = 'anthropic/claude-haiku-4.5';
/** A stuck first choice must leave time for the ones behind it. */
const FAL_TIMEOUT_MS = 60 * 1000;
/** A translation row nobody finished. Long enough not to race a live run. */
const STALE_TRANSLATION_MS = 10 * 60 * 1000;
/** How long a failed language waits before it is tried again. */
const FAILED_RETRY_MS = 2 * 60 * 1000;
/** How long a caller that needs the lines waits on a run already in progress. */
const WAIT_FOR_RUN_MS = 25 * 1000;

async function waitForTranslation(db: ReturnType<typeof admin>, transcriptId: string, lang: string) {
  const until = Date.now() + WAIT_FOR_RUN_MS;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 1500));
    const { data } = await db
      .from('transcript_translations')
      .select('status, segments')
      .eq('transcript_id', transcriptId)
      .eq('language', lang)
      .maybeSingle();
    if (data?.status === 'ready') return data;
    if (!data || data.status === 'failed') return null;
  }
  return null;
}

interface Chapter { title?: string; start?: number; end?: number }

/** The quote shows when a line sits on the wrong number. A line sent alone has
 *  nothing to be mixed up with, and the quote only invites a translation of
 *  those four words and no more. */
const quoted = (count: number) => count > 1;

/** The lines go in numbered and come back with the number in a field of its
 *  own, which is how a merged or skipped line is noticed. Asked for the number
 *  inside the text, the model left it in captions and dubbed lines. */
const subtitleRules = (langName: string, count: number) =>
  `You are a subtitle translator. Translate each numbered line to ${langName}. ` +
  `Answer every line with its own number in "line"${quoted(count) ? ', the first four words of the original line copied as they are in "from",' : ''} and the translation of the whole line alone in "text", never the number inside the text. ` +
  `Keep the same count and order. Do not merge, split, skip or add lines, even when a sentence runs across several of them. `;

const subtitleSystemPrompt = (langName: string, count: number) =>
  subtitleRules(langName, count) +
  `Return ONLY a JSON array of exactly ${count} objects like {"line": 1, ${quoted(count) ? '"from": "...", ' : ''}"text": "..."}, one per input line, in order. ` +
  `No markdown fences, no commentary, no refusals — a line with nothing to translate is returned as given.`;

/** Our own fal account, so running out of gateway credits cannot stop it. Null
 *  when it gave nothing usable, and the next choice takes the lines. */
async function chunkViaFal(model: string, numbered: string, langName: string, count: number): Promise<unknown[] | null> {
  if (!FAL_KEY) return null;
  try {
    const res = await meteredCompletionFetch('https://fal.run/openrouter/router', {
      method: 'POST',
      headers: { Authorization: `Key ${FAL_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        system_prompt: subtitleSystemPrompt(langName, count),
        prompt: numbered,
        ...(model === FAL_BACKUP_MODEL ? { temperature: 0.1 } : {}),
        max_tokens: 8000,
      }),
      signal: AbortSignal.timeout(FAL_TIMEOUT_MS),
    }, { feature: 'translate-transcript', model, provider: 'fal' });
    if (!res.ok) {
      console.error(`fal ${res.status}: ${await res.text()}`);
      return null;
    }
    const data = await res.json();
    const raw = typeof data.output === 'string' ? data.output.trim() : '';
    if (!raw) return null;
    const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const arr = JSON.parse(unfenced);
    return Array.isArray(arr) ? arr : null;
  } catch (e) {
    console.error('fal chunk failed', e);
    return null;
  }
}

async function chunkViaGateway(numbered: string, langName: string, count: number, skipGateway = true): Promise<unknown[]> {
  const res = await aiChat({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content: subtitleRules(langName, count) +
            `Return exactly ${count} entries, one per input line, in order.`,
        },
        { role: 'user', content: numbered },
      ],
      tools: [{
        type: 'function',
        function: {
          name: 'return_translations',
          description: 'Return translations in order',
          parameters: {
            type: 'object',
            properties: {
              translations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    line: { type: 'integer' },
                    ...(quoted(count) ? { from: { type: 'string' } } : {}),
                    text: { type: 'string' },
                  },
                  required: quoted(count) ? ['line', 'from', 'text'] : ['line', 'text'],
                  additionalProperties: false,
                },
              },
            },
            required: ['translations'],
            additionalProperties: false,
          },
        },
      }],
      tool_choice: { type: 'function', function: { name: 'return_translations' } },
  }, { expectToolCall: 'return_translations', label: 'translate-transcript', publicContent: true, skipGateway });
  if (!res.ok) throw new Error(`AI ${res.status}: ${await res.text()}`);
  const j = await res.json();
  const args = j?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  const parsed = typeof args === 'string' ? JSON.parse(args) : args;
  return Array.isArray(parsed?.translations) ? parsed.translations : [];
}

/** The paid ones first: a few dollars a month for every caption and dub. The
 *  small free ones made words up and put lines out of step, so they only step
 *  in when neither answers. The metered gateway only when nobody did. */
function translateChunk(items: Array<{ text: string }>, langName: string, budget: SplitBudget): Promise<string[]> {
  return translateBatch(items, {
    usual: [
      (numbered, count) => chunkViaFal(FAL_MODEL, numbered, langName, count),
      (numbered, count) => chunkViaFal(FAL_BACKUP_MODEL, numbered, langName, count),
      (numbered, count) => chunkViaGateway(numbered, langName, count).catch((e) => {
        console.error('ai chunk failed', e);
        return null;
      }),
    ],
    lastResort: (numbered, count) => chunkViaGateway(numbered, langName, count, false).catch(() => null),
  }, budget);
}

/** A lone speaker turn can outgrow a whole chunk by itself. Translate it in
 *  sentence pieces and stitch them back together. */
async function translateLongText(text: string, langName: string, budget: SplitBudget): Promise<string> {
  const pieces: Array<{ text: string }> = [];
  let cur = '';
  for (const part of text.split(/(?<=[.!?…。！？])\s+/)) {
    if (cur && cur.length + part.length + 1 > CHUNK_MAX_CHARS) {
      pieces.push({ text: cur });
      cur = part;
    } else {
      cur = cur ? `${cur} ${part}` : part;
    }
  }
  if (cur) pieces.push({ text: cur });
  const out: string[] = [];
  for (const pack of packItems(pieces)) out.push(...await translateChunk(pack, langName, budget));
  return out.join(' ');
}

async function translateAll(
  segments: Segment[],
  summary: string | null,
  chapters: Chapter[],
  langName: string,
): Promise<{ segments: Segment[]; summary: string | null; chapters: Chapter[] }> {
  const summaryLines = summary ? summary.split('\n') : [];
  const spoken = segments.map((s) => ({ text: s.text ?? '' }));
  const writeUp = [
    ...summaryLines.map((text) => ({ text })),
    ...chapters.map((c) => ({ text: c.title ?? '' })),
  ];
  const items = [...spoken, ...writeUp];

  const budget: SplitBudget = { splits: MAX_SPLITS };
  const done: string[] = [];
  for (const pack of packTranscript(spoken, writeUp)) {
    if (pack.length === 1 && pack[0].text.length > CHUNK_MAX_CHARS) {
      done.push(await translateLongText(pack[0].text, langName, budget));
    } else {
      done.push(...await translateChunk(pack, langName, budget));
    }
  }
  // Blank lines were not sent and stay blank.
  let next = 0;
  const texts = items.map((item) => (item.text.trim() ? done[next++] : item.text));

  const segTexts = texts.slice(0, segments.length);
  const sumTexts = texts.slice(segments.length, segments.length + summaryLines.length);
  const chapTexts = texts.slice(segments.length + summaryLines.length);

  return {
    segments: segments.map((s, i) => ({ ...s, text: segTexts[i] ?? s.text })),
    summary: summary ? sumTexts.join('\n') : null,
    chapters: chapters.map((c, i) => ({ ...c, title: chapTexts[i] || c.title })),
  };
}

/* ──────────────────────────────── handler ───────────────────────────────── */

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const transcriptId = typeof body?.transcriptId === 'string' ? body.transcriptId : null;
    const target: Target | null = transcriptId ? null : parseTarget(body);
    // A cached web bundle sends { tokenId, lang } and parses `segments` out of
    // the body. Anything else is answered by the row.
    const legacyVideoBody = !body?.kind && !transcriptId && body?.tokenId !== undefined;
    const wantBody = legacyVideoBody || body?.wait === true;

    const rawLang = String(body?.lang ?? body?.language ?? '').trim();
    if ((!target && !transcriptId) || !rawLang) {
      return json({ error: 'a target and a language are required' }, 400);
    }

    const langCode = rawLang.toLowerCase().slice(0, 16);
    // The prompt needs a language NAME. Passing the code raw invites the model
    // to guess, and for the long-tail codes the picker offers those guesses
    // came back as the wrong language entirely.
    const langName = languageNameFor(langCode);
    if (!langName) return json({ error: `unsupported language '${langCode}'` }, 400);

    const db = admin();
    const lookup = db
      .from('transcripts')
      .select('id, status, segments, summary, chapters, source_lang, visibility');
    const { data: row, error: rowErr } = await (
      transcriptId
        ? lookup.eq('id', transcriptId)
        : lookup.eq('source_kind', target!.kind).eq('source_ref', target!.ref)
    ).maybeSingle();
    if (rowErr) throw rowErr;
    if (!row || row.status !== 'ready') return json({ error: 'transcript not ready' }, 409);

    // Translations are readable by whoever can read the transcript, and this
    // function runs as service role with no way to tell an owner from anyone
    // else. Refusing keeps a private transcript from being republished in
    // another language, and a members-only one from being read signed out.
    if (row.visibility !== 'public') return json({ error: 'transcript is not public' }, 403);

    const segments: Segment[] = Array.isArray(row.segments) ? row.segments : [];
    const summary: string | null = row.summary ?? null;
    const chapters: Chapter[] = Array.isArray(row.chapters) ? row.chapters : [];

    const { data: existing } = await db
      .from('transcript_translations')
      .select('status, segments, summary, chapters, error, updated_at')
      .eq('transcript_id', row.id)
      .eq('language', langCode)
      .maybeSingle();

    const sourceBase = normalizeLang(row.source_lang);
    const targetBase = normalizeLang(langCode);
    const cachedReply = () => json(
      wantBody
        ? { segments: existing?.segments ?? [], cached: true }
        : { ok: true, status: 'ready', cached: true },
    );
    // Rows stored before missing lines counted as a failure can be mostly the
    // original text. Those are translated again, once: a finished run that
    // still looks like this leaves a note, and a row with a note is served.
    const redo = existing?.status === 'ready' && !existing.error &&
      !!sourceBase && sourceBase !== (targetBase ?? langCode) &&
      looksUntranslated(segments, existing.segments);
    if (existing?.status === 'ready' && !redo) return cachedReply();
    if (existing?.status === 'processing') {
      // A fresh row is another caller's live run. A stale one is a crashed run
      // that nothing would otherwise retry — the drawer only re-invokes when
      // the row is missing or failed.
      const age = Date.now() - new Date(existing.updated_at).getTime();
      if (age < STALE_TRANSLATION_MS) {
        if (!wantBody) return json({ ok: true, status: 'processing' });
        // A caller that reads the body waits for the run already going rather
        // than starting a second one on the same lines.
        const done = await waitForTranslation(db, row.id, langCode);
        if (done) return json({ segments: done.segments ?? [], cached: true });
        return json({ segments, cached: false, pending: true });
      }
    }
    if (existing?.status === 'failed') {
      // Give a failed language a short rest before the next attempt, so a
      // provider outage is not hit again on every open of the drawer.
      const age = Date.now() - new Date(existing.updated_at).getTime();
      if (age < FAILED_RETRY_MS) {
        return json(wantBody ? { segments, cached: false, degraded: true } : { ok: false, status: 'failed' });
      }
    }

    // Same language as the recording → copy rather than machine-translate
    // en→en, which produced garbled duplicate lines. The source code is
    // normalised on write now, so this comparison is reliable for both kinds.
    if (sourceBase && targetBase && sourceBase === targetBase) {
      await db.from('transcript_translations').upsert({
        transcript_id: row.id,
        language: langCode,
        status: 'ready',
        segments,
        summary,
        chapters,
        error: null,
      }, { onConflict: 'transcript_id,language' });
      return json(
        wantBody
          ? { segments, cached: true, sameAsSource: true }
          : { ok: true, status: 'ready', cached: true, sameAsSource: true },
      );
    }

    const limited = await rateLimitByIp(req, 'translate-transcript', { limit: 60, windowMs: 60 * 60 * 1000 });
    if (limited) return redo ? cachedReply() : limited;

    if (redo) {
      // Only one caller gets to take a finished row back.
      const { data: claimed, error: claimError } = await db.from('transcript_translations')
        .update({ status: 'processing' })
        .eq('transcript_id', row.id).eq('language', langCode).eq('status', 'ready')
        .select('id');
      if (claimError || !claimed?.length) return cachedReply();
    } else {
      await db.from('transcript_translations').upsert({
        transcript_id: row.id,
        language: langCode,
        status: 'processing',
        error: null,
      }, { onConflict: 'transcript_id,language' });
    }

    const work = (async () => {
      const out = await translateAll(segments, summary, chapters, langName);
      await db.from('transcript_translations').update({
        status: 'ready',
        segments: out.segments,
        summary: out.summary,
        chapters: out.chapters,
        error: looksUntranslated(segments, out.segments) ? UNCHANGED_NOTE : null,
      }).eq('transcript_id', row.id).eq('language', langCode);
      return out;
    })();

    if (wantBody) {
      // The caller is parsing the body, so it has to wait. A failure returns
      // the original lines for this one response and leaves nothing cached —
      // persisting a degraded result made the failure permanent, and while the
      // gateway was out of credits that is exactly what happened to every
      // language anyone asked for.
      try {
        const out = await work;
        return json({ segments: out.segments, cached: false });
      } catch (e) {
        await db.from('transcript_translations')
          .update({ status: 'failed', error: String((e as Error).message || e).slice(0, 500) })
          .eq('transcript_id', row.id).eq('language', langCode);
        return json({ segments, cached: false, degraded: true });
      }
    }

    const guarded = work.catch(async (e) => {
      await db.from('transcript_translations')
        .update({ status: 'failed', error: String((e as Error).message || e).slice(0, 500) })
        .eq('transcript_id', row.id).eq('language', langCode);
    });
    // @ts-ignore EdgeRuntime is provided by Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(guarded);
    else await guarded;

    return json({ ok: true, status: 'processing' });
  } catch (e: any) {
    console.error('translate-transcript error', e);
    return json({ error: e?.message ?? 'error' }, 500);
  }
});
