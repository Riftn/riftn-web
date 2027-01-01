import { missingCards, rememberCard } from './assistant-context.ts';
/**
 * Assistant agent loop.
 * =====================
 * The assistant used to work by keyword matching: a regex decided what the
 * question was about, the function pre-fetched one blob of context, and the
 * model got a single shot at answering it. That fails the moment a question
 * doesn't look like its keywords ("is she outposting me?" matches nothing) and
 * it can never follow up on what it just read.
 *
 * This runs a real tool-calling loop instead. The model is handed a catalog of
 * Riftn tools and decides for itself what to look up, in what order, and when
 * it has enough — so "how does my engagement compare to the people I tip most"
 * becomes three tool calls it chose, not a keyword list nobody wrote.
 *
 * The catalog is served by the API (`GET /assistant/tools`), not hardcoded here,
 * so a new capability ships with the backend and is live everywhere at once.
 */

import { aiChat } from './ai-chat.ts';
import { meteredCompletionFetch } from './ai-usage.ts';
import { allowance } from './assistant-budget.ts';
import { assistantCompletion, isAssistantModel } from './assistant-models.ts';

const DEHUB_API_BASE = (Deno.env.get('DEHUB_API_BASE') || 'https://api.dehub.io').replace(/\/$/, '');
const SERVICE_SECRET = Deno.env.get('ASSISTANT_SERVICE_SECRET') || '';

/** The default tier — nearly all assistant traffic. */
export const DEFAULT_MODEL = 'google/gemini-2.5-flash';

/**
 * One model round. Riftn's own callers (Public Chat, Build, DMs) name one of
 * the two assistant sizes and go through assistant-models.ts, which holds the
 * daily limit. Everything else is the shared router, like every text feature.
 */
export async function postCompletion(
  body: Record<string, unknown>,
  lovableApiKey: string,
  signal: AbortSignal,
  ownKeyWallet?: string | null,
  feature = 'assistant-page',
  publicContent = body.model === DEFAULT_MODEL,
): Promise<Response> {
  if (isAssistantModel(body.model)) return assistantCompletion(body, { signal, feature, publicContent });
  // Conversations on the Assistant page may use the training free tier (owner's
  // call); suggested replies and the coach stay private.
  // After the daily limit only the free tiers are left, unless the person pays
  // with their own key.
  const skipGateway = feature.startsWith('assistant-') && !ownKeyWallet && (await allowance()) === 'none';
  return aiChat(body, { signal, label: feature, publicContent, gatewayKey: lovableApiKey, ownKeyWallet, ...(skipGateway && { skipGateway }) });
}

/**
 * `admin` is godmode's assistant. It is authenticated as an admin rather than
 * as a wallet, and its catalog reads across the platform, the source history
 * and the server log — so it is the one surface that must be asked for by name
 * and never fallen into by default.
 */
export type AgentSurface = 'chat' | 'assistant' | 'admin';

export interface ToolCatalogEntry {
  name: string;
  description: string;
  /**
   * What the tool reads, as the API describes it. Nothing here branches on it —
   * the API decides what each surface is offered and the catalog it returns is
   * already cut — so this exists to stay truthful about what arrives.
   * `code` reads Riftn's own source and no user data at all.
   */
  scope: 'public' | 'self' | 'code' | 'admin';
  parameters: { type: 'object'; properties: Record<string, unknown>; required?: string[] };
}

/** One tool the model actually invoked — surfaced to the UI as a trace. */
export interface ToolTraceEntry {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  ms: number;
}

export function completionHitTokenLimit(completion: { choices?: Array<{ finish_reason?: string | null }> } | null): boolean {
  return completion?.choices?.[0]?.finish_reason === 'length';
}

export interface AgentResult {
  text: string;
  trace: ToolTraceEntry[];
  rounds: number;
  model: string;
}

