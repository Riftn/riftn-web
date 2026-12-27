import { publicThreadAllowed } from './post-share-card.js';
import { readableSlug } from './search-copy.js';

const origin = 'https://riftn.com';
const api = 'https://api.dehub.io/api';
const perPage = 50;
const groupSize = 10;
const maxPage = 1000;

function escape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function link(path, label) {
  return '<a href="' + escape(origin + path) + '">' + escape(label) + '</a>';
}

export function languageLinks(route, languages, current) {
  if (!languages.length) return '';
  const choices = ['en', ...languages].filter(code => code !== (current || 'en'));
  const items = choices.map(code => {
    const tag = code === 'zh_tw' ? 'zh-TW' : code;
    let name = tag;
    try {
      name = new Intl.DisplayNames([tag], { type: 'language' }).of(tag) || tag;
    } catch { /* A missing display name still has a usable language code. */ }
    const href = origin + route + (code === 'en' ? '' : '?hl=' + code);
    return '<a lang="' + tag + '" hreflang="' + tag + '" href="' + escape(href) + '"><bdi>' + escape(name) + '</bdi></a>';
  });
  return '<details class="dh-list"><summary>Languages</summary><nav aria-label="Languages">' +
    items.join(' · ') + '</nav></details>';
}

export function discoveryLinks(route) {
  if (route !== '/explore') return '';
  return '<nav class="dh-list" aria-label="Browse Riftn">' + [
    link('/explore/archive/creators/1', 'Creator directory'),
    link('/explore/archive/posts/1', 'Public post archive'),
    link('/stores', 'Browse creator stores'),
  ].join(' · ') + '</nav>';
}

function unavailable(status) {
  return new Response(null, { status, headers: status === 503
    ? { 'Cache-Control': 'no-store', 'Retry-After': '60' }
    : { 'Cache-Control': 'no-store' } });
}

// Read one bounded group, not the full sitemap or one API call per post.
// Keep the audience filters of the anonymous catalogue. The quality threshold
// for sitemap submission is deliberately separate from browsing public posts.
export async function publicArchive(url, method, profileAllowed) {
  const match = /^\/explore\/archive\/(creators|posts)\/([1-9]\d{0,3})$/.exec(url.pathname);
  if (!match || Number(match[2]) > maxPage) return unavailable(404);
  const page = Number(match[2]);
  const first = page - (page - 1) % groupSize;
  const group = Math.ceil(page / groupSize);
  const posts = match[1] === 'posts';
  const base = '/explore/archive/' + match[1] + '/';
  const title = (posts ? 'Public posts' : 'Creator directory') + ' · Page ' + page;
  const source = new URL(api + '/sitemap/' + (posts ? 'posts' : 'profiles'));
  if (posts) {
    source.searchParams.set('minId', '1');
    source.searchParams.set('maxId', String(Number.MAX_SAFE_INTEGER));
  }
  source.searchParams.set('page', String(group));
  source.searchParams.set('limit', String(perPage * groupSize));
  let data;
  try {
    const result = await fetch(source.href, { signal: AbortSignal.timeout(6000) });
    if (!result.ok) return unavailable(503);
    data = await result.json();
  } catch {
    return unavailable(503);
  }
  const raw = posts ? data?.result : data?.profiles;
  if (!Array.isArray(raw)) return unavailable(503);
  if (!raw.length) return unavailable(404);
  const links = new Map();
  const handles = new Set();
  for (const row of raw) {
    if (posts) {
      if (!publicThreadAllowed(row) || !/^[1-9]\d{0,14}$/.test(String(row.tokenId))) continue;
      const slug = typeof row.slug === 'string' && /^[a-z0-9][a-z0-9-]{0,120}$/.test(row.slug)
        && /[a-z]/.test(row.slug) && !/^[a-f\d]{24}$/.test(row.slug) ? readableSlug(row.slug) : '';
      const label = slug ? slug.replaceAll('-', ' ') : 'Post #' + row.tokenId;
      links.set('/app/post/' + (slug || row.tokenId), label);
    } else {
      const handle = typeof row?.username === 'string' ? row.username.trim().replace(/^@+/, '') : '';
      const key = handle.toLowerCase();
      if (!/^[a-z0-9_.-]{1,64}$/i.test(handle) || handles.has(key) || !profileAllowed(key, row)) continue;
      handles.add(key);
      links.set('/' + handle, '@' + handle);
    }
  }
  const hasMore = posts ? data.pagination?.hasMore === true : data.totalPages > group;
  const last = first + Math.max(1, Math.ceil(links.size / perPage)) - 1;
  if (page > last) return unavailable(404);
  const offset = (page - first) * perPage;
  const items = [...links].slice(offset, offset + perPage)
    .map(([path, label]) => '<li>' + link(path, label) + '</li>').join('');
  const nav = [];
  if (first > 1) nav.push(link(base + (first - groupSize), 'Previous group'));
  for (let i = first; i <= last; i++) {
    nav.push(i === page ? '<strong aria-current="page">' + i + '</strong>' : link(base + i, 'Page ' + i));
  }
  if (hasMore && first + groupSize <= maxPage) nav.push(link(base + (first + groupSize), 'Next group'));
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + title + ' | Riftn</title><link rel="canonical" href="' + origin + url.pathname + '">' +
    '<style>body{font:1rem/1.6 system-ui;color:#172e32;background:#f4f8f6;max-width:68rem;margin:auto;padding:2rem}' +
    'a{color:#006458}ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:.75rem}' +
    'li a{display:block;padding:.85rem;background:white;border-radius:.75rem;overflow-wrap:anywhere}nav{line-height:2.5}</style>' +
    '</head><body><main>' + link('/explore', 'Explore Riftn') + '<h1>' + title + '</h1>' +
    (items ? '<ul>' + items + '</ul>' : '<p>No public entries in this group.</p>') +
    '<nav aria-label="Archive pages">' + nav.join(' · ') + '</nav></main></body></html>';
  return new Response(method === 'HEAD' ? null : html, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60, s-maxage=300',
    'X-Robots-Tag': 'noindex, follow',
  } });
}
