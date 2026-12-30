/**
 * Puts Home's start (src/boot/home-start.ts) in the phone's memory for the next
 * visit. The worker takes it out when it uses it, and it is only put back here,
 * by a page that has started well: one that did not work is never used twice.
 */
import { HOME_START_CACHE, HOME_START_KEY, homeStart } from '@/boot/home-start';

/** What belongs to that one answer, not to the page. */
const OF_THE_ANSWER = /^(?:content-(?:length|encoding)|transfer-encoding|etag|last-modified|date|age|expires|vary|link|server(?:-timing)?|cf-.*|nel|report-to|alt-svc)$/i;

export async function keepHomeStart(): Promise<void> {
  // Only where it was tried: phones with Chrome's engine.
  if (!('userAgentData' in navigator) || !matchMedia('(max-width: 639px)').matches || document.querySelector('#root > .bskel')) return;
  // The last page the worker brought in (public/sw.js). Other addresses come with other words in them.
  const page = await caches.match('/', { ignoreVary: true });
  if (!page || !/^\/(?:app\/?)?$/.test(page.url.replace(location.origin, ''))) return;
  const start = homeStart(await page.text());
  if (!start) return void await caches.delete(HOME_START_CACHE);
  const headers = [...page.headers].filter(([name]) => !OF_THE_ANSWER.test(name));
  await (await caches.open(HOME_START_CACHE)).put(HOME_START_KEY, new Response(start, { headers }));
}
