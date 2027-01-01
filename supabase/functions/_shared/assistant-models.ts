// Who answers @assistant.
//
// Two paid providers sell the same two sizes at the same price: Riftn's own
// API (its credit runs out at the end of each month, so it goes first) and the
// OpenAI account. The strong size is for Public Chat only. Both stop at the
// daily limit in assistant-budget.ts; after that, or when neither can answer,
// the free tiers do.

import { aiChat } from './ai-chat.ts';
import { meteredCompletionFetch } from './ai-usage.ts';
import { apiBase } from './api-base.ts';
import { allowance } from './assistant-budget.ts';
import { openAiKey } from './openai-chat.ts';

/** Sentinel model ids. */
export const STRONG_MODEL = 'assistant/strong';
export const SMALL_MODEL = 'assistant/small';
export const isAssistantModel = (model: unknown): boolean => model === STRONG_MODEL || model === SMALL_MODEL;

const OPENAI_STRONG = 'gpt-6.2-sol';
const OPENAI_SMALL = 'openai/gpt-6-luna';
const FREE_MODEL = 'google/gemini-2.5-flash';
const HOUSE = 'house';
const OPENAI = 'openai';
/** How long a provider that has no key, no money or no time left is not asked again. */
const REST_MS = 60_000;
const ROUND_MS = 45_000;

const resting = new Map<string, number>();
const rest = (who: string) => { resting.set(who, Date.now() + REST_MS); };
const rests = (who: string) => (resting.get(who) ?? 0) > Date.now();

interface Line {
  role: string;
  content?: any;
  tool_calls?: Array<{ id: string; function: { name: string; arguments?: string } }>;
  tool_call_id?: string;
  /** The provider's own record of its turn, which it wants back untouched. */
  turn?: { by: string; content: any[] };
}

export interface AssistantCall {
  signal: AbortSignal;
  /** Name in the daily counters. */
  feature: string;
  /** The question and the answer are public, so free tiers that learn from it may see them. */
  publicContent: boolean;
}

/** Lines every provider understands: one opening system line, nothing only one of them wrote. */
export function plainLines(messages: unknown): unknown {
  if (!Array.isArray(messages)) return messages;
  const lines = messages.map((line) => {
    if (!line || typeof line !== 'object' || !('turn' in line)) return line;
    const { turn: _turn, ...plain } = line;
    return plain;
  });
  const opening = lines.findIndex((line) => line?.role !== 'system');
  const count = opening < 0 ? lines.length : opening;
  return count < 2 ? lines : [
    { role: 'system', content: lines.slice(0, count).map((line) => textOf(line.content)).join('\n\n') },
    ...lines.slice(count),
  ];
}

export async function pageBackup(body: Record<string, unknown>, signal: AbortSignal): Promise<Response | null> {
  if (!Deno.env.get('ASSISTANT_SERVICE_SECRET') || rests(HOUSE) || await allowance() === 'none') return null;
  if (!Array.isArray(body.messages) || body.messages.some(m => Array.isArray(m?.content))) return null;
  const call = { signal, feature: 'assistant-page', publicContent: false };
  return tried(call, async () => {
    const res = await askHouse(body, false, call);
    if (!res || !body.stream) return res;
    const choice = (await res.json())?.choices?.[0];
    const { content, tool_calls } = choice?.message ?? {};
    if (!content && !tool_calls?.length) return null;
    const delta = { content, tool_calls };
    const chunk = { choices: [{ delta, finish_reason: choice.finish_reason }] };
    return new Response('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n', {
      headers: { 'Content-Type': 'text/event-stream' },
    });
  });
}

