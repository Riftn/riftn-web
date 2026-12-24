/**
 * The picture a shared job link shows: the job's own picture on the right, the
 * company, title, facts and pay on the left. With no picture, the company's
 * artwork fills the card. Drawn only from the live job, never from the URL.
 */
import { companyCover } from '../src/lib/careers-links.ts';
import { M, ctaPill, monolithFrame, textLines, wrapBold, wrapPostText } from './post-share-card.js';

const WORKPLACES = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On site' };
const EMPLOYMENTS = { full_time: 'Full time', part_time: 'Part time', contract: 'Contract', internship: 'Internship' };
const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

/** Place and hours, in the words the page uses: "Lisbon · On site · Full time". */
export function jobCardFacts(job) {
  const parts = [clean(job.location), WORKPLACES[job.workplace], EMPLOYMENTS[job.employment]].filter(Boolean);
  return parts.filter((part, i) => parts.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === i).join(' · ');
}

/** `images` holds data URIs: logo, picture and artwork (any may be missing). */
export function renderJobCardSvg(company, job, images = {}) {
  const width = images.picture ? 600 : 900;
  const title = clean(job.title);
  const size = title.length > 40 ? 52 : title.length > 20 ? 64 : 84;
  const lines = wrapBold(title, size, width, 3);
  const step = Math.ceil(size * 1.05);
  const facts = wrapPostText(jobCardFacts(job), 28, width, 1);
  const pay = wrapBold(clean(job.salary), 28, width, 1);
  const factsY = pay.length ? M.bottom - 40 : M.bottom;
  const titleY = factsY - 54 - (lines.length - 1) * step;
  const path = wrapPostText(`riftn.com/careers/${company.slug}`, 18, 560, 1)[0] || '';
  const { tint } = companyCover(company.slug);
  const backdrop = images.picture
    ? `<defs><linearGradient id="fade" x2="1"><stop stop-color="#050506"/><stop offset=".5" stop-color="#050506" stop-opacity="0"/></linearGradient></defs>
  <image data-picture="" xlink:href="${images.picture}" x="500" width="700" height="630" preserveAspectRatio="xMidYMid slice"/>
  <rect x="499" width="702" height="630" fill="url(#fade)"/>
  <rect y="430" width="1200" height="200" fill="url(#foot)"/>`
    : `<rect width="1200" height="630" fill="${tint}"/>${images.artwork ? `<image xlink:href="${images.artwork}" width="1200" height="630" preserveAspectRatio="xMidYMid slice" style="mix-blend-mode:screen"/>` : ''}`;
  return `${monolithFrame({ backdrop, scrim: !images.picture, logo: images.logo, tag: 'JOB' })}
  <g font-family="Manrope" font-weight="500">
    ${textLines(wrapBold(clean(company.name), 28, width, 1), M.x, 140, 28, 34, '#e2e3e8', 700)}
    ${textLines(lines, M.x, titleY, size, step, '#f6f6f8', 700, ' letter-spacing="-2"')}
    ${textLines(facts, M.x, factsY, 28, 34, '#d5d6dc')}
    ${pay.length ? textLines(pay, M.x, M.bottom, 28, 34, '#ffffff', 700) : ''}
    <text x="${M.x}" y="${M.footY + 7}" font-family="Consolas" font-size="18" fill="#c9cad1">${escape(path)}</text>
    ${ctaPill('Apply', M.footY)}
  </g>
</svg>`;
}
