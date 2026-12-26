import { z } from 'zod/v3';
import { ORIGIN, SCOPE, api, enc, inArea, json, query, random, requestId, riftnDb, stop, success, text, tool, tooLarge, unwrap } from './account-mcp-kit.js';
import { only } from './account-mcp-shape.js';

/** Bringing pictures and videos in, from the web or from the person's computer, and their Riftn files. */

const PICTURE_MAX = 12 * 1048576, VIDEO_MAX = 50 * 1048576;
const OWN = /(^|\.)(riftn\.com|dehub\.io)$/;
/** An address on the open internet, or an error. Never this machine, a private network or Riftn's own servers. */
export function publicUrl(value) {
  let u;
  try { u = new URL(value); } catch { throw stop('Give a full https link.'); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) throw stop('Use a plain https link.');
  if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/.test(u.hostname) || /(^|\.)(local|internal|localhost|intranet|home|lan|corp|test|invalid|arpa|onion)$/.test(u.hostname) || OWN.test(u.hostname)) throw stop('That link can’t be used here.');
  return u;
}
/** What a file really is, read from its first bytes. A name or header can say anything. */
export function kindOf(head) {
  const at = (from, to) => String.fromCharCode(...head.slice(from, to));
  if (head[0] === 0x89 && at(1, 4) === 'PNG') return 'image/png';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (/^GIF8[79]a/.test(at(0, 6))) return 'image/gif';
  if (at(0, 4) === 'RIFF' && at(8, 12) === 'WEBP') return 'image/webp';
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'video/webm';
  if (at(4, 8) === 'ftyp') return at(8, 12) === 'qt  ' ? 'video/quicktime' : /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash)$/.test(at(8, 12)) ? 'video/mp4' : null;
  return null;
}
/** Passes a file on to the person's storage while it arrives, so a big video never has to fit in memory. */
async function keep(ctx, source, name) {
  const known = Number(source.headers.get('Content-Length')) || 0, reader = source.body?.getReader();
  if (!reader) throw stop('The file is empty.');
  try {
    let head = new Uint8Array(0), size = 0, over = false, ended = false;
    while (head.length < 16 && !ended) {
      const { done, value } = await reader.read();
      if (done) ended = true; else { const joined = new Uint8Array(head.length + value.length); joined.set(head); joined.set(value, head.length); head = joined; }
    }
    const type = kindOf(head);
    if (!type) throw stop('Use a JPG, PNG, WebP or GIF picture, or an MP4, WebM or MOV video.');
    const max = type.startsWith('image/') ? PICTURE_MAX : VIDEO_MAX;
    if (known > max) throw tooLarge(max);
    size = head.length;
    let body = new ReadableStream({
      start: out => out.enqueue(head),
      async pull(out) {
        const { done, value } = ended ? { done: true } : await reader.read();
        if (done) return out.close();
        size += value.length;
        if (size > max) { over = true; return out.error(new Error('Too large.')); }
        out.enqueue(value);
      },
    });
    // Storage likes to know the size up front, when the sender told us.
    if (known && !source.headers.get('Content-Encoding') && typeof FixedLengthStream === 'function') body = body.pipeThrough(new FixedLengthStream(known));
    const { upload } = await riftnDb(ctx);
    let url;
    try { url = await upload(body, name, 'imports', type); } catch (error) { throw over ? tooLarge(max) : error; }
    return only({ media_url: url, media_type: type.split('/')[0], format: type, size_kb: Math.ceil(size / 1024), next: type.startsWith('video/') ? 'A video post also needs a thumbnail picture.' : undefined });
  } finally { await reader.cancel().catch(() => {}); }
}

inArea('media');
tool('dehub_import_media', 'Bring in a picture or video from the web', 'Copy a public picture (up to 12 MB) or video (up to 50 MB) into the person\'s Riftn storage and get a media_url for posts, moments, ads, books and stores. Only use files the person may use. Reuse request_id on retries.', {
  request_id: requestId, url: z.string().url().max(4096),
}, SCOPE.social, async (a, ctx) => ctx.once('import', a.request_id, a, async () => {
  let url = publicUrl(a.url), response;
  for (let hop = 0; ; hop++) {
    response = await ctx.fetch(url.href, { redirect: 'manual', headers: { Accept: 'image/*, video/*' }, signal: AbortSignal.timeout(60000) });
    const next = [301, 302, 303, 307, 308].includes(response.status) && response.headers.get('Location');
    if (!next) break;
    await response.body?.cancel();
    if (hop >= 3) throw stop('That link redirects too often.');
    url = publicUrl(new URL(next, url).href);
  }
  if (!response.ok) throw stop(`That site answered with HTTP ${response.status}.`);
  return success(await keep(ctx, response, a.request_id));
}), { open: true, cap: 'message' });
tool('dehub_upload_link', 'Upload a file from this computer', 'Get a private link to upload one picture (up to 12 MB) or video (up to 50 MB) from the person\'s computer with one command. The answer to that upload holds the media_url. The link works once, for an hour.', {}, SCOPE.social, async (_, ctx) => {
  const key = random();
  await ctx.op('putUpload', { id: key });
  const link = `${ORIGIN}/mcp/upload/${key}`;
  return success({ upload_url: link, method: 'PUT', command: `curl -T "FILE" "${link}"`, minutes: 60 });
}, { cap: 'message' });
/** PUT /mcp/upload/<key>: the file itself, straight from the person's computer. */
export async function takeUpload(request, key, { state, fetcher }) {
  if (!['PUT', 'POST'].includes(request.method)) return json({ error: 'Send the file with PUT.' }, 405, { Allow: 'PUT, POST' });
  if (/multipart\/form-data/i.test(request.headers.get('Content-Type') || '')) return json({ error: 'Send the file itself as the body: curl -T FILE LINK' }, 415);
  if (Number(request.headers.get('Content-Length')) > VIDEO_MAX) return json({ error: 'Too large. The limit is 50 MB.' }, 413);
  const owner = /^[a-f0-9]{64}$/.test(key) ? await state('takeUpload', { id: key }) : null;
  if (!owner) return json({ error: 'This upload link was used or has run out. Ask for a new one.' }, 404);
  try { return json(await keep({ fetch: fetcher, token: owner.token, wallet: owner.wallet }, request, crypto.randomUUID())); }
  catch (error) { return json({ error: error.message }, error.status === 400 ? 400 : 502); }
}

