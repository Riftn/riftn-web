import { isMediaOrigin, MEDIA_ORIGIN } from './media-origin.js';
import { z } from 'zod/v3';
import { zodToJsonSchema } from 'zod-to-json-schema';

/** Shared building blocks of the Riftn connector: addresses, requests, inputs and the tool list. */

export const VERSION = '4.1.0';
// riftn.com is the home of the connector. dehub.io keeps answering so apps
// linked before the move (and the published ChatGPT app) keep working.
export const ORIGIN = 'https://riftn.com';
export const LEGACY_ORIGIN = 'https://dehub.io';
export const MCP_ORIGINS = [ORIGIN, LEGACY_ORIGIN];
export const RESOURCE = `${ORIGIN}/mcp`;
/** The origin a request came in on: dehub.io or riftn.com. */
export const originOf = url => new URL(url).hostname === 'dehub.io' ? LEGACY_ORIGIN : ORIGIN;
export const resourceOf = url => `${originOf(url)}/mcp`;
export const API = 'https://api.dehub.io/api';
export const SUPABASE = 'https://aigxuutjaqsywioxjefr.supabase.co';
export const EDGE = `${SUPABASE}/functions/v1`;
/** Requests from the Worker to the connection store. Nothing outside can use this name. */
export const INTERNAL = 'https://account-mcp.internal/';
export const CDN = `${MEDIA_ORIGIN}/`;
// The publishable key every page ships with. Row-level security does the guarding.
const PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFpZ3h1dXRqYXFzeXdpb3hqZWZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc2MzY0MzIsImV4cCI6MjA4MzIxMjQzMn0.hjMx0kShuJlaZ26UoG7RFGu3OC_aLR0C1Sf1qdk3x0I';

/** What a person can allow, in the order the connect screen shows it. */
export const SCOPE = {
  read: 'dehub:read', profile: 'dehub:profile', social: 'dehub:social', messages: 'dehub:messages', community: 'dehub:community',
  generate: 'dehub:generate', agents: 'dehub:agents', moderation: 'dehub:moderation', money: 'dehub:money', spend: 'dehub:spend', ads: 'dehub:ads', gpu: 'dehub:gpu',
};
export const SCOPES = Object.values(SCOPE);
/** Permissions that pay with Tokens. */
export const SPENDING_SCOPES = [SCOPE.spend, SCOPE.ads];
/** ChatGPT connections never get these: its rules don't allow selling digital services. */
export const NOT_FOR_CHATGPT = [...SPENDING_SCOPES, SCOPE.gpu];
/** Off on the connect screen until the person turns them on, unless the app asked for just these. */
export const SENSITIVE_SCOPES = [SCOPE.messages, ...NOT_FOR_CHATGPT];
// Writes per day for one person, counted across their own account and all their agents.
export const DAILY_LIMITS = { post: 50, comment: 300, reaction: 1000, follow: 200, repost: 200, profile: 30, message: 200, change: 500 };
/** How many Tokens a day a connection may spend without opening Riftn. 0 asks on Riftn every time. */
export const TOKEN_LIMITS = [0, 1_000, 5_000, 10_000, 50_000, 100_000, 500_000];
export const DEFAULT_TOKEN_LIMIT = 5_000;
export const TOKENS_PER_USD = 1000;

/** ChatGPT apps may not sell digital services, so those connections never get a paying permission. */
export function isChatGpt(redirect) {
  try { return /(^|\.)(chatgpt|openai)\.com$/.test(new URL(redirect).hostname); } catch { return false; }
}
/** Inputs that put a price on something. ChatGPT apps may not sell digital things, so they are left out there. */
export const PRICE_INPUTS = ['price_tokens', 'entry_tokens', 'ticket_tokens', 'chapter_tokens', 'book_tokens', 'free_chapters', 'free_after_days', 'members_only'];
/** Whether these arguments use an input, or a value, that ChatGPT's version of the tool leaves out. */
export const beyondChatGpt = (t, args) => PRICE_INPUTS.some(key => args?.[key])
  || Object.entries(t.chatgpt || {}).some(([key, values]) => args?.[key] !== undefined && !values?.includes(args[key]));
