import assert from 'node:assert/strict';
import { AccountMcpAuth } from './account-mcp-auth.js';
import { handleAccountMcp, pkce, RESOURCE, ORIGIN, SCOPES } from './account-mcp.js';

/** Shared by the connector tests: a pretend Riftn, a connection store and a signed-in app. */
export const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
export const jobId = '9dbdd100-45bc-4a9c-a8c2-9ea19a933001';
export class Storage {
  data = new Map(); queue = Promise.resolve();
  async get(key) { return structuredClone(this.data.get(key)); }
  async put(key, value) { this.data.set(key, structuredClone(value)); }
  async delete(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) this.data.delete(key); }
  async getAlarm() { return this.alarm; }
  async setAlarm(value) { this.alarm = value; }
  async list({ prefix = '', startAfter = '', limit = 1000 } = {}) { return new Map([...this.data].sort().filter(([key]) => key.startsWith(prefix) && key > startAfter).slice(0, limit)); }
  transaction(callback) { const next = this.queue.then(() => callback(this)); this.queue = next.catch(() => {}); return next; }
}
export function fixture(extra) {
  const calls = [], store = new Storage();
  const sessions = [];
  const fetcher = async (url, init = {}) => {
    // The connector's own Riftn session is plumbing, kept out of `calls`.
    if (String(url).endsWith('/auth/connector-session')) {
      const token = new Headers(init.headers).get('Authorization')?.slice(7);
      sessions.push({ kind: 'issue', token });
      return Response.json({ status: true, token, refreshToken: `session-${token}-0` });
    }
    if (String(url).endsWith('/auth/refresh')) {
      const { refreshToken } = JSON.parse(init.body);
      sessions.push({ kind: 'refresh', refreshToken });
      const [, token, n] = /^session-(\w+)-(\d+)$/.exec(refreshToken);
      return Response.json({ status: true, accessToken: token, refreshToken: `session-${token}-${Number(n) + 1}` });
    }
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/auth/verify')) {
      const token = new Headers(init.headers).get('Authorization');
      return token === 'Bearer one' ? Response.json({ address: A }) : token === 'Bearer two' ? Response.json({ address: B }) : Response.json({ error: 'Invalid token' }, { status: 401 });
    }
    if (String(url).endsWith('/ai-quote')) return Response.json({ priceDhb: 100, priceUsd: 0.1 });
    if (extra) return extra(String(url), init);
    throw new Error(`Unexpected upstream request: ${url}`);
  };
  const object = new AccountMcpAuth({ storage: store }, {}, fetcher);
  // Everything goes in through the front door, as it does on riftn.com.
  const env = { ACCOUNT_MCP: { idFromName: name => name, get: () => object } };
  const service = { fetch: request => handleAccountMcp(request, env, undefined, fetcher), bearer: request => object.bearer(request.headers.get('Authorization')), alarm: () => object.alarm() };
  return { service, object, store, calls, sessions, fetcher };
}
export const req = (path, method = 'GET', body, headers = {}) => new Request(ORIGIN + path, {
  method, headers: { ...(body && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {}), ...headers },
  ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
});
export async function pending(f, { scope = SCOPES.join(' '), redirect = 'https://chatgpt.com/callback' } = {}) {
  const registration = await f.service.fetch(req('/mcp/oauth/register', 'POST', { client_name: 'Test chat', redirect_uris: [redirect], token_endpoint_auth_method: 'none' }));
  assert.equal(registration.status, 201);
  const { client_id } = await registration.json();
  const verifier = 'a'.repeat(64);
  const params = new URLSearchParams({ client_id, redirect_uri: redirect, resource: RESOURCE, response_type: 'code', code_challenge_method: 'S256', code_challenge: await pkce(verifier), scope, state: 'state with punctuation !' });
  const authorize = await f.service.fetch(req('/mcp/oauth/authorize?' + params));
  assert.equal(authorize.status, 302);
  const request_id = new URL(authorize.headers.get('Location')).searchParams.get('authorization');
  return { client_id, redirect, verifier, request_id, params };
}
export async function approve(f, flow, token = 'one', approve = true, choices = { scopes: SCOPES }) {
  return f.service.fetch(req('/mcp/oauth/approve', 'POST', { request_id: flow.request_id, approve, ...choices }, { Origin: ORIGIN, 'x-dehub-token': token }));
}
export async function exchange(f, flow, code, overrides = {}) {
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, client_id: flow.client_id, redirect_uri: flow.redirect, code_verifier: flow.verifier, resource: RESOURCE, ...overrides });
  return f.service.fetch(req('/mcp/oauth/token', 'POST', body.toString()));
}
export async function connect(f, options = {}, token = 'one') {
  const flow = await pending(f, options);
  const consent = await approve(f, flow, token, true, { scopes: SCOPES, daily_tokens: options.daily_tokens });
  assert.equal(consent.status, 200);
  const redirect = new URL((await consent.json()).redirect);
  assert.equal(redirect.searchParams.get('state'), 'state with punctuation !');
  const code = redirect.searchParams.get('code');
  const exchanged = await exchange(f, flow, code);
  assert.equal(exchanged.status, 200);
  return { ...flow, code, ...await exchanged.json() };
}
export const rpc = (f, name, args, token) => f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, token ? { Authorization: `Bearer ${token}` } : {}));
