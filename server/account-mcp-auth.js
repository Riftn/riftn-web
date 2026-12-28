import { API, DAILY_LIMITS, DEFAULT_TOKEN_LIMIT, INTERNAL, MCP_ORIGINS, ORIGIN, SCOPE, SCOPES, NOT_FOR_CHATGPT, SENSITIVE_SCOPES, SPENDING_SCOPES, TOKEN_LIMITS, areasOf, clientIp, hash, isChatGpt, json, originOf, pkce, random, readJson, readText, resourceOf, verifySession } from './account-mcp-kit.js';
import { runPayment } from './account-mcp-pay.js';

const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
// A grant stays linked while it is used: each refresh pushes the deadline out.
const GRANT_TTL = 30 * DAY;
const CLIENT_TTL = 90 * DAY;
// Long enough to make a Riftn account on the way.
const PENDING_TTL = 30 * MINUTE;
// Riftn access tokens last 15 minutes, so rotate the connector's own session early.
const SESSION_REFRESH_AFTER = 12 * MINUTE;
// A session that was just checked is not checked again on every call.
const VERIFY_REUSE = MINUTE;
// An app that lost our answer may ask once more with the refresh token it still has.
const REFRESH_GRACE = 2 * MINUTE;
// Personal keys: at most this many per person, shown once, stored hashed.
const MAX_KEYS = 10;
// Agent sessions from the server last 10 minutes; reuse them for 8.
const AGENT_SESSION_REUSE = 8 * MINUTE;
const ACTIVITY_KEPT = 200;
const oauthError = (message, code = 'invalid_request', status = 400) => json({ error: code, error_description: message }, status);

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
// Desktop apps that open their own address instead of a web page.
const APP_SCHEMES = ['cursor:', 'vscode:', 'vscode-insiders:', 'windsurf:', 'raycast:', 'zed:', 'warp:', 'goose:', 'claude:'];
const isLoopback = url => url.protocol === 'http:' && LOOPBACK.includes(url.hostname);
export function validRedirect(value) {
  try {
    const u = new URL(value);
    if (typeof value !== 'string' || value.length > 2048 || u.username || u.password || u.hash) return false;
    return (u.protocol === 'https:' && !u.port) || isLoopback(u) || APP_SCHEMES.includes(u.protocol);
  } catch { return false; }
}
/** Exact match, except that an app on the person's own computer picks a new port each time. */
export function redirectAllowed(registered, value) {
  if (!validRedirect(value)) return false;
  if (registered.includes(value)) return true;
  const asked = new URL(value);
  return isLoopback(asked) && registered.some(entry => {
    const known = new URL(entry);
    return isLoopback(known) && known.hostname === asked.hostname && known.pathname === asked.pathname && known.search === asked.search;
  });
}
/** A client ID that is the web address of the app's own description. */
export function isClientDocument(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && value.length <= 512 && u.pathname.length > 1 && !u.username && !u.password && !u.port && !u.hash && !/[?]/.test(value)
      && /^(?!\d+(\.\d+){3}$)([a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname) && !/(^|\.)(local|internal|localhost|riftn\.com|dehub\.io)$/.test(u.hostname);
  } catch { return false; }
}
// Only these end a connection. A slow or busy server never does.
const signIn = message => Object.assign(new Error(message), { status: 401 });
const ENDED = 'Expired or revoked connection. Link your Riftn account again.';
const live = row => row && row.expires > Date.now() ? row.value : null;
const record = (value, ttl) => ({ value, expires: Date.now() + ttl });
// Clients may leave the RFC 8707 resource out, add a trailing slash or connect to a
// smaller tool list (/mcp/only/books,live). Anything else is refused.
const resourceOk = (value, origin) => {
  if (!value) return true;
  const plain = value.replace(/\/$/, '');
  return plain === `${origin}/mcp` || (plain.startsWith(`${origin}/mcp/only/`) && !!areasOf(new URL(plain).pathname));
};
// Apps whose web address we know. Every other app is shown with a warning.
const TRUSTED_HOSTS = ['claude.ai', 'claude.com', 'chatgpt.com', 'openai.com', 'vscode.dev', 'cursor.com', 'cursor.sh', 'mistral.ai', 'perplexity.ai', 'riftn.com', 'dehub.io'];
const isTrusted = value => { const u = new URL(value); return u.protocol === 'https:' && TRUSTED_HOSTS.some(host => u.hostname === host || u.hostname.endsWith(`.${host}`)); };
/** Switched on when the connect screen opens. Messages and paying stay off unless an app we know, or one on the person's computer, asked for something specific. */
const suggested = ({ scopes, trusted, redirect }) => (trusted || !redirect.startsWith('https:')) && scopes.length < SCOPES.length - NOT_FOR_CHATGPT.length ? scopes : scopes.filter(s => !SENSITIVE_SCOPES.includes(s));
const tokenLimit = value => TOKEN_LIMITS.includes(Number(value)) ? Number(value) : DEFAULT_TOKEN_LIMIT;
const scopeList = value => [...new Set(String(value || '').split(' ').filter(Boolean))];

