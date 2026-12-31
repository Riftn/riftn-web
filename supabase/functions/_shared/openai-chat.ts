// Chat completions on Riftn's own OpenAI account, for the answers people judge
// the platform by (the @assistant bot in Public Chat and live chats).
//
// The default assistant route starts at the free tiers, which are fine for
// translation and summaries but answer a room full of people with a small
// model. This route is paid and capped by the OpenAI account's own budget.
//
// The model list is a ladder, best first, overridable with CHAT_OPENAI_MODELS
// (comma separated). An id the account cannot use is skipped for the life of
// the isolate, so a retired model never takes the bot down.

import { controlRpc } from './provider-control.ts';
import { meteredCompletionFetch } from './ai-usage.ts';

/** Sentinel model id: "answer this on the OpenAI chat ladder". */
export const OPENAI_CHAT_MODEL = 'openai/chat';

const DEFAULT_LADDER = ['gpt-6.1-sol', 'gpt-5.5', 'gpt-5.4'];

export function chatModelLadder(env: (k: string) => string | undefined = (k) => Deno.env.get(k)): string[] {
  const configured = (env('CHAT_OPENAI_MODELS') || '').split(',').map((m) => m.trim()).filter(Boolean);
  return configured.length ? configured : DEFAULT_LADDER;
}

/**
 * Models that take tools on OpenAI's newer Responses endpoint only. Asked with
 * tools here they answer 400 every time, so those rounds start one step down.
 */
const NO_TOOLS_HERE = new Set(['gpt-6.1-sol']);

const deadModels = new Set<string>();
let vaultKey: { expiresAt: number; result: Promise<string | null> } | undefined;

/** OPENAI_API_KEY from the function env, else the shared Vault entry Builder uses. */
export function openAiKey(): string | Promise<string | null> {
  const configured = Deno.env.get('OPENAI_API_KEY');
  if (configured) return configured;
  const now = Date.now();
  if (!vaultKey || vaultKey.expiresAt <= now) {
    vaultKey = {
      expiresAt: now + 60_000,
      result: controlRpc<unknown>('builder_openai_key', {})
        .then((value) => (typeof value === 'string' && value ? value : null))
        .catch(() => null),
    };
  }
  return vaultKey.result;
}

/**
 * OpenAI's chat endpoint is strict about message shape: a tool result carries
 * only its call id and content, and an assistant turn with tool calls may not
 * also carry provider extras another route added.
 */
export function openAiMessages(messages: unknown): unknown {
  if (!Array.isArray(messages)) return messages;
  return messages.map((m: any) => {
    if (m?.role === 'tool') return { role: 'tool', tool_call_id: m.tool_call_id, content: m.content };
    if (m?.role === 'assistant' && m.tool_calls) return { role: 'assistant', content: m.content ?? '', tool_calls: m.tool_calls };
    return m;
  });
}

function modelProblem(status: number, text: string): boolean {
  if (status === 404) return true;
  return status === 400 && /model_not_found|does not exist|not supported|unsupported model|invalid model/i.test(text);
}

/**
 * POST one completion down the ladder. Returns null when there is no key or no
 * model on the ladder answered, so the caller can fall back to its own route.
 */
export async function openAiChat(
  body: Record<string, unknown>,
  signal: AbortSignal,
  ladder: string[] = chatModelLadder(),
): Promise<{ response: Response; model: string } | null> {
  const key = await openAiKey();
  if (!key) {
    console.warn('[openai-chat] no OpenAI key configured');
    return null;
  }
  const maxTokens = Number(body.max_completion_tokens) || 2000;
  const withTools = Array.isArray(body.tools) && body.tools.length > 0;
  for (const model of ladder) {
    if (deadModels.has(model) || (withTools && NO_TOOLS_HERE.has(model))) continue;
    const payload: Record<string, unknown> = {
      ...body,
      model,
      messages: openAiMessages(body.messages),
      // Reasoning tokens come out of the same budget as the answer. Low effort
      // keeps a chat reply fast; the floor keeps it from being spent on thought.
      // This endpoint refuses an effort sent together with tools.
      ...(withTools ? {} : { reasoning_effort: 'low' }),
      max_completion_tokens: Math.max(maxTokens, 2000),
    };
    delete payload.max_tokens;
    try {
      const res = await meteredCompletionFetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      }, { feature: 'assistant_chat', model, provider: 'openai' });
      if (res.ok) return { response: res, model: `openai/${model}` };
      const text = await res.text();
      if (modelProblem(res.status, text)) {
        console.warn(`[openai-chat] ${model} unavailable (${res.status}), trying next`);
        deadModels.add(model);
        continue;
      }
      console.warn(`[openai-chat] ${model} returned ${res.status}: ${text.slice(0, 200)}`);
      return null;
    } catch (err) {
      if (signal.aborted) throw err;
      console.warn('[openai-chat] transport failed', err instanceof Error ? err.message : err);
      return null;
    }
  }
  return null;
}