async function askHouse(body: Record<string, unknown>, strong: boolean, call: AssistantCall): Promise<Response | null> {
  const secret = Deno.env.get('ASSISTANT_SERVICE_SECRET');
  if (!secret || rests(HOUSE)) return null;
  const { model: _model, stream: _stream, ...round } = body;
  const res = await meteredCompletionFetch(`${apiBase()}/assistant/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-assistant-secret': secret },
    body: JSON.stringify({ ...round, strong, waitMs: ROUND_MS }),
    signal: call.signal,
  }, { feature: call.feature, model: strong ? 'house-strong' : 'house-small', provider: HOUSE });
  if (res.ok) return res;
  await res.body?.cancel().catch(() => {});
  // Not there yet, no key, or nothing left for today.
  if ([401, 402, 404, 429, 503].includes(res.status)) rest(HOUSE);
  return null;
}

const textOf = (content: any): string =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.map((p) => p?.text ?? '').filter(Boolean).join('\n') : '';

/** A chat completion request as OpenAI's Responses endpoint wants it: the strong model takes tools only there. */
export function responsesRequest(body: Record<string, unknown>): Record<string, unknown> {
  const input = ((body.messages ?? []) as Line[]).flatMap((line): any[] => {
    if (line.role === 'tool') return [{ type: 'function_call_output', call_id: line.tool_call_id, output: textOf(line.content) }];
    if (line.turn?.by === OPENAI) return line.turn.content;
    const calls = (line.tool_calls ?? []).map((c) => ({ type: 'function_call', call_id: c.id, name: c.function.name, arguments: c.function.arguments || '{}' }));
    const mine = line.role === 'assistant';
    const content = Array.isArray(line.content) && !mine
      ? line.content.map((p) => p?.type === 'image_url' ? { type: 'input_image', image_url: p.image_url?.url } : { type: 'input_text', text: p?.text ?? '' })
      : textOf(line.content);
    return [...(content.length ? [{ role: line.role, content }] : []), ...calls];
  });
  const tools = (body.tools ?? []) as Array<{ function: { name: string; description?: string; parameters?: unknown } }>;
  return {
    model: OPENAI_STRONG, input, store: false, reasoning: { effort: 'low' },
    // Thinking comes out of the same allowance as the answer.
    max_output_tokens: (Number(body.max_completion_tokens) || 700) + 1500,
    ...(tools.length && {
      tools: tools.map(({ function: f }) => ({ type: 'function', name: f.name, description: f.description, parameters: f.parameters, strict: false })),
      ...(body.tool_choice === 'none' && { tool_choice: 'none' }),
    }),
  };
}

/** And its answer, back in the shape everything else here reads. */
export function completionFrom(answer: any): Record<string, unknown> {
  const output: any[] = Array.isArray(answer?.output) ? answer.output : [];
  const calls = output.filter((o) => o.type === 'function_call')
    .map((o) => ({ id: o.call_id, type: 'function', function: { name: o.name, arguments: o.arguments } }));
  const content = output.filter((o) => o.type === 'message')
    .flatMap((o) => o.content ?? []).map((p: any) => p?.text ?? p?.refusal ?? '').join('');
  const cut = answer?.status === 'incomplete';
  return {
    model: answer?.model,
    choices: [{
      message: { role: 'assistant', content, ...(calls.length && !cut && { tool_calls: calls, turn: { by: OPENAI, content: output } }) },
      finish_reason: cut ? 'length' : calls.length ? 'tool_calls' : 'stop',
    }],
  };
}

async function askOpenAiStrong(body: Record<string, unknown>, call: AssistantCall): Promise<Response | null> {
  const key = await openAiKey();
  if (!key) return null;
  const res = await meteredCompletionFetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(responsesRequest(body)),
    signal: call.signal,
  }, { feature: call.feature, model: OPENAI_STRONG, provider: OPENAI });
  if (res.ok) {
    const answer = completionFrom(await res.json());
    const message = (answer.choices as any[])[0].message;
    return message.content || message.tool_calls ? Response.json(answer) : null;
  }
  console.warn(`[assistant] strong model returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
  if (res.status === 401 || res.status === 429) rest(OPENAI);
  return null;
}

/** A failed connection means the next one is asked. The caller giving up ends it. */
async function tried(call: AssistantCall, ask: () => Promise<Response | null>): Promise<Response | null> {
  try {
    return await ask();
  } catch (error) {
    if (call.signal.aborted) throw error;
    console.warn('[assistant] provider not reached', error instanceof Error ? error.name : '');
    return null;
  }
}

/** One round, by the best answerer the day's money allows. Never streams. */
export async function assistantCompletion(body: Record<string, unknown>, call: AssistantCall): Promise<Response> {
  const allowed = await allowance();
  if (allowed !== 'none') {
    const strong = body.model === STRONG_MODEL && allowed === 'strong';
    const house = await tried(call, () => askHouse(body, strong, call));
    if (house) return house;
    if (strong && !rests(OPENAI)) {
      const answered = await tried(call, () => askOpenAiStrong(body, call));
      if (answered) return answered;
    }
    if (!rests(OPENAI)) {
      const small = await tried(call, async () => {
        const res = await aiChat({ ...body, model: OPENAI_SMALL, messages: plainLines(body.messages) }, { signal: call.signal, label: call.feature, noFree: true });
        if (res.ok) return res;
        await res.body?.cancel().catch(() => {});
        if (res.status === 401 || res.status === 429) rest(OPENAI);
        return null;
      });
      if (small) return small;
    }
  }
  const { tools, tool_choice, ...rest_ } = body;
  return aiChat(
    { ...rest_, model: FREE_MODEL, messages: plainLines(body.messages), ...(tools && tool_choice !== 'none' ? { tools } : {}) },
    { signal: call.signal, label: call.feature, publicContent: call.publicContent, skipGateway: true },
  );
}
