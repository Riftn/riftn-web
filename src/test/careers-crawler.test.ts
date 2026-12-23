import { describe, expect, it } from 'vitest';
import { buildCompanyCareersHtml, careersListHtml } from '../../CLOUDFLARE_WORKER_SEO.js';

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
