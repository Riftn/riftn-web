/**
 * Job links and their pictures. No imports, because the page, the crawler HTML
 * and the shared card (server/job-share-card.js) all read this file.
 */
export interface LinkedJob {
  id: string;
  /** Missing until the API has job links; the id opens the job too. */
  slug?: string;
  oldSlugs?: string[];
}

/** Where one job lives: /careers/harbourcoffee/head-barista. */
export const jobPath = (company: string, job: LinkedJob): string => `/careers/${company}/${job.slug || job.id}`;

/** The picture a shared job link shows. */
export const jobCardUrl = (company: string, job: LinkedJob): string =>
  `https://riftn.com/_og/job/v1/${company}~${job.slug || job.id}.png`;

/** The job a link means. A current link wins over one another job used to have. */
export function findJob<T extends LinkedJob>(jobs: T[], end: string): T | undefined {
  const wanted = end.toLowerCase();
  return jobs.find((job) => job.slug === wanted) ?? jobs.find((job) => job.id === wanted || job.oldSlugs?.includes(wanted));
}

/** Only pictures uploaded for a job. */
export const isJobPicture = (key: unknown): key is string =>
  typeof key === 'string' && /^job-pictures\/0x[0-9a-f]{40}-[a-z0-9]+\.(webp|jpg)$/.test(key);

const PLAIN_LETTERS: Record<string, string> = { ı: 'i', ł: 'l', ø: 'o', đ: 'd', ð: 'd', þ: 'th', ß: 'ss', æ: 'ae', œ: 'oe' };

/** The link a new job will get, shown while it is typed. The API decides (careers.rules.ts there); keep in step. */
export function nextJobSlug(title: string, others: LinkedJob[]): string {
  const words = title
    .toLowerCase()
    .replace(/[ıłøđðþßæœ]/g, (letter) => PLAIN_LETTERS[letter])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cut = words.slice(0, 61);
  const base = words.length <= 60 ? words || 'job' : cut.includes('-') ? cut.slice(0, cut.lastIndexOf('-')) : words.slice(0, 60);
  const taken = new Set(others.flatMap((job) => [job.slug, ...(job.oldSlugs ?? [])]));
  let slug = base;
  for (let next = 2; taken.has(slug); next += 1) slug = `${base}-${next}`;
  return slug;
}

const COVER_ART = ['16', '14', '43', '11', '05', '21', '28'] as const;
const COVER_TINTS = ['#4a35c9', '#9a4a17', '#0e6b57', '#1f5fa8', '#8a2f5f', '#3d4a63', '#8f2230'] as const;

/** Artwork behind a company, always the same one for the same company. */
export function companyCover(slug: string): { art: string; tint: string } {
  const seed = [...slug].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
  const ours = slug === 'riftn';
  return {
    art: `/brand-kit/bg/bg-${ours ? '16' : COVER_ART[seed % COVER_ART.length]}.jpg`,
    tint: ours ? '#17171b' : COVER_TINTS[Math.floor(seed / COVER_ART.length) % COVER_TINTS.length],
  };
}
