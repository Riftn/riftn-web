// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
/** Runs once, right before the next change is saved: what the advertiser does at that moment. */
let meanwhile: (() => void) | null = null;

/** As much of the database client as the review queue uses. */
function table(name: string) {
  let change: Row | null = null;
  const keep: Array<(row: Row) => boolean> = [];
  const run = () => {
    if (change) { const act = meanwhile; meanwhile = null; act?.(); }
    const rows = tables[name].filter((row) => keep.every((test) => test(row)));
    if (change) rows.forEach((row) => Object.assign(row, change, { updated_at: `${row.updated_at}+` }));
    return rows.map((row) => ({ ...row }));
  };
  const query = {
    select: () => query,
    order: () => query,
    update: (next: Row) => { change = next; return query; },
    eq: (key: string, value: unknown) => { keep.push((row) => row[key] === value); return query; },
    in: (key: string, values: unknown[]) => {
      keep.push((row) => values.includes(key === 'campaign.status' ? (row.campaign as Row)?.status : row[key]));
      return query;
    },
    maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
    then: (done: (value: unknown) => unknown) => Promise.resolve({ data: run(), error: null }).then(done),
  };
  return query;
}
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: () => ({ from: table }) }));

// A variable path keeps the server file, which needs Deno's own types, out of the app type check.
const entry = '../../supabase/functions/ads-admin/index';
let handler: (req: Request) => Promise<Response>;
const signedIn = { Authorization: 'Bearer reviewer' };
const queue = async () => (await handler(new Request('https://ads.invalid?action=queue', { headers: signedIn }))).json();
const decide = (body: Row) => handler(new Request('https://ads.invalid', { method: 'POST', headers: signedIn, body: JSON.stringify(body) }));

const picture = (id: string, more: Row = {}): Row => ({
  id, campaign_id: 'ad1', wallet_address: '0xabc', kind: 'image', media_url: `https://cdn.invalid/${id}.webp`, thumbnail_url: null,
  headline: 'Fresh coffee', body: null, cta_label: 'Open', cta_url: 'https://coffee.invalid', status: 'pending', updated_at: 'v1', ...more,
});

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('Deno', { env: { get: () => 'fixture' }, serve: (fn: typeof handler) => { handler = fn; } });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
  meanwhile = null;
  tables.ad_accounts = [];
  tables.ad_campaigns = [{
    id: 'ad1', name: 'Coffee', cta_url: 'https://coffee.invalid', status: 'pending_review', targeting: {}, wallet_address: '0xabc',
    start_at: '2026-01-01T00:00:00Z', end_at: null, updated_at: 'v1',
  }];
  tables.ad_creatives = [picture('p1'), picture('p2', { status: 'rejected' })];
  await import(/* @vite-ignore */ entry);
});
afterEach(() => { vi.unstubAllGlobals(); });

it('puts the ad live as it was on screen, with the pictures turned down last time', async () => {
  const [ad] = (await queue()).campaigns;
  expect((await decide({ type: 'campaign', id: 'ad1', action: 'approve', seen: ad.seen })).status).toBe(200);
  expect(tables.ad_campaigns[0].status).toBe('active');
  expect(tables.ad_creatives.map((row) => row.status)).toEqual(['approved', 'approved']);
});

it.each([
  ['a picture is added', () => tables.ad_creatives.push(picture('p3'))],
  ['a picture is swapped', () => { tables.ad_creatives[0].media_url = 'https://cdn.invalid/other.webp'; }],
  ['the link is changed', () => { tables.ad_campaigns[0].cta_url = 'https://other.invalid'; }],
])('asks for another look when %s after the page was opened', async (_what, change) => {
  const [ad] = (await queue()).campaigns;
  change();
  const answer = await decide({ type: 'campaign', id: 'ad1', action: 'approve', seen: ad.seen });
  expect(answer.status).toBe(409);
  expect((await answer.json()).error).toContain('changed');
  expect(tables.ad_campaigns[0].status).toBe('pending_review');
  expect(tables.ad_creatives.some((row) => row.status === 'approved')).toBe(false);
});

it('never approves a picture swapped in the same moment', async () => {
  const [ad] = (await queue()).campaigns;
  meanwhile = () => Object.assign(tables.ad_creatives[0], { media_url: 'https://cdn.invalid/other.webp', updated_at: 'v2' });
  expect((await decide({ type: 'campaign', id: 'ad1', action: 'approve', seen: ad.seen })).status).toBe(409);
  expect(tables.ad_creatives[0].status).toBe('pending');
  expect(tables.ad_campaigns[0].status).toBe('pending_review');
});

it('holds a new picture on a running ad to the version on screen', async () => {
  tables.ad_campaigns[0].status = 'active';
  tables.ad_creatives = [picture('p1', { campaign: { id: 'ad1', name: 'Coffee', status: 'active' } })];
  const [shown] = (await queue()).creatives;
  tables.ad_creatives[0].cta_url = 'https://other.invalid';
  expect((await decide({ type: 'creative', id: 'p1', action: 'approve', seen: shown.seen })).status).toBe(409);
  const [again] = (await queue()).creatives;
  expect((await decide({ type: 'creative', id: 'p1', action: 'approve', seen: again.seen })).status).toBe(200);
  expect(tables.ad_creatives[0].status).toBe('approved');
});

it('still turns an ad down whatever changed', async () => {
  tables.ad_creatives.push(picture('p3'));
  expect((await decide({ type: 'campaign', id: 'ad1', action: 'reject', note: 'No link', seen: 'old' })).status).toBe(200);
  expect(tables.ad_campaigns[0]).toMatchObject({ status: 'rejected', review_note: 'No link' });
});
