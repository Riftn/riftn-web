/**
 * List price per million tokens for the models the text router pays for.
 *
 * `cached` is the price of prompt text the provider has read before. Without
 * it, cached text counts at the full input price. Unknown models stay unpriced.
 */
export interface TokenPrice { input: number; output: number; cached?: number; perRequest?: number }

export const TOKEN_PRICES_PER_M: Record<string, TokenPrice> = {
  // Official list prices checked 2026-10-27: ai.google.dev/gemini-api/docs/pricing
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.50 },
  'gemini-3.1-flash-lite-preview': { input: 0.25, output: 1.50 },
  // developers.cloudflare.com/workers-ai/models/llama-3.1-8b-instruct-fp8/
  'llama-3.1-8b-instruct-fp8': { input: 0.152, output: 0.287 },
  // developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/
  'gemma-4-26b-a4b-it': { input: 0.1, output: 0.3 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4 },
  'gemini-2.5-pro': { input: 1.25, output: 10 },
  sonar: { input: 1, output: 1, perRequest: 0.005 },
  'sonar-pro': { input: 3, output: 15, perRequest: 0.006 },
  // Official list prices checked 2027-01-01: developers.openai.com/api/docs/models
  'gpt-6.2-sol': { input: 2, output: 10, cached: 0.1 },
  'gpt-6-luna': { input: 0.1, output: 0.5, cached: 0.01 },
  'gpt-5.5': { input: 5, output: 30, cached: 0.5 },
  // Answered by Riftn's own API.
  'house-strong': { input: 2, output: 10, cached: 0.1 },
  'house-small': { input: 0.1, output: 0.5, cached: 0.01 },
};

/** `vendor/gpt-6-luna-2026-10-01` → its price. */
export function priceOf(model: string): TokenPrice | undefined {
  const name = model.toLowerCase().replace(/^.*\//, '');
  return TOKEN_PRICES_PER_M[name] ?? TOKEN_PRICES_PER_M[name.replace(/-\d{4}-\d{2}-\d{2}$/, '')];
}

export interface PricedUsage { attempts?: number; input_tokens: number; output_tokens: number; cached_tokens?: number | null }

export function tokensCostUsd(price: TokenPrice, usage: PricedUsage): number {
  const input = Number(usage.input_tokens) || 0;
  const cached = price.cached == null ? 0 : Math.min(input, Number(usage.cached_tokens) || 0);
  return ((input - cached) * price.input + cached * (price.cached ?? 0) + (Number(usage.output_tokens) || 0) * price.output) / 1e6
    + (price.perRequest ?? 0) * (Number(usage.attempts) || 0);
}
