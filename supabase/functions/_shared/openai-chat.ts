// Riftn's own OpenAI account: where its key lives and how it wants messages.

import { controlRpc } from './provider-control.ts';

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
