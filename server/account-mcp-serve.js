import { INTERNAL, ORIGIN, PRICE_INPUTS, SCOPES, NOT_FOR_CHATGPT, VERSION, accountTools, json, originOf, readText, withoutPaying } from './account-mcp-kit.js';
import { NeedsAnswer, callAccountTool, missingScope, resourceMetadata, toolsFor } from './account-mcp-call.js';
import { complete, getPrompt, instructions, listPrompts, listResources, listTemplates, readResource } from './account-mcp-guide.js';

/**
 * The protocol side of the connector, for both kinds of clients: the ones that
 * start with `initialize`, and the newer stateless ones (2026-07-28) that send
 * their version with every request. Tools run here, in the Worker. The one
 * connection store is only asked who is calling and what is still allowed.
 */
export const MODERN = '2026-07-28';
const OLDER = ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'];
const META = 'io.modelcontextprotocol/';
const SERVER = { name: 'riftn', title: 'Riftn', version: VERSION, websiteUrl: `${ORIGIN}/connect`,
  icons: [{ src: `${ORIGIN}/icon-512.png`, mimeType: 'image/png', sizes: ['512x512'] }] };
const CAPABILITIES = { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false }, prompts: { listChanged: false }, completions: {} };
const SMALL = 65536, LARGE = 5_700_000, MINUTE = 60000;
// Only these take more than a small request: pictures inside it, and whole chapters.
const ROOM = { riftn_create_post: LARGE, riftn_create_ad: LARGE, riftn_create_moment: LARGE, riftn_write_chapter: 400_000 };

/** The tools were called dehub_… before the move to Riftn. Apps that still know those names keep working. */
const renamed = name => typeof name === 'string' ? name.replace(/^dehub_/, 'riftn_') : name;

/** Calls the connection store over its private address. */
export const remoteState = stub => async (name, args) => {
  const response = await stub.fetch(new Request(`${INTERNAL}op`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, args }) }));
  const answer = await response.json();
  if (answer.error) throw Object.assign(new Error(answer.error), { status: answer.status });
  return answer.value;
};

const decoded = value => {
  const match = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(value || '');
  if (!match) return value;
  try { return new TextDecoder().decode(Uint8Array.from(atob(match[1]), c => c.charCodeAt(0))); } catch { return value; }
};
/** What is wrong with a stateless request, or null. */
function modernProblem(request, rpc, meta) {
  const version = meta[`${META}protocolVersion`], header = request.headers.get('MCP-Protocol-Version');
  if (typeof version !== 'string' || typeof meta[`${META}clientCapabilities`] !== 'object') return [-32602, 'Send the protocol version and client capabilities in _meta.'];
  if (header !== version) return [-32020, 'MCP-Protocol-Version does not match the request.'];
  if (version !== MODERN) return [-32022, 'Unsupported protocol version.', { supported: [MODERN, ...OLDER].sort().reverse(), requested: version }];
  if (request.headers.get('Mcp-Method') !== rpc.method) return [-32020, 'Mcp-Method does not match the request.'];
  const name = { 'tools/call': rpc.params?.name, 'prompts/get': rpc.params?.name, 'resources/read': rpc.params?.uri }[rpc.method];
  if (name !== undefined && decoded(request.headers.get('Mcp-Name')) !== name) return [-32020, 'Mcp-Name does not match the request.'];
  return null;
}
const signInHeader = (origin, path, { error, description, scope }) => ({
  'WWW-Authenticate': `Bearer error="${error}", error_description="${description}", resource_metadata="${resourceMetadata(origin)}${path}", scope="${scope}"`,
});