/** The same text without the sentences about paying. The first sentence always stays. */
export const withoutPaying = text => text.split(/(?<=[.!?]) (?=[A-Z0-9])/).filter((sentence, i) => !i || !/_payment\b|\b(in|1,000) Tokens\b|\b(entry|ticket) price\b/.test(sentence)).join(' ');
/** Whether an app is told about a tool. One that was folded into another still answers, but is no longer listed. */
export const offered = (t, chatgpt) => !(chatgpt && (t.chatgpt === false || NOT_FOR_CHATGPT.includes(t.scope)))
  && (!t.old || (chatgpt && !!t.descriptor._meta['openai/profile']));

export const text = (max = 2000) => z.string().trim().min(1).max(max);
const POST_LINK = /^https:\/\/(?:www\.)?(?:riftn\.com|dehub\.io)\/(?:(?:app\/)?post\/|app\/?\?short=)(\d{1,15})(?=$|[/?#&])/i;
/** A post number, or the link to the post. */
export const id = z.preprocess(value => typeof value === 'string' ? POST_LINK.exec(value.trim())?.[1] ?? value.trim() : value, z.string().regex(/^\d{1,15}$/, 'Use the post number or the link to the post.'));
export const uuid = z.string().uuid();
export const recordId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const wallet = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
export const when = z.string().datetime({ offset: true });
export const page = z.number().int().min(1).max(1000).default(1);
export const limit = z.number().int().min(1).max(50).default(20);
export const requestId = uuid.describe('New for each action; the same one only to retry.');
export const who = z.string().trim().min(1).max(100).describe('A Riftn @username or account address.');
// Fetch only Riftn's own stored files. Never fetch caller-selected internal URLs.
export const media = z.string().url().max(4096).refine(value => {
  const u = new URL(value);
  return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
    (isMediaOrigin(u.origin) || (u.hostname === new URL(SUPABASE).hostname && u.pathname.startsWith('/storage/v1/')));
}, 'Use a media URL from your Riftn library or uploads. To use a file from the web, call riftn_import_media first.');

export const enc = encodeURIComponent;
export const unwrap = value => value?.result ?? value;
export const success = payload => ({ content: [{ type: 'text', text: JSON.stringify(payload) }], structuredContent: payload });
export const failure = (message, extra = {}) => ({ ...success({ error: message, ...extra }), isError: true });
export const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
});
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
export const hash = async value => hex(await sha256(value));
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const pkce = async value => btoa(String.fromCharCode(...await sha256(value))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export async function readJson(response) {
  let data;
  try { data = await response.json(); } catch {
    throw Object.assign(new Error(response.status === 429 ? 'Riftn is busy. Wait a minute and try again.' : `Service returned HTTP ${response.status} without a JSON result.`), { status: response.ok ? undefined : response.status });
  }
  if (!response.ok || data?.error || data?.status === false || data?.result === false) {
    const said = [data.error, data.message].find(value => typeof value === 'string' && value !== 'Bad Request') || data.message?.message;
    const error = new Error(String(said || `Service returned HTTP ${response.status}`).replace(/\$?\bDHB\b/g, 'Tokens').slice(0, 500));
    error.status = response.status;
    error.details = Object.fromEntries([['code', 'code'], ['priceDhb', 'price_tokens'], ['paymentRestored', 'payment_restored']].filter(([k]) => data[k] !== undefined).map(([k, name]) => [name, data[k]]));
    throw error;
  }
  return data;
}
/** Stops a tool before anything happened. */
export const stop = (message, details) => Object.assign(new Error(message), { status: 400, ...(details ? { details } : {}) });
/** The service said no before doing anything, so the same request may be sent again. */
export const refused = error => error.status >= 400 && error.status < 500 && ![408, 425].includes(error.status) && !['BUSY', 'IN_PROGRESS'].includes(error.details?.code);

export async function verifySession(token, fetcher = fetch) {
  const result = await readJson(await fetcher(`${API}/auth/verify`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(12000) }));
  const address = typeof result.address === 'string' ? result.address.toLowerCase() : '';
  if (!/^0x[a-f0-9]{40}$/.test(address)) throw new Error('Invalid Riftn session. Sign in again.');
  return address;
}
export async function api(ctx, path, method = 'GET', body, headers = {}) {
  const form = body instanceof FormData || body instanceof ReadableStream;
  const data = await readJson(await ctx.fetch(`${API}${path}`, { method,
    headers: { ...(ctx.token ? { Authorization: `Bearer ${ctx.token}` } : {}), ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: form ? body : body ? JSON.stringify(body) : undefined, ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
    redirect: 'manual', signal: AbortSignal.timeout(form ? 120000 : 25000),
  }));
  return ctx.everyone ? ctx.everyone(data) : data;
}
/** A read that anyone may do, but that uses the connected person when there is one. */
export const query = values => new URLSearchParams(Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]));
export async function edge(ctx, name, body) {
  return readJson(await ctx.fetch(`${EDGE}/${name}`, { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(ctx.token ? { 'x-dehub-token': ctx.token, 'x-wallet-address': ctx.wallet } : {}) },
    body: JSON.stringify(body), signal: AbortSignal.timeout(90000),
  }));
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
/** Riftn's tables and uploads as this person: row-level security reads the wallet from the signed session. */
export async function riftnDb(ctx) {
  const session = ctx.token ? await edge(ctx, 'wallet-session', { client: 'mcp' }) : null;
  if (session && (String(session.wallet).toLowerCase() !== ctx.wallet || typeof session.token !== 'string')) throw new Error('Could not open your account. Try again.');
  const headers = { apikey: PUBLIC_KEY, Authorization: `Bearer ${PUBLIC_KEY}`, ...(session ? { 'x-wallet-address': ctx.wallet, 'x-wallet-session': session.token } : {}) };
  const db = async (path, method = 'GET', body, prefer = 'return=representation') => {
    const response = await ctx.fetch(`${SUPABASE}/rest/v1/${path}`, { method, redirect: 'manual', signal: AbortSignal.timeout(20000),
      headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(method === 'GET' ? {} : { Prefer: prefer }) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    if (response.status === 204 || (response.ok && prefer.includes('minimal'))) return null;
    if ([401, 403].includes(response.status)) {
      const said = await response.json().catch(() => ({}));
      const why = /row-level security/.test(said.message || '') ? 'You are not allowed to do that here.' : said.message;
      throw Object.assign(new Error(why || 'You are not allowed to do that here.'), { status: 400 });
    }
    return readJson(response);
  };
  const upload = async (body, name, folder = 'ads', type = body.type.split(';')[0]) => {
    const ext = EXT[type];
    if (!ext) throw stop('Use a JPG, PNG, WebP or GIF picture, or an MP4, WebM or MOV video.');
    const path = `store-media/${ctx.wallet}/${folder}/${name}.${ext}`;
    const response = await ctx.fetch(`${SUPABASE}/storage/v1/object/${path}`, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(110000),
      headers: { ...headers, 'Content-Type': type, 'Cache-Control': 'max-age=31536000', 'x-upsert': 'true' }, body, ...(body instanceof ReadableStream ? { duplex: 'half' } : {}) });
    if (!response.ok) throw new Error('Could not save the picture or video.');
    return `${SUPABASE}/storage/v1/object/public/${path}`;
  };
  return { db, upload };
}

export const tooLarge = maxBytes => stop(`Too large. The limit is ${maxBytes >= 1048576 ? `${Math.floor(maxBytes / 1048576)} MB` : `${Math.floor(maxBytes / 1024)} KB`}.`);
/** Reads a body into memory, stopping as soon as it passes the limit. */
export async function readBytes(response, maxBytes, type) {
  if (!response.body) return new Blob([], { type });
  if (Number(response.headers.get('Content-Length')) > maxBytes) throw tooLarge(maxBytes);
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw tooLarge(maxBytes);
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return new Blob(chunks, { type });
}
export const readText = async (response, maxBytes) => (await readBytes(response, maxBytes, 'text/plain')).text();
export async function file(ctx, url, kind, maxBytes = 12 * 1048576) {
  const response = await ctx.fetch(media.parse(url), { redirect: 'manual', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw stop('Could not download the Riftn media.');
  const mime = (response.headers.get('Content-Type') || '').split(';')[0];
  if (!mime.startsWith(`${kind}/`)) throw stop(`Expected ${kind} media.`);
  return readBytes(response, maxBytes, mime);
}
/**
 * A form whose files are passed on while they come in, so a big video never has to fit in memory.
 * `files` are [field, filename, url, kind, limit]. Gives the body and its headers.
 */
export async function streamForm(ctx, fields, files) {
  const mark = `riftn${random().slice(0, 32)}`, bytes = value => new TextEncoder().encode(value), parts = [];
  for (const [name, value] of Object.entries(fields)) parts.push(bytes(`--${mark}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  for (const [field, filename, url, kind, max] of files) {
    const response = await ctx.fetch(media.parse(url), { redirect: 'manual', signal: AbortSignal.timeout(110000) });
    if (!response.ok) throw stop('Could not download the Riftn media.');
    const type = (response.headers.get('Content-Type') || '').split(';')[0], size = Number(response.headers.get('Content-Length')) || 0;
    if (!type.startsWith(`${kind}/`)) throw stop(`Expected ${kind} media.`);
    if (size > max) throw tooLarge(max);
    parts.push(bytes(`--${mark}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`), { body: response.body, size: response.headers.get('Content-Encoding') ? 0 : size, max }, bytes('\r\n'));
  }
  parts.push(bytes(`--${mark}--\r\n`));
  let reader = null, seen = 0;
  const body = new ReadableStream({
    async pull(out) {
      for (;;) {
        if (!parts.length) return out.close();
        if (parts[0] instanceof Uint8Array) return out.enqueue(parts.shift());
        reader ??= parts[0].body.getReader();
        const { done, value } = await reader.read();
        if (done) { reader = null; seen = 0; parts.shift(); continue; }
        seen += value.byteLength;
        if (seen > parts[0].max) { await reader.cancel().catch(() => {}); throw tooLarge(parts[0].max); }
        return out.enqueue(value);
      }
    },
  });
  const known = parts.every(part => part instanceof Uint8Array || part.size), total = parts.reduce((sum, part) => sum + (part instanceof Uint8Array ? part.byteLength : part.size), 0);
  return [known && typeof FixedLengthStream === 'function' ? body.pipeThrough(new FixedLengthStream(total)) : body, { 'Content-Type': `multipart/form-data; boundary=${mark}` }];
}
export function inlineImage(value) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length > 5_600_000) throw stop('Provide a PNG, JPEG or WebP data URL under 4 MB.');
  const bytes = Uint8Array.from(atob(match[2]), character => character.charCodeAt(0));
  if (bytes.length > 4 * 1048576) throw stop('Image is too large.');
  return new Blob([bytes], { type: match[1] });
}

/** The name in "@ana" or "https://riftn.com/ana". */
export const nameIn = value => String(value).trim().replace(/^https:\/\/(?:www\.)?(?:riftn\.com|dehub\.io)\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
/** A Riftn account by @username, address or profile link. `lookup` reads the profile of an address too. */
export async function findPerson(ctx, value, lookup = false) {
  const known = wallet.safeParse(value).success ? value.toLowerCase() : '';
  if (known && !lookup) return { address: known };
  const name = nameIn(value);
  const profile = unwrap(await api(ctx, `/account_info/${enc(name)}`));
  const address = String(profile?.address || known).toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(address)) throw stop(`No Riftn account called ${name}.`);
  return { ...profile, address };
}
/** Puts usernames on people an answer only knows by address, with one lookup. The answer still stands when that fails. */
export async function withNames(ctx, payload) {
  const unnamed = [];
  const look = node => {
    if (!node || typeof node !== 'object') return;
    if (!Array.isArray(node) && !node.username && /^0x[a-f0-9]{40}$/i.test(node.wallet ?? node.address ?? '')) unnamed.push(node);
    Object.values(node).forEach(look);
  };
  look(payload);
  const key = node => (node.wallet ?? node.address).toLowerCase(), addresses = [...new Set(unnamed.map(key))].slice(0, 100);
  if (!addresses.length) return payload;
  const people = await api({ ...ctx, token: undefined }, '/account_info/batch', 'POST', { addresses }).then(unwrap).catch(() => []);
  const names = new Map((Array.isArray(people) ? people : []).map(p => [String(p.address).toLowerCase(), p]));
  for (const node of unnamed) {
    const found = names.get(key(node));
    if (found?.username) Object.assign(node, { username: found.username, display_name: node.display_name || found.displayName });
  }
  return payload;
}
export const nameOf = person => person?.username ? `@${person.username}` : person?.displayName || person?.display_name || 'this person';
export const amount = value => Number(String(value ?? 0).replaceAll(',', '')) || 0;
export const tokensText = value => `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${Number(value) === 1 ? 'Token' : 'Tokens'}`;
export const tokenBalance = async ctx => amount((await api(ctx, '/app-tokens/me')).balance);

/** Areas group the tools: for the guide, for smaller tool lists and for the docs. */
export const AREAS = {
  explore: { title: 'Explore Riftn', url: '/' },
  account: { title: 'Your profile and settings', url: '/app/settings' },
  posts: { title: 'Posts, polls and comments', url: '/app' },
  people: { title: 'People you follow, block and report', url: '/app/profile' },
  notifications: { title: 'Notifications', url: '/app/notifications' },
  bookmarks: { title: 'Bookmarks and playlists', url: '/app/bookmarks' },
  messages: { title: 'Messages', url: '/app/messages' },
  communities: { title: 'Communities, events and votes', url: '/app/communities' },
  live: { title: 'Lives, stages and moments', url: '/stages' },
  books: { title: 'Books', url: '/books' },
  media: { title: 'Creator Studio and files', url: '/creator' },
  money: { title: 'Tokens, earnings and payments', url: '/app/wallet' },
  shop: { title: 'Shop and orders', url: '/app/stores' },
  ads: { title: 'Ads', url: '/ads' },
  gpu: { title: 'GPU machines and Unreal Engine games', url: '/gpu' },
  agents: { title: 'Your agents', url: '/app/agents' },
  help: { title: 'Help and connected apps', url: '/connect' },
};

/** The areas in /mcp/only/<areas>, or null when one does not exist. */
export function areasOf(path) {
  const names = path.slice('/mcp/only/'.length).split(',').filter(Boolean);
  return names.length && names.every(name => Object.hasOwn(AREAS, name)) ? names : null;
}

// dehub.io reaches the Worker through the direct gateway, so CF-Connecting-IP is the
// gateway for every visitor. The gateway sets X-Real-IP; only used for rate limits.
export const clientIp = request => (request.headers.get('X-DeHub-Public-Host') === 'dehub.io' && request.headers.get('X-Real-IP')) || request.headers.get('CF-Connecting-IP') || 'unknown';

export const accountTools = [];
const asAgent = z.string().trim().toLowerCase().regex(/^@?[a-z0-9_.-]{1,60}$/).optional()
  .describe('Do this as one of the person\'s own agents, by @username.');
let area = 'explore';
/** The area the next tools belong to. */
export const inArea = name => { if (!AREAS[name]) throw new Error(`Unknown area ${name}`); area = name; };
/**
 * Adds a tool. `cap` counts it against a daily limit, `others` marks results written by
 * other people, `agents` lets it run as one of the person's agents, `aliases`
 * maps input names from older versions. An `old` tool was folded into another one: it
 * still answers, but is not listed. `chatgpt: false` keeps a tool out of ChatGPT, whose
 * rules forbid plans, digital goods for sale and copying from other sites. `chatgpt: { input: [values] }`
 * leaves only those values there, and `{ input: null }` leaves the input out.
 */
export function tool(name, title, description, shape, scope, handler, { destructive = false, open = false, read = false, idempotent = false, profile = false, agents = false, cap = null, others = false, aliases, old = false, chatgpt = true } = {}) {
  const schema = z.object(agents ? { ...shape, as_agent: asAgent } : shape).strict();
  const securitySchemes = scope ? [{ type: 'oauth2', scopes: [scope] }] : [{ type: 'noauth' }];
  const { $schema, ...inputSchema } = zodToJsonSchema(schema, { $refStrategy: 'none' });
  // Every change counts against a daily limit, also the ones without a kind of their own.
  const counted = cap ?? (read || !scope || [SCOPE.generate, ...SPENDING_SCOPES].includes(scope) ? null : 'change');
  accountTools.push({ name, scope, schema, handler, agents, cap: counted, others, aliases, old, chatgpt, area, descriptor: { name, title, description, inputSchema,
    ...(profile ? { outputSchema: { type: 'object', properties: { id: { type: 'string', minLength: 1, pattern: '\\S' }, name: { type: 'string' }, nickname: { type: 'string' } }, required: ['id'], additionalProperties: false } } : {}),
    annotations: { title, readOnlyHint: read, destructiveHint: destructive, openWorldHint: open, idempotentHint: idempotent },
    securitySchemes, _meta: { securitySchemes, ...(profile ? { 'openai/profile': true } : {}) },
  } });
}