export interface AgentOptions {
  messages: Array<{ role: string; content: unknown }>;
  /** The rules. Keep it the same for everybody: providers charge a tenth or less for an opening they have read before. */
  systemPrompt: string;
  /** What is only true of this question: the time, who asks, the thread. Sent after the rules. */
  livePrompt?: string;
  /** Name in the daily spending counters. */
  feature?: string;
  /** The answer is public, so free tiers that learn from it may help out. */
  publicContent?: boolean;
  /** Help texts the model opens by topic instead of carrying all of them. */
  guide?: Record<string, string>;
  surface: AgentSurface;
  /**
   * The asking user's Riftn access token, forwarded to the API so it can verify
   * it and derive the caller itself.
   *
   * Deliberately a token and not an address: this function is publicly
   * callable, so an address in the request body is attacker-controlled, and the
   * personal-data tools would happily read whoever the attacker named. Only the
   * API decides who is asking.
   */
  userToken: string | null;
  /**
   * Who is asking, when that was vouched for by the Riftn API itself rather
   * than by a user token — the @assistant DM bot, which holds the verified
   * sender's address but no token of theirs. Without it every `self` tool in a
   * DM (balance, earnings, tickets, builds) answered as if nobody had signed in.
   *
   * Only ever set when the inbound request carried the service secret. A
   * browser's claimed address never reaches this.
   */
  trustedCaller?: string | null;
  /**
   * On the `admin` surface only: the short-lived, assistant-only token the API
   * minted for the admin who asked. Not their panel session — that never leaves
   * `api.dehub.io`. The API verifies this on the way back in and decides which
   * tools that admin's role may reach, so it is required for the admin catalog
   * to contain anything at all.
   */
  adminToken?: string | null;
  model: string;
  lovableApiKey: string;
  perplexityKey?: string;
  /** The signed-in creator's wallet: rounds run on their own chat key when they saved one. */
  ownKeyWallet?: string | null;
  /** Public support replies must be complete before they are posted to the board. */
  requireCompleteReply?: boolean;
  maxRounds?: number;
  maxTokens?: number;
  /** Abort the whole loop after this long. Chat needs a tighter budget. */
  timeoutMs?: number;
}

// ── Catalog ────────────────────────────────────────────────────────────────

interface CachedCatalog {
  tools: ToolCatalogEntry[];
  fetchedAt: number;
}
const catalogCache = new Map<AgentSurface, CachedCatalog>();
const CATALOG_TTL_MS = 5 * 60 * 1000;

/** True when the backend is reachable and configured for tool calls. */
export function agentConfigured(): boolean {
  return !!SERVICE_SECRET;
}

export async function fetchToolCatalog(
  surface: AgentSurface,
  adminToken?: string | null,
): Promise<ToolCatalogEntry[]> {
  // The admin catalog is cut to the asking admin's role, so caching it per
  // surface would serve a super admin's tool list — the server log, the source
  // tree, the audit trail — to the next moderator who asked. Admin traffic is
  // a handful of questions a day; the cache buys nothing worth that.
  const cacheable = surface !== 'admin';

  const cached = cacheable ? catalogCache.get(surface) : undefined;
  if (cached && Date.now() - cached.fetchedAt < CATALOG_TTL_MS) return cached.tools;

  const res = await fetch(`${DEHUB_API_BASE}/assistant/tools?surface=${surface}`, {
    headers: {
      'x-assistant-secret': SERVICE_SECRET,
      ...(adminToken && { 'x-admin-token': adminToken }),
    },
  });
  if (!res.ok) throw new Error(`Tool catalog fetch failed: ${res.status}`);

  const body = await res.json();
  const tools: ToolCatalogEntry[] = body?.tools || [];
  if (cacheable) catalogCache.set(surface, { tools, fetchedAt: Date.now() });
  return tools;
}

/**
 * Web search is executed here rather than by the API — it is the one capability
 * that lives outside Riftn's own data, and the Perplexity key lives in this
 * function's secrets. The model sees it as just another tool.
 */
export const WEB_SEARCH_TOOL: ToolCatalogEntry = {
  name: 'web_search',
  scope: 'public',
  description:
    'Search the live web for current information Riftn does not hold — news, prices, ' +
    'events, other platforms, anything after your training cutoff. Do not use it for ' +
    'questions about Riftn users, posts or stats; those have their own tools.',
  parameters: {
    type: 'object',
    properties: { query: { type: 'string', description: 'What to search for' } },
    required: ['query'],
  },
};

export const GUIDE_TOOL = 'riftn_guide';

/** Opens the help texts about Riftn itself by topic. Runs here: the texts ship with this function. */
export const guideTool = (guide: Record<string, string>): ToolCatalogEntry => ({
  name: GUIDE_TOOL,
  scope: 'public',
  description:
    'Read what Riftn has written down about itself: pages and where they are, sign-in, the token, fees, going live, ' +
    'rules and common questions. Ask for every topic that could hold the answer at once.',
  parameters: {
    type: 'object',
    properties: { topics: { type: 'array', items: { type: 'string', enum: Object.keys(guide) } } },
    required: ['topics'],
  },
});

export function readGuide(guide: Record<string, string>, topics: unknown): unknown {
  const asked = (Array.isArray(topics) ? topics : [topics]).filter((t): t is string => typeof t === 'string' && Object.prototype.hasOwnProperty.call(guide, t));
  return asked.length ? { text: asked.map((t) => guide[t]).join('\n\n') } : { error: 'No such topic', topics: Object.keys(guide) };
}

// ── Execution ──────────────────────────────────────────────────────────────