// Only this Durable Object can read connection credentials. Nothing uses a caller-
// supplied wallet as identity. OAuth codes and bearer credentials are stored hashed.
export class AccountMcpAuth {
  constructor(state, _env, fetcher = (...args) => fetch(...args)) { this.state = state; this.store = state.storage; this.fetcher = fetcher; }
  async get(key) { return live(await this.store.get(key)); }
  async put(key, value, ttl) {
    await this.store.put(key, record(value, ttl));
    if (!await this.store.getAlarm()) await this.store.setAlarm(Date.now() + HOUR);
  }
  /** Drafts from before they moved into the composer. They are only read and cleared here now. */
  async drafts(wallet, action, input = {}) {
    const key = `drafts:${wallet}`;
    return this.store.transaction(async tx => {
      const drafts = live(await tx.get(key)) || [];
      if (action === 'list') return drafts;
      const next = drafts.filter(draft => draft.id !== input.id);
      if (next.length !== drafts.length) await tx.put(key, record(next, 180 * DAY));
      return { deleted: next.length !== drafts.length };
    });
  }
  async alarm() {
    const cursor = await this.store.get('_gc');
    const rows = await this.store.list({ ...(cursor ? { startAfter: cursor } : {}), limit: 256 });
    const expired = [...rows].filter(([key, row]) => key !== '_gc' && row.expires <= Date.now()).map(([key]) => key);
    if (expired.length) await this.store.delete(expired);
    if (rows.size === 256) await this.store.put('_gc', [...rows.keys()].at(-1)); else await this.store.delete('_gc');
    await this.store.setAlarm(Date.now() + (rows.size === 256 ? 60000 : HOUR));
  }
  async budget(key, limit, window = 60000) {
    return this.store.transaction(async tx => {
      const previous = live(await tx.get(`rate:${key}`)) || 0;
      if (previous >= limit) return false;
      const current = await tx.get(`rate:${key}`);
      await tx.put(`rate:${key}`, { value: previous + 1, expires: current?.expires > Date.now() ? current.expires : Date.now() + window });
      return true;
    });
  }
  async spend(wallet, kind, requestId) {
    return this.store.transaction(async tx => {
      const chargedKey = requestId ? `charged:${wallet}:${kind}:${requestId}` : null;
      if (chargedKey && live(await tx.get(chargedKey))) return true;
      const key = `rate:day:${kind}:${wallet}`;
      const current = await tx.get(key);
      const count = live(current) || 0;
      if (count >= DAILY_LIMITS[kind]) return false;
      const expires = current?.expires > Date.now() ? current.expires : Date.now() + DAY;
      await tx.put(key, { value: count + 1, expires });
      if (chargedKey) await tx.put(chargedKey, record(true, DAY));
      return true;
    });
  }
  /** Gives a slot back when nothing happened. */
  async unspend(wallet, kind, requestId) {
    return this.store.transaction(async tx => {
      const key = `rate:day:${kind}:${wallet}`, current = await tx.get(key);
      if (live(current)) await tx.put(key, { ...current, value: Math.max(0, current.value - 1) });
      if (requestId) await tx.delete(`charged:${wallet}:${kind}:${requestId}`);
    });
  }
  async consume(key, validate) {
    return this.store.transaction(async tx => {
      const value = live(await tx.get(key));
      if (!value || !validate(value)) return null;
      await tx.delete(key);
      return value;
    });
  }
  async bearer(authorization) {
    const raw = authorization || '';
    if (!raw) return null;
    const match = /^Bearer (dh[mk]_[a-f0-9]{64})$/i.exec(raw);
    if (!match) throw signIn('Invalid connection token.');
    const personal = match[1].toLowerCase().startsWith('dhk_');
    const access = await this.get(`${personal ? 'key' : 'access'}:${await hash(match[1])}`);
    let grant = access && await this.get(`grant:${access.grant}`);
    if (!grant) throw signIn(ENDED);
    // A connection stays alive while it is used: slide it at most once a day.
    if (grant.deadline - Date.now() < GRANT_TTL - DAY) grant = await this.slide(access.grant);
    const current = await this.fresh(access.grant, grant);
    this.verified ??= new Map();
    const checked = this.verified.get(access.grant);
    if (checked?.token !== current.token || Date.now() - checked.at > VERIFY_REUSE) {
      if (await verifySession(current.token, this.fetcher) !== current.wallet) throw signIn('Riftn session changed. Link your account again.');
      if (this.verified.size > 2000) this.verified.clear();
      this.verified.set(access.grant, { token: current.token, at: Date.now() });
    }
    return { ...current, id: access.grant };
  }
  // The connector gets its own Riftn session (listed in Active sessions) so it
  // outlives the 15 minute browser token it was approved with. Older backends
  // without the endpoint fall back to that browser token.
  async connectorSession(token, clientName) {
    try {
      const response = await this.fetcher(`${API}/auth/connector-session`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientName }), signal: AbortSignal.timeout(12000) });
      const data = response.ok ? await response.json() : null;
      if (typeof data?.token === 'string' && typeof data?.refreshToken === 'string') return { token: data.token, session: data.refreshToken, at: Date.now() };
    } catch { /* fall back below */ }
    return { token, session: null, at: Date.now() };
  }
  // Rotates the connector's Riftn session once per grant at a time; concurrent
  // callers share the same rotation so a refresh token is never used twice.
  async fresh(grantId, grant) {
    if (!grant.session || Date.now() - grant.at < SESSION_REFRESH_AFTER) return grant;
    this.rotations ??= new Map();
    let rotation = this.rotations.get(grantId);
    if (!rotation) {
      rotation = (async () => {
        const current = await this.get(`grant:${grantId}`);
        if (!current?.session || Date.now() - current.at < SESSION_REFRESH_AFTER) return current || grant;
        try {
          const response = await this.fetcher(`${API}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: current.session }), signal: AbortSignal.timeout(12000) });
          const data = await response.json().catch(() => null);
          if (!response.ok || typeof data?.accessToken !== 'string' || typeof data?.refreshToken !== 'string') return current;
          const rotated = { token: data.accessToken, session: data.refreshToken, at: Date.now() }, next = await this.change(grantId, rotated);
          // Ended while the server was answering: the new session goes too.
          if (!next) await this.endSession(rotated);
          return next;
        } catch { return current; }
      })().finally(() => this.rotations.delete(grantId));
      this.rotations.set(grantId, rotation);
    }
    const current = await rotation;
    if (!current) throw signIn(ENDED);
    return current;
  }
  /** Updates a connection as it is now. Null when it was ended meanwhile, so nothing brings it back. */
  async change(grantId, values) {
    return this.store.transaction(async tx => {
      const key = `grant:${grantId}`, current = live(await tx.get(key));
      if (!current) return null;
      const next = { ...current, ...values };
      await tx.put(key, record(next, Math.max(1, next.deadline - Date.now())));
      return next;
    });
  }
  async slide(grantId) {
    const grant = await this.change(grantId, { deadline: Date.now() + GRANT_TTL, used: Date.now() });
    if (!grant) throw signIn(ENDED);
    if (grant.keyHash) await this.put(`key:${grant.keyHash}`, { grant: grantId }, GRANT_TTL);
    await this.put(`owner:${grant.wallet}:${grantId}`, grantId, GRANT_TTL);
    return grant;
  }
  /** Ends the connection here and the Riftn session it was using. */
  async revoke(grantId, grant) {
    this.verified?.delete(grantId);
    await this.store.delete([`grant:${grantId}`, `owner:${grant.wallet}:${grantId}`, ...(grant.keyHash ? [`key:${grant.keyHash}`] : [])]);
    for (const key of this.agents?.keys() ?? []) if (key.startsWith(`${grant.wallet}:`)) this.agents.delete(key);
    await this.endSession(grant);
  }
  async endSession(grant) {
    if (!grant.session) return;
    try {
      await this.fetcher(`${API}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${grant.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: grant.session }), signal: AbortSignal.timeout(8000) });
    } catch { /* The connection is gone here either way; the session runs out by itself. */ }
  }
  // A short server session for one of this person's agents. The server checks
  // ownership on every new session; nothing here trusts the agent name.
  async agentSession(grant, name) {
    const key = `${grant.wallet}:${name.toLowerCase()}`;
    this.agents ??= new Map();
    const cached = this.agents.get(key);
    if (cached && Date.now() - cached.at < AGENT_SESSION_REUSE) return cached.value;
    const data = await readJson(await this.fetcher(`${API}/my-agents/${encodeURIComponent(name)}/session`, { method: 'POST',
      headers: { Authorization: `Bearer ${grant.token}`, 'Content-Type': 'application/json' }, body: '{}', redirect: 'manual', signal: AbortSignal.timeout(12000) }));
    const wallet = String(data.address || '').toLowerCase();
    if (typeof data.token !== 'string' || !/^0x[a-f0-9]{40}$/.test(wallet) || wallet === grant.wallet) throw new Error('That is not one of your agents.');
    const value = { token: data.token, wallet, agentUsername: data.username || name };
    if (this.agents.size > 500) this.agents.clear();
    this.agents.set(key, { at: Date.now(), value });
    return value;
  }
  async issue(grantId, grant) {
    const access = `dhm_${random()}`, refresh = `dhr_${random()}`;
    await this.put(`access:${await hash(access)}`, { grant: grantId }, HOUR);
    await this.put(`refresh:${await hash(refresh)}`, { grant: grantId, client: grant.client }, Math.max(1, grant.deadline - Date.now()));
    return { access_token: access, token_type: 'Bearer', expires_in: 3600, refresh_token: refresh, scope: grant.scopes.join(' ') };
  }
  /** Marks a request as started. Returns what is known when it was sent before. */
  async claim(wallet, kind, id, fingerprint) {
    const key = `operation:${wallet}:${kind}:${id}`;
    return this.store.transaction(async tx => {
      const previous = live(await tx.get(key));
      if (previous) return previous;
      await tx.put(key, record({ fingerprint, pending: true }, DAY));
      return null;
    });
  }
  async activity(wallet, entry) {
    return this.store.transaction(async tx => {
      const key = `activity:${wallet}`, rows = live(await tx.get(key)) || [];
      if (!entry) return rows;
      await tx.put(key, record([entry, ...rows].slice(0, ACTIVITY_KEPT), GRANT_TTL));
    });
  }

  // Payments: prepared, then paid once. Only this object decides whether one may run.
  async preparePayment(grantId, wallet, payment) {
    const grant = await this.get(`grant:${grantId}`);
    if (grant?.wallet !== wallet) throw new Error('Connect Riftn again.');
    const spent = live(await this.store.get(`rate:day:tokens:${grantId}`)) || 0, limit = tokenLimit(grant.dailyTokens), id = crypto.randomUUID();
    const status = payment.free || spent + payment.tokens <= limit ? 'ready' : 'needs_approval';
    const row = { key: `mcp-${id}`, ...payment, id, wallet, grant: grantId, app: grant.clientName, status, at: Date.now() };
    await this.put(`pay:${wallet}:${id}`, row, status === 'ready' ? 15 * MINUTE : DAY);
    return { ...row, spent_today: spent, daily_limit: limit };
  }
  /** `approved`: the person said yes on riftn.com, so the daily limit does not apply. */
  async startPayment(wallet, grantId, id, tokens, approved = false) {
    return this.store.transaction(async tx => {
      const key = `pay:${wallet}:${id}`, row = live(await tx.get(key));
      if (!row || row.grant !== grantId) return { problem: 'No payment waiting with this ID. It may have run out. Prepare it again.' };
      if (row.status === 'done') return { done: row.result };
      if (row.status === 'failed') return { problem: `${row.error} Prepare it again if you still want it.` };
      if (row.status === 'paying' && Date.now() - row.started < 3 * MINUTE) return { problem: 'This payment is on its way. Confirm it again in a minute to see the result. It is never paid twice.' };
      if (row.tokens !== tokens) return { problem: `This payment is ${row.tokens.toLocaleString('en-US')} Tokens. Agree that amount first.` };
      const grant = live(await tx.get(`grant:${grantId}`));
      if (!grant) return { problem: 'This app is no longer connected. Nothing was paid.' };
      const next = { ...row, status: 'paying', started: Date.now() };
      // An earlier try without an answer runs again with the same key and is not counted twice.
      if (!['paying', 'unknown'].includes(row.status) && !row.free) {
        const usedKey = `rate:day:tokens:${grantId}`, used = await tx.get(usedKey), spent = live(used) || 0;
        if (!approved && (row.status === 'needs_approval' || spent + tokens > tokenLimit(grant.dailyTokens))) {
          await tx.put(key, record({ ...row, status: 'needs_approval' }, DAY));
          return { approve: true };
        }
        if (!approved) {
          await tx.put(usedKey, { value: spent + tokens, expires: used?.expires > Date.now() ? used.expires : Date.now() + DAY });
          next.counted = true;
        }
      }
      await tx.put(key, record(next, DAY));
      return { row: next };
    });
  }
  async finishPayment(wallet, id, outcome) {
    return this.store.transaction(async tx => {
      const key = `pay:${wallet}:${id}`, row = live(await tx.get(key));
      if (row?.status !== 'paying') return;
      const next = outcome.result ? { ...row, status: 'done', result: outcome.result } : { ...row, status: outcome.refused ? 'failed' : 'unknown', error: outcome.error };
      await tx.put(key, record(next, 7 * DAY));
      if (!outcome.refused || !row.counted) return;
      const usedKey = `rate:day:tokens:${row.grant}`, used = await tx.get(usedKey);
      if (live(used)) await tx.put(usedKey, { ...used, value: Math.max(0, used.value - row.tokens) });
    });
  }
  /** What this connection spent today and what still waits for the person. */
  async payments(wallet, grantId) {
    const grant = await this.get(`grant:${grantId}`);
    const waiting = [...await this.store.list({ prefix: `pay:${wallet}:`, limit: 200 })].map(([, row]) => live(row)).filter(row => row?.status === 'needs_approval');
    return { daily_limit: tokenLimit(grant?.dailyTokens), spent_today: live(await this.store.get(`rate:day:tokens:${grantId}`)) || 0, waiting: waiting.map(row => ({ payment_id: row.id, what: row.what, tokens: row.tokens })) };
  }

  /** Everything the Worker may ask of this object. The Worker runs the tools; this keeps the books. */
  async op(name, a = {}) {
    switch (name) {
      case 'begin': {
        const grant = await this.bearer(a.authorization);
        const limited = !!a.call && !await this.budget(`tools:${grant?.wallet || await hash(a.ip)}`, 120);
        return { limited, grant: grant && { id: grant.id, token: grant.token, wallet: grant.wallet, scopes: grant.scopes, clientName: grant.clientName, key: !!grant.keyHash, chatgpt: grant.chatgpt, dailyTokens: tokenLimit(grant.dailyTokens) } };
      }
      case 'claim': return this.claim(a.wallet, a.kind, a.id, a.fingerprint);
      case 'settle': return this.put(`operation:${a.wallet}:${a.kind}:${a.id}`, { fingerprint: a.fingerprint, result: a.result }, DAY);
      case 'release': return this.store.delete(`operation:${a.wallet}:${a.kind}:${a.id}`);
      case 'spend': return this.spend(a.wallet, a.kind, a.requestId);
      case 'unspend': return this.unspend(a.wallet, a.kind, a.requestId);
      case 'drafts': return this.drafts(a.wallet, a.action, a.input);
      case 'agent': return this.agentSession(await this.fresh(a.grant, await this.get(`grant:${a.grant}`)), a.name);
      case 'job': return this.get(`job:${a.wallet}:${a.id}`);
      case 'putJob': return this.put(`job:${a.wallet}:${a.id}`, a.job, 7 * DAY);
      case 'activity': return this.activity(a.wallet, a.entry);
      case 'preparePayment': return this.preparePayment(a.grant, a.wallet, a.payment);
      case 'startPayment': return this.startPayment(a.wallet, a.grant, a.id, a.tokens);
      case 'finishPayment': return this.finishPayment(a.wallet, a.id, a.outcome);
      case 'payment': return this.get(`pay:${a.wallet}:${a.id}`);
      case 'payments': return this.payments(a.wallet, a.grant);
      case 'putAsk': return this.put(`ask:${a.id}`, { wallet: a.wallet, fingerprint: a.fingerprint }, 15 * MINUTE);
      case 'takeAsk': return this.consume(`ask:${a.id}`, ask => ask.wallet === a.wallet && ask.fingerprint === a.fingerprint);
      case 'putUpload': return this.put(`upload:${a.id}`, { wallet: a.wallet, grant: a.grant }, HOUR);
      case 'takeUpload': {
        const upload = await this.consume(`upload:${a.id}`, () => true);
        const grant = upload && await this.get(`grant:${upload.grant}`);
        return grant ? { ...upload, token: (await this.fresh(upload.grant, grant)).token } : null;
      }
      default: throw new Error('Unknown request.');
    }
  }
  /** A registered app, or one that describes itself at its own web address. */
  async client(id) {
    if (!isClientDocument(id)) {
      const client = /^[a-f0-9]{64}$/.test(id || '') && await this.get(`client:${id}`);
      return client ? { ...client, trusted: client.redirects.every(isTrusted) } : null;
    }
    const key = `document:${await hash(id)}`, known = await this.get(key);
    if (known) return known;
    try {
      const response = await this.fetcher(id, { headers: { Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(5000) });
      const data = response.ok && JSON.parse(await readText(response, 20480));
      const redirects = Array.isArray(data?.redirect_uris) ? data.redirect_uris : [];
      if (data?.client_id !== id || !redirects.length || redirects.length > 20 || !redirects.every(validRedirect)) return null;
      const host = new URL(id).hostname;
      const client = { redirects, name: String(data.client_name || host).slice(0, 100), host, trusted: isTrusted(id) };
      await this.put(key, client, HOUR);
      return client;
    } catch { return null; }
  }
  /** Spends a refresh token. The same one again shortly after is a lost answer; later it is a stolen copy. */
  async useRefresh(token, client) {
    const key = `refresh:${await hash(token)}`;
    const row = await this.store.transaction(async tx => {
      const value = live(await tx.get(key));
      if (!value || value.client !== client) return null;
      if (!value.used) await tx.put(key, record({ ...value, used: Date.now() }, 7 * DAY));
      return value;
    });
    const grant = row && await this.get(`grant:${row.grant}`);
    if (!grant) return null;
    if (row.used && Date.now() - row.used > REFRESH_GRACE) { await this.revoke(row.grant, grant); return null; }
    return { id: row.grant, grant: await this.fresh(row.grant, grant) };
  }
  async oauth(request, url) {
    const route = url.pathname.slice('/mcp/oauth/'.length), ip = await hash(clientIp(request)), post = request.method === 'POST';
    if (route === 'register' && post) {
      // Chat apps register every new connection from a few shared addresses.
      if (!await this.budget(`register:${ip}`, 300, HOUR)) return oauthError('Registration rate limit reached.', 'temporarily_unavailable', 429);
      const input = JSON.parse(await readText(request, 20480));
      if (!Array.isArray(input.redirect_uris) || !input.redirect_uris.length || input.redirect_uris.length > 5 || !input.redirect_uris.every(validRedirect)) return oauthError('Register 1-5 exact callback addresses: HTTPS, or an app on this computer.', 'invalid_redirect_uri');
      const client_name = String(input.client_name || 'Riftn connection').replace(/\s+/g, ' ').trim().slice(0, 100);
      // The same app gets the same ID, so registering again never piles up.
      const client_id = await hash(JSON.stringify([client_name, input.redirect_uris]));
      await this.put(`client:${client_id}`, { redirects: input.redirect_uris, name: client_name }, CLIENT_TTL);
      return json({ client_id, client_name, redirect_uris: input.redirect_uris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code','refresh_token'], response_types: ['code'], scope: SCOPES.join(' ') }, 201);
    }
    if (route === 'authorize' && request.method === 'GET') {
      const clientId = url.searchParams.get('client_id'), redirect = url.searchParams.get('redirect_uri');
      if (!await this.budget(`authorize:${ip}`, 60)) return oauthError('Please wait before connecting again.', 'temporarily_unavailable', 429);
      const client = await this.client(clientId);
      // Never send anyone to an address the app did not register, not even with an error.
      if (!client || !redirectAllowed(client.redirects, redirect)) return oauthError('Unknown client or callback URL.');
      if (url.searchParams.get('response_type') !== 'code' || url.searchParams.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(url.searchParams.get('code_challenge') || '')) return oauthError('Authorization code with S256 PKCE is required.');
      const asked = url.searchParams.get('resource'), origin = originOf(url);
      if (!resourceOk(asked, origin)) return oauthError(`The resource must be ${resourceOf(url)}.`, 'invalid_target');
      const wanted = scopeList(url.searchParams.get('scope') || SCOPES.join(' ')).filter(s => s !== 'offline_access');
      if (!wanted.length || wanted.some(s => !SCOPES.includes(s))) return oauthError('Unsupported permission requested.', 'invalid_scope');
      const chatgpt = isChatGpt(redirect), scopes = chatgpt ? wanted.filter(s => !NOT_FOR_CHATGPT.includes(s)) : wanted;
      if (!scopes.length) return oauthError('This app cannot ask for that permission.', 'invalid_scope');
      if (this.registered(clientId)) await this.put(`client:${clientId}`, { redirects: client.redirects, name: client.name }, CLIENT_TTL);
      const pending = random();
      await this.put(`pending:${pending}`, { client: clientId, clientName: client.name, clientHost: client.host, trusted: client.trusted, chatgpt, redirect, scopes, origin,
        challenge: url.searchParams.get('code_challenge'), state: (url.searchParams.get('state') || '').slice(0, 2048), resource: asked?.replace(/\/$/, '') || resourceOf(url) }, PENDING_TTL);
      return new Response(null, { status: 302, headers: { Location: `${ORIGIN}/connect/chatgpt?authorization=${pending}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
    }
    if (route === 'request' && request.method === 'GET') {
      const pending = await this.get(`pending:${url.searchParams.get('id')}`);
      if (!pending) return oauthError('Connection request expired. Start again from your chat app.');
      const callback = new URL(pending.redirect);
      return json({ client_name: pending.clientName, callback_origin: callback.host ? `${callback.protocol}//${callback.host}` : callback.protocol, scopes: pending.scopes, trusted: !!pending.trusted, on_device: callback.protocol !== 'https:',
        ...(pending.clientHost ? { client_host: pending.clientHost } : {}), suggested: suggested(pending), token_limits: TOKEN_LIMITS, token_limit: DEFAULT_TOKEN_LIMIT });
    }
    if (['approve','connections','disconnect','keys','limit','permissions','activity','payment'].includes(route)) return this.manage(route, request);
    if (route === 'token' && post) {
      if (!await this.budget(`token:${ip}`, 600)) return oauthError('Please wait before trying again.', 'temporarily_unavailable', 429);
      const body = new URLSearchParams(await readText(request, 20480)), clientId = body.get('client_id') || '';
      if (!resourceOk(body.get('resource'), originOf(url))) return oauthError('Wrong resource.', 'invalid_target');
      if (!this.registered(clientId) && !isClientDocument(clientId)) return oauthError('Unknown client.', 'invalid_client', 401);
      if (body.get('grant_type') === 'authorization_code') {
        const verifier = body.get('code_verifier') || '';
        if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return oauthError('Invalid PKCE verifier.', 'invalid_grant');
        const digest = await pkce(verifier), origin = originOf(url);
        const code = await this.consume(`code:${await hash(body.get('code') || '')}`, row => row.client === clientId && row.redirect === body.get('redirect_uri') && row.challenge === digest && row.origin === origin && (!body.get('resource') || row.resource === body.get('resource').replace(/\/$/, '')));
        if (!code) return oauthError('Invalid or used authorization code.', 'invalid_grant');
        const { id, grant } = await this.link(code.token, { client: code.client, clientName: code.clientName, host: code.clientHost || new URL(code.redirect).host || undefined, chatgpt: code.chatgpt || undefined, wallet: code.wallet, scopes: code.scopes, dailyTokens: code.dailyTokens });
        return json(await this.issue(id, grant));
      }
      if (body.get('grant_type') === 'refresh_token') {
        const used = await this.useRefresh(body.get('refresh_token') || '', clientId);
        if (!used) return oauthError('Connection expired or revoked.', 'invalid_grant');
        if (scopeList(body.get('scope')).some(s => s !== 'offline_access' && !(used.grant.linked || used.grant.scopes).includes(s))) return oauthError('Reconnect to change permissions.', 'invalid_scope');
        try {
          if (await verifySession(used.grant.token, this.fetcher) !== used.grant.wallet) return oauthError('Sign in again.', 'invalid_grant');
          return json(await this.issue(used.id, await this.slide(used.id)));
        } catch (error) {
          if ([401, 403].includes(error.status)) return oauthError('Sign in again.', 'invalid_grant');
          throw error;
        }
      }
      return oauthError('Unsupported grant type.', 'unsupported_grant_type');
    }
    if (route === 'revoke' && post) {
      if (!await this.budget(`token:${ip}`, 600)) return oauthError('Please wait before trying again.', 'temporarily_unavailable', 429);
      const body = new URLSearchParams(await readText(request, 20480)), token = body.get('token') || '';
      const row = await this.get(`${token.startsWith('dhr_') ? 'refresh' : 'access'}:${await hash(token)}`);
      const grant = row && await this.get(`grant:${row.grant}`);
      if (grant && (!body.get('client_id') || grant.client === body.get('client_id'))) await this.revoke(row.grant, grant);
      return json({});
    }
    return oauthError('Unknown connection route.', 'invalid_request', 404);
  }
  registered(id) { return /^[a-f0-9]{64}$/.test(id || ''); }
  /** Saves a new connection with its own Riftn session. */
  async link(token, details) {
    const id = random(), grant = { ...details, ...await this.connectorSession(token, details.clientName), created: Date.now(), used: Date.now(), deadline: Date.now() + GRANT_TTL };
    await this.put(`grant:${id}`, grant, GRANT_TTL);
    if (grant.keyHash) await this.put(`key:${grant.keyHash}`, { grant: id }, GRANT_TTL);
    await this.put(`owner:${grant.wallet}:${id}`, id, GRANT_TTL);
    return { id, grant };
  }
  async owned(wallet) {
    const found = [];
    for (const [key, row] of await this.store.list({ prefix: `owner:${wallet}:`, limit: 200 })) {
      const grant = live(row) && await this.get(`grant:${row.value}`);
      if (grant) found.push([row.value, grant]); else await this.store.delete(key);
    }
    return found;
  }
  /** What a signed-in person does on riftn.com: allow an app, see and end connections, make keys, approve payments. */
  async manage(route, request) {
    if (request.method !== 'POST' || !MCP_ORIGINS.includes(request.headers.get('Origin'))) return oauthError('Open this connection on riftn.com.', 'access_denied', 403);
    const token = request.headers.get('x-dehub-token') || '';
    if (!token || token.length > 8192) return oauthError('Sign in to Riftn first.', 'access_denied', 401);
    const wallet = await verifySession(token, this.fetcher), shown = request.headers.get('x-wallet-address')?.toLowerCase();
    if (shown && shown !== wallet) return oauthError('The selected account changed. Reload and try again.', 'access_denied', 403);
    if (!await this.budget(`manage:${wallet}`, 60)) return oauthError('Please wait before changing connections.', 'temporarily_unavailable', 429);
    const input = JSON.parse(await readText(request, 20480));
    if (route === 'connections') {
      const connections = [];
      for (const [id, grant] of await this.owned(wallet)) {
        connections.push({ id, client_name: grant.clientName, scopes: grant.scopes, expires_at: grant.deadline, kind: grant.keyHash ? 'key' : 'app', ...(grant.keyHint ? { hint: grant.keyHint } : {}), ...(grant.host ? { host: grant.host } : {}), ...(grant.chatgpt ? { chatgpt: true } : {}),
          ...(grant.created ? { created_at: grant.created } : {}), ...(grant.used ? { used_at: grant.used } : {}),
          ...(grant.scopes.some(s => SPENDING_SCOPES.includes(s)) ? { daily_tokens: tokenLimit(grant.dailyTokens), spent_today: live(await this.store.get(`rate:day:tokens:${id}`)) || 0 } : {}) });
      }
      return json({ connections, token_limits: TOKEN_LIMITS });
    }
    if (route === 'activity') return json({ activity: await this.activity(wallet) });
    if (route === 'limit' || route === 'disconnect') {
      const grant = await this.get(`grant:${input.id}`), mine = grant?.wallet === wallet;
      if (route === 'disconnect') { if (mine) await this.revoke(input.id, grant); return json({ disconnected: true }); }
      if (!mine || !TOKEN_LIMITS.includes(input.daily_tokens)) return oauthError('Pick one of the limits for a connection of yours.');
      await this.change(input.id, { dailyTokens: input.daily_tokens });
      return json({ daily_tokens: input.daily_tokens });
    }
    if (route === 'permissions') {
      const grant = await this.get(`grant:${input.id}`);
      if (grant?.wallet !== wallet) return oauthError('That app is no longer connected.', 'invalid_request', 404);
      if (!Array.isArray(input.scopes) || !input.scopes.length || input.scopes.some(s => !SCOPES.includes(s))) return oauthError('Leave at least one permission on, or disconnect the app.', 'invalid_scope');
      if (grant.chatgpt && input.scopes.some(s => NOT_FOR_CHATGPT.includes(s))) return oauthError('ChatGPT can\'t pay with Tokens or rent GPUs.', 'invalid_scope');
      const scopes = SCOPES.filter(s => input.scopes.includes(s));
      // An app may still name everything it was first given when it renews. That keeps working and gives nothing back.
      const linked = SCOPES.filter(s => (grant.linked || grant.scopes).includes(s) || scopes.includes(s));
      if (!await this.change(input.id, { scopes, linked })) return oauthError('That app is no longer connected.', 'invalid_request', 404);
      return json({ scopes });
    }
    if (route === 'payment') return this.decidePayment(wallet, input);
    if (route === 'keys') {
      const name = String(input.name || '').trim().slice(0, 60) || 'Personal key';
      const scopes = scopeList(Array.isArray(input.scopes) ? input.scopes.join(' ') : input.scopes);
      if (!scopes.length || scopes.some(s => !SCOPES.includes(s))) return oauthError('Choose what this key may do.', 'invalid_scope');
      if ((await this.owned(wallet)).filter(([, grant]) => grant.keyHash).length >= MAX_KEYS) return oauthError(`You can have ${MAX_KEYS} keys. Delete one first.`, 'access_denied', 409);
      const key = `dhk_${random()}`;
      const { id, grant } = await this.link(token, { client: 'personal-key', clientName: name, wallet, scopes, dailyTokens: tokenLimit(input.daily_tokens), keyHash: await hash(key), keyHint: key.slice(-4) });
      return json({ id, key, name, scopes, expires_at: grant.deadline }, 201);
    }
    const pending = await this.consume(`pending:${input.request_id}`, () => true);
    if (!pending) return oauthError('Connection request expired or already used.');
    const target = new URL(pending.redirect);
    if (pending.state) target.searchParams.set('state', pending.state);
    target.searchParams.set('iss', pending.origin);
    if (input.approve !== true) { target.searchParams.set('error', 'access_denied'); return json({ redirect: target.href }); }
    // Only what was asked for and left switched on. A page that names nothing gets the everyday set.
    const scopes = Array.isArray(input.scopes) ? pending.scopes.filter(s => input.scopes.includes(s)) : suggested(pending);
    if (!scopes.length) return oauthError('Leave at least one permission on, or cancel.', 'invalid_scope');
    const code = random();
    await this.put(`code:${await hash(code)}`, { ...pending, scopes, dailyTokens: tokenLimit(input.daily_tokens), wallet, token }, MINUTE);
    target.searchParams.set('code', code);
    return json({ redirect: target.href });
  }
  /** Shows, approves or turns down a payment that went past its connection's daily limit. */
  async decidePayment(wallet, input) {
    const row = /^[0-9a-f-]{36}$/.test(input.id || '') && await this.get(`pay:${wallet}:${input.id}`);
    if (!row) return oauthError('This payment has run out or is not yours. Ask for it again.', 'invalid_request', 404);
    const view = (status, error) => json({ id: row.id, app: row.app, what: row.what, to: row.to, tokens: row.tokens, status, ...(error ? { error } : {}) });
    // Asking again about a payment without an answer sends the same one again. It is never paid twice.
    if (input.approve === undefined || !['needs_approval', 'paying', 'unknown'].includes(row.status)) return view(row.status, row.error);
    const grant = await this.get(`grant:${row.grant}`);
    if (!grant) return oauthError('That app is no longer connected.', 'access_denied', 403);
    if (input.approve !== true) {
      if (row.status !== 'needs_approval') return view(row.status, row.error);
      await this.put(`pay:${wallet}:${row.id}`, { ...row, status: 'failed', error: 'You turned this payment down.' }, DAY);
      return view('failed');
    }
    const started = await this.startPayment(wallet, row.grant, row.id, row.tokens, true);
    if (!started.row) return view((await this.get(`pay:${wallet}:${row.id}`))?.status);
    const session = await this.fresh(row.grant, grant);
    const outcome = await runPayment({ fetch: this.fetcher, token: session.token, wallet, scopes: grant.scopes }, started.row);
    await this.finishPayment(wallet, row.id, outcome);
    await this.activity(wallet, { at: Date.now(), app: grant.clientName, tool: 'riftn_confirm_payment', title: row.what, tokens: outcome.result ? row.tokens : 0, ok: !!outcome.result });
    return view(outcome.result ? 'done' : outcome.refused ? 'failed' : 'unknown', outcome.error);
  }
  async fetch(request) {
    try {
      const url = new URL(request.url);
      if (request.url === `${INTERNAL}op` && request.method === 'POST') {
        const { name, args } = await request.json();
        try { return json({ value: await this.op(name, args) }); }
        catch (error) { return json({ error: error.message, status: error.status }); }
      }
      if (url.pathname.startsWith('/mcp/oauth/')) return await this.oauth(request, url);
      return json({ error: 'Unknown route.' }, 404);
    } catch (error) {
      if (error instanceof SyntaxError) return oauthError('Send valid JSON.');
      if (error.status === 401) return oauthError('Sign in to Riftn first.', 'access_denied', 401);
      return oauthError('The connection service could not complete this request. Try again in a minute.', 'temporarily_unavailable', 503);
    }
  }
}