// ── My files ────────────────────────────────────────────────────────────────

const fileId = z.string().regex(/^[a-f0-9]{24}$/i);
const mb = bytes => Math.round((bytes || 0) / 1048576 * 10) / 10;
tool('dehub_my_files', 'See my files', 'List the files and folders in the person\'s private Riftn storage, search them, or get a short-lived download link for one file.', {
  folder_id: fileId.optional(), filter: z.enum(['all', 'recent', 'starred', 'shared', 'trash']).default('all'), search: text(80).optional(), download_file_id: fileId.optional(),
}, SCOPE.read, async (a, ctx) => {
  if (a.download_file_id) return success({ file_id: a.download_file_id, ...unwrap(await api(ctx, `/drive/files/${a.download_file_id}/download`)) });
  const [me, found] = (await Promise.all([api(ctx, '/drive/me'), api(ctx, `/drive/list?${query({ folderId: a.folder_id, filter: a.filter === 'all' ? '' : a.filter, q: a.search })}`)])).map(unwrap);
  return success(only({ space: only({ used_mb: mb(me.quota?.usedBytes), total_mb: mb(me.quota?.limitBytes) }), path: (found.path || []).map(row => row.name), folders: (found.folders || []).map(row => ({ folder_id: row.id, name: row.name })),
    files: (found.files || []).slice(0, 200).map(row => only({ file_id: row.id, name: row.name, kind: row.kind, size_mb: mb(row.size), starred: row.starred || undefined, added_at: row.createdAt })), url: `${ORIGIN}/app/files` }));
}, { read: true });
tool('dehub_manage_files', 'Organise or share my files', 'Make a folder, rename, move, star, bin or restore files, or make a link that lets others see or download one file or folder.', {
  action: z.enum(['new_folder', 'rename', 'move', 'star', 'unstar', 'trash', 'restore', 'share_link']), file_ids: z.array(fileId).max(100).optional(), folder_id: fileId.optional().describe('The folder to act on, or to move into.'), name: text(120).optional(), allow_download: z.boolean().default(true), password: text(100).optional(), expires: z.enum(['1d', '7d', '30d', 'never']).default('7d'),
}, SCOPE.social, async (a, ctx) => {
  const call = async (path, method, body) => unwrap(await api(ctx, `/drive/${path}`, method, body)), ids = a.file_ids ?? [];
  if (a.action === 'new_folder') { if (!a.name) throw stop('Give the folder a name.'); const made = await call('folders', 'POST', { name: a.name, parentId: a.folder_id }); return success({ folder_id: made.id, name: made.name }); }
  if (a.action === 'rename') {
    if (!a.name || (!ids.length === !a.folder_id) || ids.length > 1) throw stop('Give one file or folder and its new name.');
    await call(ids.length ? `files/${ids[0]}` : `folders/${a.folder_id}`, 'PATCH', { name: a.name });
    return success({ renamed: true, name: a.name });
  }
  if (a.action === 'share_link') {
    if ((!ids.length === !a.folder_id) || ids.length > 1) throw stop('Share one file or one folder.');
    const made = await call('shares', 'POST', only({ fileId: ids[0], folderId: a.folder_id, mode: 'link', role: a.allow_download ? 'download' : 'view', password: a.password, expires: a.expires }));
    return success(only({ shared: true, link: `${ORIGIN}/f/${enc(made.slug)}`, password: a.password ? true : undefined, until: made.expiresAt }));
  }
  if (!ids.length && a.action !== 'trash') throw stop('Give the file_ids.');
  await call('bulk', 'POST', { action: a.action, ids, ...(a.action === 'move' ? { folderId: a.folder_id ?? null } : a.folder_id ? { folderIds: [a.folder_id] } : {}) });
  return success({ done: a.action, files: ids.length });
}, { destructive: true, open: true });