export async function executeDeHubTool(
  name: string,
  args: Record<string, unknown>,
  userToken: string | null,
  surface: AgentSurface,
  adminToken?: string | null,
  trustedCaller?: string | null,
): Promise<unknown> {
  const res = await fetch(`${DEHUB_API_BASE}/assistant/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-assistant-secret': SERVICE_SECRET,
      // The API verifies this and derives the caller from it. Absent or
      // expired means the request is treated as signed out.
      ...(userToken && { 'x-dehub-token': userToken }),
      // Same idea one surface over: the API verifies this and decides which of
      // the admin tools this admin's role is allowed to run.
      ...(adminToken && { 'x-admin-token': adminToken }),
    },
    // The API takes `caller` only when no token is present, and only from a
    // holder of the service secret.
    body: JSON.stringify({ tool: name, args, surface, ...(!userToken && trustedCaller && { caller: trustedCaller }) }),
  });
  if (!res.ok) return { error: `Tool call failed with status ${res.status}` };
  const body = await res.json();
  return body?.ok ? body.data : { error: body?.error || 'Tool failed' };
}

export async function executeWebSearch(query: string, perplexityKey?: string): Promise<unknown> {
  if (!perplexityKey) return { error: 'Web search is unavailable right now.' };

  const res = await meteredCompletionFetch('https://api.perplexity.ai/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${perplexityKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'sonar',
      messages: [
        { role: 'system', content: 'Be precise and factual. Include dates and sources.' },
        { role: 'user', content: query },
      ],
    }),
  }, { feature: 'assistant_search', model: 'sonar', provider: 'perplexity' });
  if (!res.ok) return { error: `Web search failed: ${res.status}` };

  const data = await res.json();
  return {
    result: (data.choices?.[0]?.message?.content || '').replace(/\[\d+\]/g, ''),
    sources: (data.citations || []).slice(0, 5),
  };
}

// ── The loop ───────────────────────────────────────────────────────────────

/**
 * Run the model with tools until it stops asking for them.
 *
 * Every round is one gateway call. Tool calls inside a round run in parallel —
 * the model routinely asks for three lookups at once and serialising them is
 * the difference between a 2s and a 6s answer.
 */
export async function runAgentLoop(opts: AgentOptions): Promise<AgentResult> {
  const {
    messages,
    requireCompleteReply = false,
    systemPrompt,
    livePrompt,
    feature,
    publicContent,
    guide,
    surface,
    userToken,
    trustedCaller,
    adminToken,
    model,
    lovableApiKey,
    perplexityKey,
    ownKeyWallet,
    // An admin question is a chain, not a lookup: reports spiked, so what
    // shipped, so what does that commit do, so what is the log saying. Five
    // rounds runs out halfway through that and the answer arrives half-derived.
    // The Assistant page gained a version of the same problem with the source
    // tools — search, then read what the search found, before it has learned
    // anything — and the final round withholds tools, so five left it four.
    // The live code map adds a step in front (map, search, read), hence eight.
    maxRounds = surface === 'chat' ? 3 : surface === 'admin' ? 9 : 8,
    maxTokens = surface === 'chat' ? 700 : 3000,
    // A hundred seconds on the Assistant page rather than sixty. A source
    // question is the heaviest thing it does — a search, then a file, each one
    // carried into every later round — and sixty was landing mid-chain, at
    // which point the salvage turn below gets what little time is left. What
    // the user then saw was not a slow answer but a *wrong* one: the loop
    // throws, the single-shot fallback answers from the prompt alone, and it
    // says it cannot read the code while the log shows it just did.
    timeoutMs = surface === 'chat' ? 20_000 : surface === 'admin' ? 120_000 : 100_000,
  } = opts;

  // A tool API that is down must cost the Riftn lookups, not the answer. The
  // caller's own catch falls all the way back to the single-shot path, which
  // answers with no tools and no idea it lost any — running the loop without
  // the catalog keeps web_search, the platform knowledge and the rules that
  // say to admit a failed lookup. Same reasoning as the streaming variant.
  let catalog: Awaited<ReturnType<typeof fetchToolCatalog>> = [];
  try {
    catalog = await fetchToolCatalog(surface, adminToken);
  } catch (err) {
    console.error('[Agent] tool catalog unavailable, answering without tools:', err);
  }
  const allTools = [...catalog, WEB_SEARCH_TOOL, ...(guide ? [guideTool(guide)] : [])];
  const toolSchemas = allTools.map((t) => ({
    type: 'function' as const,
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  // These two read a repeated opening at a fraction of the price, and the tools
  // are part of it. So they stay listed and are switched off by name instead.
  const withoutTools = isAssistantModel(model) ? { tools: toolSchemas, tool_choice: 'none' } : {};

  const convo: Array<Record<string, unknown>> = [
    ...(livePrompt && isAssistantModel(model)
      ? [{ role: 'system', content: systemPrompt }, { role: 'system', content: livePrompt }]
      : [{ role: 'system', content: livePrompt ? `${systemPrompt}\n\n${livePrompt}` : systemPrompt }]),
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  const cards = new Set<string>();
  const trace: ToolTraceEntry[] = [];
  const deadline = Date.now() + timeoutMs;
  let rounds = 0;

  for (let round = 0; round < maxRounds; round++) {
    rounds = round + 1;
    const remaining = deadline - Date.now();
    if (remaining <= 1000) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);

    // On the last round the tools are withheld, so the model has to answer from
    // what it already gathered rather than asking for more and returning
    // nothing usable.
    const isFinalRound = round === maxRounds - 1;

    let data: any;
    try {
      const res = await postCompletion(
        {
          model,
          messages: convo,
          ...(isFinalRound ? withoutTools : { tools: toolSchemas }),
          max_completion_tokens: maxTokens,
        },
        lovableApiKey,
        controller.signal,
        ownKeyWallet,
        feature,
        publicContent,
      );
      if (!res.ok) throw new Error(`Gateway ${res.status}: ${(await res.text()).slice(0, 300)}`);
      data = await res.json();
    } finally {
      clearTimeout(timer);
    }

    // A provider can return fluent but unfinished text, or an incomplete tool
    // call, when it uses its last token. Finish from the existing context.
    if (requireCompleteReply && completionHitTokenLimit(data)) {
      console.warn('[Board] Provider reached its output limit; requesting a shorter answer');
      break;
    }
    const choice = data?.choices?.[0]?.message;
    if (!choice) throw new Error('Gateway returned no message');

    const toolCalls = choice.tool_calls || [];
    if (!toolCalls.length) {
      const text = (choice.content || '').trim();
      return { text: text + missingCards(cards, text), trace, rounds, model };
    }

    // Echo the assistant turn back verbatim — the API requires the tool_calls
    // message to precede its tool results.
    // Only the portable fields. Groq's gpt-oss adds `reasoning`, and echoing
    // it back is a 400 on the next round.
    convo.push({ role: 'assistant', content: choice.content ?? '', tool_calls: choice.tool_calls, ...(choice.turn && { turn: choice.turn }) });

    const results = await Promise.all(
      toolCalls.map(async (call: any) => {
        const name = call.function?.name;
        let args: Record<string, unknown> = {};
        try {
          args = call.function?.arguments ? JSON.parse(call.function.arguments) : {};
        } catch {
          args = {};
        }

        const started = Date.now();
        let output: unknown;
        try {
          output =
            name === 'web_search'
              ? await executeWebSearch(String(args.query || ''), perplexityKey)
              : guide && name === GUIDE_TOOL
              ? readGuide(guide, args.topics)
              : await executeDeHubTool(name, args, userToken, surface, adminToken, trustedCaller);
        } catch (err) {
          output = { error: err instanceof Error ? err.message : 'Tool threw' };
        }

        const ok = !(output && typeof output === 'object' && 'error' in (output as any));
        if (surface === 'assistant' && name !== 'web_search') rememberCard(cards, output);
        trace.push({ tool: name, args, ok, ms: Date.now() - started });

        return {
          role: 'tool',
          tool_call_id: call.id,
          name,
          content: JSON.stringify(output).slice(0, 12_000),
        };
      }),
    );

    convo.push(...results);
  }

  // The deadline or the provider output limit ended the loop. Spend a
  // few seconds turning whatever was gathered into an answer rather than
  // throwing away the work.
  //
  // Fifteen rather than eight: this turn carries every tool result the loop
  // gathered, so it is the largest request of the whole run and the slowest to
  // come back. Aborting it does not degrade the answer, it destroys it — the
  // throw lands in the caller's catch and the reply comes from the prompt
  // alone, which is the one outcome worse than waiting.
  const salvage = new AbortController();
  const salvageTimer = setTimeout(() => salvage.abort(), 15_000);
  try {
    const finalRes = await postCompletion(
      {
        model,
        messages: [
          ...convo,
          {
            role: 'user',
            content: requireCompleteReply
              ? 'Answer the original request now in one complete sentence using the facts already available.'
              : 'Answer now using only what you have already looked up. Do not request more data.',
          },
        ],
        ...withoutTools,
        max_completion_tokens: maxTokens,
      },
      lovableApiKey,
      salvage.signal,
      ownKeyWallet,
      feature,
      publicContent,
    );
    if (!finalRes.ok) throw new Error(`Gateway ${finalRes.status} on final turn`);
    const finalData = await finalRes.json();
    if (requireCompleteReply && completionHitTokenLimit(finalData)) {
      throw new Error('Provider truncated the final board reply');
    }

    const text = (finalData?.choices?.[0]?.message?.content || '').trim();
    return {
      text: text + missingCards(cards, text),
      trace,
      rounds,
      model,
    };
  } finally {
    clearTimeout(salvageTimer);
  }
}