/** Answers POST /mcp. `later` keeps small jobs running after the answer is sent. */
export async function serveMcp(request, { state, fetcher, ip, areas, later = work => work }) {
  const url = new URL(request.url), origin = originOf(url), chatgpt = /openai/i.test(request.headers.get('User-Agent') || '');
  if (request.method === 'GET' && (request.headers.get('Accept') || '').includes('text/html')) return new Response(null, { status: 302, headers: { Location: `${ORIGIN}/connect`, 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return json({ error: 'Use Streamable HTTP POST.' }, 405, { Allow: 'POST, OPTIONS' });
  const authorization = request.headers.get('Authorization');
  let raw;
  try { raw = await readText(request, authorization ? LARGE : SMALL); } catch { return json({ error: 'Request is too large.' }, 413); }
  let rpc;
  try { rpc = JSON.parse(raw); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON' } }, 400); }
  if (!rpc || Array.isArray(rpc) || rpc.jsonrpc !== '2.0' || typeof rpc.method !== 'string') return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request' } }, 400);
  const name = renamed(rpc.params?.name);
  if (raw.length > (rpc.method === 'tools/call' && Object.hasOwn(ROOM, String(name)) ? ROOM[name] : SMALL)) return json({ error: 'Request is too large.' }, 413);

  const meta = rpc.params?._meta && typeof rpc.params._meta === 'object' ? rpc.params._meta : {};
  const modern = meta[`${META}protocolVersion`] !== undefined || (request.headers.get('MCP-Protocol-Version') || '') >= MODERN;
  const refuse = (code, message, status = 400, data, headers) => json({ jsonrpc: '2.0', id: rpc.id ?? null, error: { code, message, ...(data ? { data } : {}) } }, modern || status === 401 || status === 403 ? status : 200, headers);
  if (rpc.id === undefined) return new Response(null, { status: 202 });
  if (modern) {
    const problem = modernProblem(request, rpc, meta);
    if (problem) return refuse(problem[0], problem[1], 400, problem[2]);
  }

  // Who is calling, and may they call this often? One question to the store.
  const call = rpc.method === 'tools/call', path = areas ? url.pathname : '';
  const everything = () => (chatgpt ? SCOPES.filter(s => !NOT_FOR_CHATGPT.includes(s)) : SCOPES).join(' ');
  let grant = null, limited = false;
  if (authorization || call || rpc.method === 'resources/read' || rpc.method === 'completion/complete') {
    try { ({ grant, limited } = await state('begin', { authorization, ip, call: true })); }
    catch (error) {
      if (error.status !== 401 && error.status !== 403) return json({ error: 'Riftn is busy. Try again in a minute.' }, 503, { 'Retry-After': '30' });
      return refuse(-32001, 'Link your Riftn account again.', 401, undefined, signInHeader(origin, path, { error: 'invalid_token', description: 'Connect Riftn again', scope: everything() }));
    }
  }
  const reply = (value, cache) => json({ jsonrpc: '2.0', id: rpc.id, result: modern
    ? { resultType: 'complete', ...value, ...(cache ? { ttlMs: 5 * MINUTE, cacheScope: grant ? 'private' : 'public' } : {}), _meta: { ...value._meta, [`${META}serverInfo`]: SERVER } } : value });
  if (limited) return call ? reply({ content: [{ type: 'text', text: 'Rate limit reached. Please wait a minute.' }], isError: true }) : refuse(-32000, 'Rate limit reached. Please wait a minute.', 429);

  const ctx = { fetch: fetcher, origin, chatgpt: chatgpt || !!grant?.chatgpt, scopes: grant?.scopes || [], token: grant?.token || '', wallet: grant?.wallet, key: !!grant?.key, app: grant?.clientName,
    op: grant && ((name, args) => state(name, { ...args, wallet: grant.wallet, grant: grant.id })) };
  switch (rpc.method) {
    case 'initialize': return modern ? refuse(-32601, 'Method not found', 404) : reply({ protocolVersion: OLDER.includes(rpc.params?.protocolVersion) ? rpc.params.protocolVersion : '2025-11-25', capabilities: CAPABILITIES, serverInfo: SERVER, instructions: instructions(ctx) });
    case 'server/discover': return reply({ supportedVersions: [MODERN, ...OLDER].sort().reverse(), capabilities: CAPABILITIES, serverInfo: SERVER, instructions: instructions(ctx) }, true);
    case 'ping': return modern ? refuse(-32601, 'Method not found', 404) : reply({});
    case 'tools/list': return reply({ tools: toolsFor({ grant, chatgpt, areas }).map(t => describe(t, chatgpt || !!grant?.chatgpt)) }, true);
    case 'prompts/list': return reply({ prompts: listPrompts(ctx) }, true);
    case 'prompts/get': {
      const prompt = getPrompt(rpc.params?.name, rpc.params?.arguments);
      return prompt.error ? refuse(-32602, prompt.error) : reply(prompt);
    }
    case 'resources/list': return reply({ resources: listResources(ctx) }, true);
    case 'resources/templates/list': return reply({ resourceTemplates: listTemplates() }, true);
    case 'resources/read': {
      const found = await readResource(String(rpc.params?.uri || ''), ctx);
      return found.error ? refuse(modern ? -32602 : -32002, found.error) : reply(found, true);
    }
    case 'completion/complete': return reply({ completion: await complete(rpc.params, ctx) });
    case 'tools/call': break;
    default: return refuse(-32601, 'Method not found', 404);
  }

  const args = rpc.params?.arguments ?? {};
  const tool = accountTools.find(t => t.name === name);
  if (!tool || typeof args !== 'object' || Array.isArray(args)) return refuse(-32602, tool ? 'Arguments must be an object.' : `Unknown tool: ${String(name).slice(0, 80)}`);
  const missing = missingScope(name, args, ctx.scopes);
  // Most apps show their Connect button only for these two answers. ChatGPT reads it from the result instead.
  if (missing && !ctx.chatgpt && !grant) return refuse(-32001, 'Connect your Riftn account to do this.', 401, undefined, signInHeader(origin, path, { error: 'invalid_token', description: 'Connect your Riftn account to do this', scope: everything() }));
  if (missing && !ctx.chatgpt && !ctx.key) return refuse(-32003, 'This needs one more permission.', 403, undefined, signInHeader(origin, path, { error: 'insufficient_scope', description: 'This needs one more permission', scope: [...grant.scopes, missing].join(' ') }));
  const canAsk = modern && !!meta[`${META}clientCapabilities`]?.elicitation;
  let output;
  try { output = await callAccountTool(name, args, { ...ctx, ...(canAsk ? { answers: rpc.params.inputResponses || {}, answerState: rpc.params.requestState } : {}) }); }
  catch (error) {
    if (!(error instanceof NeedsAnswer)) throw error;
    return reply({ resultType: 'input_required', requestState: error.state, inputRequests: { confirm: { method: 'elicitation/create', params: { mode: 'form', message: error.question,
      requestedSchema: { type: 'object', properties: { confirm: { type: 'boolean', title: 'Yes, go ahead' } }, required: ['confirm'] } } } } });
  }
  if (grant && !tool.descriptor.annotations.readOnlyHint) {
    const { url: link, acting_as } = output.structuredContent || {};
    later(ctx.op('activity', { entry: { at: Date.now(), app: grant.clientName, tool: name, title: tool.descriptor.title, ok: !output.isError, ...(acting_as ? { as: acting_as.username } : {}), ...(typeof link === 'string' ? { url: link } : {}) } }).catch(() => {}));
  }
  return reply(output);
}
/** ChatGPT reads the permission from two places; every other app would only read it as noise. */
function describe({ descriptor, chatgpt: only }, chatgpt) {
  if (chatgpt) {
    const { properties, ...schema } = descriptor.inputSchema;
    return { ...descriptor, description: withoutPaying(descriptor.description), inputSchema: { ...schema, properties: Object.fromEntries(Object.entries(properties)
      .filter(([key]) => !PRICE_INPUTS.includes(key) && only[key] !== null)
      .map(([key, input]) => [key, only[key] ? { ...input, enum: only[key] } : input])) } };
  }
  const { securitySchemes, _meta: { securitySchemes: _, 'openai/profile': __, ...meta }, ...rest } = descriptor;
  return Object.keys(meta).length ? { ...rest, _meta: meta } : rest;
}
