import { companyCover, findJob, isJobPicture } from '../src/lib/careers-links.ts';
import { renderJobCardSvg } from './job-share-card.js';
import { brandCard, bytesToUri, loadAssets, loadCdnImage, renderPng } from './post-share-image.js';
import { resvgReady } from './resvg.js';

const CDN = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com';

async function artworkUri(env, path) {
  const response = await env.ASSETS.fetch(new Request(`https://riftn.com${path}`));
  return response.ok && response.headers.get('Content-Type')?.startsWith('image/jpeg')
    ? bytesToUri(new Uint8Array(await response.arrayBuffer()), 'image/jpeg') : '';
}

/** /_og/job/v1/<company>~<job>.png: drawn from the live job, cached under a fingerprint of what it shows. */
export async function handleJobShareImage(request, env, ctx, slug, end, readCompany) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' };
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
  try {
    const company = await readCompany(slug);
    const job = company && findJob(company.jobs ?? [], end);
    if (!job) return await brandCard(request, env, headers, 'unavailable');
    const { title, location, workplace, employment, salary, imageUrl } = job;
    const shown = [1, company.name, company.slug, title, location, workplace, employment, salary, imageUrl];
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(shown)));
    const fingerprint = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    const key = new Request(`https://riftn.com/_og/job/v1/${job.id}.png?data=${fingerprint}`);
    const cache = typeof caches !== 'undefined' ? caches.default : undefined;
    const publicCache = 'public, max-age=60, s-maxage=300';
    const cached = await cache?.match(key);
    if (cached) {
      const hit = new Response(request.method === 'HEAD' ? null : cached.body, cached);
      hit.headers.set('Cache-Control', publicCache);
      return hit;
    }
    const [, [regular, logo, bold, mono], picture] = await Promise.all([
      resvgReady(),
      loadAssets(env),
      isJobPicture(imageUrl) ? loadCdnImage(`${CDN}/${imageUrl}`, {
        folder: '/job-pictures/', limit: 4_000_000, timeout: 5000,
        resize: { width: 1050, height: 945, fit: 'cover', format: 'jpeg', quality: 84 },
      }) : '',
    ]);
    const artwork = picture ? '' : await artworkUri(env, companyCover(company.slug).art);
    const svg = renderJobCardSvg(company, job, { logo: bytesToUri(logo, 'image/png'), picture, artwork });
    const response = new Response(renderPng(svg, [regular, bold, mono]), { headers: {
      ...headers, 'Content-Type': 'image/png', 'Cache-Control': publicCache, ETag: `"job-${fingerprint}"`, 'X-DeHub-Share-Card': 'job-v1',
    } });
    // A picture that did not load this time gets another try on the next read.
    if (cache && (picture || !imageUrl)) {
      const stored = new Response(response.clone().body, response);
      stored.headers.set('Cache-Control', 'public, max-age=604800, immutable');
      ctx.waitUntil(cache.put(key, stored).catch(() => {}));
    }
    return request.method === 'HEAD' ? new Response(null, response) : response;
  } catch (error) {
    console.error('[Job share image]', error);
    return brandCard(request, env, headers, 'failed');
  }
}
