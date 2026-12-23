import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { buildCompanyCareersHtml, buildJobHtml, careersListHtml } from '../../CLOUDFLARE_WORKER_SEO.js';

const company = {
  name: 'Nova <b>Studio</b>', slug: 'novastudio', domain: 'novastudio.com',
  jobs: [{ title: 'Video editor', location: 'London', workplace: 'hybrid', employment: 'part_time', salary: '', description: 'Cut <script>alert(1)</script> videos.' }],
};

describe('careers for crawlers', () => {
  it('gives a company page its own title, link and share card, with nothing it wrote left as markup', () => {
    const html = buildCompanyCareersHtml(company);
    expect(html).toContain('<link rel="canonical" href="https://riftn.com/careers/novastudio">');
    expect(html).toContain('Video editor');
    expect(html).toContain('/og/jobs.jpg');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<b>Studio');
    expect(html).not.toContain('content="noindex');
  });

  it('keeps a company with no jobs out of search', () => {
    expect(buildCompanyCareersHtml({ ...company, jobs: [] })).toContain('content="noindex, follow"');
  });

  it('links every company from the jobs page, and still reads well when the list cannot load', () => {
    expect(careersListHtml([{ ...company, openRoles: 2 }])).toContain('href="https://riftn.com/careers/novastudio"');
    expect(careersListHtml(undefined)).toContain('href="https://riftn.com/careers/riftn"');
  });
});

describe('a job for crawlers', () => {
  const job = { id: 'a1b2c3', slug: 'video-editor', title: 'Video </script>editor', location: 'London', workplace: 'hybrid', employment: 'part_time', salary: '£30 an hour', description: 'Cut <script>alert(1)</script> videos.\nWork with sound.', createdAt: '2026-12-20T00:00:00.000Z', expiresAt: '2027-01-19T00:00:00.000Z' };

  it('has a readable link, its own picture and the details job search needs', () => {
    const html = buildJobHtml(company, job);
    expect(html).toContain('<link rel="canonical" href="https://riftn.com/careers/novastudio/video-editor">');
    expect(html).toContain('<meta property="og:image" content="https://riftn.com/_og/job/v1/novastudio~video-editor.png">');
    expect(html).toContain('"@type":"JobPosting"');
    expect(html).toContain('"employmentType":"PART_TIME"');
    expect(html).toContain('"addressLocality":"London"');
    expect(html).toContain('London · Hybrid · Part time · £30 an hour');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('Video </script>');
  });

  it('is linked from its company page', () => {
    expect(buildCompanyCareersHtml({ ...company, jobs: [job] })).toContain('href="https://riftn.com/careers/novastudio/video-editor"');
  });
});

describe('job addresses', () => {
  const job = { id: 'a1b2c3', slug: 'video-editor', oldSlugs: ['editor'], title: 'Video editor', location: '', workplace: 'remote', employment: 'contract', salary: '', description: 'Cut videos.', createdAt: '2026-12-20T00:00:00.000Z' };
  const visit = (path: string) => worker.fetch(
    new Request(`https://riftn.com${path}`, { headers: { 'User-Agent': 'Twitterbot/1.0' } }),
    { ASSETS: { fetch: async () => new Response('', { status: 404 }) } },
  );
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (String(input).endsWith('/careers/companies/novastudio')
      ? Response.json({ status: true, result: { ...company, jobs: [job] } })
      : Response.json({ code: 'NOT_FOUND' }, { status: 404 }))));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens a job, and moves a link it used to have to the current one', async () => {
    const open = await visit('/careers/novastudio/video-editor');
    expect(open.status).toBe(200);
    expect(await open.text()).toContain('"jobLocationType":"TELECOMMUTE"');
    const old = await visit('/careers/novastudio/editor');
    expect(old.status).toBe(301);
    expect(old.headers.get('Location')).toBe('https://riftn.com/careers/novastudio/video-editor');
  });

  it('says a job that is gone is not found', async () => {
    expect((await visit('/careers/novastudio/cook')).status).toBe(404);
  });
});
