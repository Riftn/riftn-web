/**
 * ads-admin
 * =========
 * Review queue backend for the /admin/ads page. Auth = Riftn ADMIN bearer
 * token (the same email/password admin system as /admin/users), validated
 * against the Riftn API before any service-role write. Wallet-header RLS
 * can't express "is admin" (headers are client-controlled), so moderation
 * lives here behind real admin auth.
 *
 * GET  ?action=queue → ads sent in for review, each with its pictures, who sent
 *      it and what they have paid in; plus pictures changed on a running ad
 * POST {type:'campaign'|'creative', id, action:'approve'|'reject', note?, seen?}
 *      → a campaign's waiting pictures go with it. `seen` is the mark the queue
 *        gave for the version on screen: an ad changed since then is not approved
 * POST {action:'refresh_audience', campaignId}
 *      → (re)materialize followers-of-creator audiences from the Riftn API
 *
 * Approving a campaign whose targeting includes followedCreators triggers
 * audience materialization automatically.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adsCorsHeaders, jsonResponse } from '../_shared/povr.ts';

const DEHUB_API_BASE = 'https://api.dehub.io';
const MAX_FOLLOWER_PAGES = 50; // 50 x 100 = 5k followers per creator cap
const FOLLOWER_PAGE_SIZE = 100;

/**
 * Approving an ad spends someone's budget and puts a stranger's creative in the
 * feed, so this asks for admin, not merely "some admin role".
 *
 * The probe is `GET /api/admin` — the admin roster — which the Riftn API
 * restricts to SUPER_ADMIN and ADMIN. It used to probe `/api/admin/users`,
 * which moderators and (at the time) viewers could also reach, so anyone with a
 * moderation login could approve campaigns.
 */
async function isAdmin(authHeader: string | null): Promise<boolean> {
  if (!authHeader?.startsWith('Bearer ')) return false;
  try {
    const res = await fetch(`${DEHUB_API_BASE}/api/admin?page=1&limit=1`, {
      headers: { Authorization: authHeader },
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchFollowers(creator: string): Promise<string[]> {
  const wallets: string[] = [];
  for (let page = 1; page <= MAX_FOLLOWER_PAGES; page++) {
    try {
      const res = await fetch(
        `${DEHUB_API_BASE}/api/follow_list/${creator}?type=followers&page=${page}&limit=${FOLLOWER_PAGE_SIZE}`,
        { headers: { Accept: 'application/json' } },
      );
      if (!res.ok) break;
      const json = await res.json();
      const items: Array<{ address?: string }> = Array.isArray(json) ? json : (json?.data ?? json?.result ?? json?.list ?? []);
      if (!Array.isArray(items) || items.length === 0) break;
      for (const item of items) {
        if (item?.address && /^0x[a-fA-F0-9]{40}$/.test(item.address)) {
          wallets.push(item.address.toLowerCase());
        }
      }
      if (items.length < FOLLOWER_PAGE_SIZE) break;
    } catch (err) {
      console.error(`[ads-admin] follow_list page ${page} failed for ${creator}:`, err);
      break;
    }
  }
  return wallets;
}

const CREATIVE_FIELDS =
  'id, campaign_id, wallet_address, kind, media_url, thumbnail_url, headline, body, cta_label, cta_url, width, height, status, created_at, updated_at';

/** Everything of an ad that a reader ends up seeing or opening. */
const SHOWN = ['id', 'name', 'kind', 'media_url', 'thumbnail_url', 'headline', 'body', 'cta_label', 'cta_url'];
const CHANGED = 'This ad was changed after you opened it. Look at the new version first.';

/** A mark of one exact version. An ad can still be changed while it waits, so a yes has to name what it was for. */
async function markOf(rows: Array<Record<string, unknown>>): Promise<string> {
  const shown = rows.map((row) => JSON.stringify(SHOWN.map((key) => row[key] ?? null))).sort();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(shown)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

interface Advertiser { name: string; username: string | null; avatar: string | null }

/** Who sent each ad in, by wallet. One that can't be looked up is left out. */
async function advertisers(wallets: string[]): Promise<Map<string, Advertiser>> {
  const found = await Promise.all(wallets.map(async (wallet): Promise<[string, Advertiser] | null> => {
    try {
      const res = await fetch(`${DEHUB_API_BASE}/api/account_info/${wallet}`, { signal: AbortSignal.timeout(5_000) });
      const body = await res.json();
      const person = body?.result ?? body;
      const name = person?.displayName || person?.username;
      if (!res.ok || !name) return null;
      return [wallet, { name, username: person.username ?? null, avatar: person.avatarImageUrl ?? null }];
    } catch {
      return null;
    }
  }));
  return new Map(found.filter((row): row is [string, Advertiser] => !!row));
}

/**
 * The days paid for start when the ad does. Waiting for review, or lying about
 * as a draft, must not eat them.
 */
export function runFrom(now: number, startAt: string, endAt: string | null): { start_at?: string; end_at?: string } {
  const start = Date.parse(startAt);
  if (start > now) return {};
  return {
    start_at: new Date(now).toISOString(),
    ...(endAt ? { end_at: new Date(now + Math.max(0, Date.parse(endAt) - start)).toISOString() } : {}),
  };
}

// deno-lint-ignore no-explicit-any
async function refreshAudience(supabase: any, campaignId: string): Promise<{ members: number; creators: number }> {
  const { data: campaign, error } = await supabase
    .from('ad_campaigns')
    .select('id, targeting')
    .eq('id', campaignId)
    .maybeSingle();
  if (error || !campaign) throw new Error('campaign not found');

  const creators: string[] = ((campaign.targeting?.followedCreators as string[]) || [])
    .filter((w) => /^0x[a-fA-F0-9]{40}$/.test(w))
    .map((w) => w.toLowerCase());
  if (creators.length === 0) return { members: 0, creators: 0 };

  const members = new Map<string, string>(); // wallet -> source creator
  for (const creator of creators) {
    const followers = await fetchFollowers(creator);
    for (const f of followers) {
      if (!members.has(f)) members.set(f, `follower_of:${creator}`);
    }
  }

  // Replace the audience wholesale (idempotent refresh).
  await supabase.from('ad_audience_members').delete().eq('campaign_id', campaignId);
  const rows = [...members.entries()].map(([wallet_address, source]) => ({
    campaign_id: campaignId,
    wallet_address,
    source,
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error: insErr } = await supabase.from('ad_audience_members').insert(rows.slice(i, i + 500));
    if (insErr) throw insErr;
  }
  console.log(`[ads-admin] audience refresh ${campaignId}: ${rows.length} members from ${creators.length} creators`);
  return { members: rows.length, creators: creators.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: adsCorsHeaders });

  try {
    if (!(await isAdmin(req.headers.get('Authorization')))) {
      return jsonResponse({ error: 'admin authorization required' }, 401);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const action = url.searchParams.get('action') || 'queue';
      if (action !== 'queue') return jsonResponse({ error: 'unknown action' }, 400);

      const [{ data: campaigns, error: campaignsError }, { data: pending, error: pendingError }] = await Promise.all([
        supabase
          .from('ad_campaigns')
          .select('id, wallet_address, name, objective, status, daily_budget_usd, total_budget_usd, start_at, end_at, targeting, frequency_cap, cta_url, created_at, updated_at')
          .eq('status', 'pending_review')
          .order('created_at', { ascending: true }),
        supabase
          .from('ad_creatives')
          .select(`${CREATIVE_FIELDS}, campaign:ad_campaigns!inner(id, name, status)`)
          .eq('status', 'pending')
          .in('campaign.status', ['active', 'paused'])
          .order('created_at', { ascending: true }),
      ]);
      if (campaignsError || pendingError) throw campaignsError || pendingError;

      const ids = (campaigns || []).map((c) => c.id);
      const wallets = [...new Set([...(campaigns || []), ...(pending || [])].map((row) => row.wallet_address))];
      const [{ data: creatives }, { data: accounts }, people] = await Promise.all([
        supabase.from('ad_creatives').select(CREATIVE_FIELDS).in('campaign_id', ids).order('created_at', { ascending: true }),
        supabase.from('ad_accounts').select('wallet_address, balance_usd').in('wallet_address', wallets),
        advertisers(wallets),
      ]);
      const balances = new Map((accounts || []).map((a) => [a.wallet_address, Number(a.balance_usd)]));

      return jsonResponse({
        campaigns: await Promise.all((campaigns || []).map(async (c) => {
          const own = (creatives || []).filter((creative) => creative.campaign_id === c.id);
          return {
            ...c,
            advertiser: people.get(c.wallet_address) ?? null,
            balance_usd: balances.get(c.wallet_address) ?? 0,
            creatives: own,
            seen: await markOf([c, ...own]),
          };
        })),
        creatives: await Promise.all((pending || []).map(async (c) => (
          { ...c, advertiser: people.get(c.wallet_address) ?? null, seen: await markOf([c]) }
        ))),
      });
    }

    if (req.method === 'POST') {
      const body = await req.json();

      if (body.action === 'refresh_audience') {
        if (!body.campaignId) return jsonResponse({ error: 'campaignId required' }, 400);
        const result = await refreshAudience(supabase, body.campaignId);
        return jsonResponse({ ok: true, ...result });
      }

      const { type, id, action, note, seen } = body as {
        type: 'campaign' | 'creative';
        id: string;
        action: 'approve' | 'reject';
        note?: string;
        seen?: string;
      };
      if (!id || !['campaign', 'creative'].includes(type) || !['approve', 'reject'].includes(action)) {
        return jsonResponse({ error: 'type, id and action required' }, 400);
      }

      if (type === 'campaign') {
        const [{ data: sent, error: sentError }, { data: own, error: ownError }] = await Promise.all([
          supabase.from('ad_campaigns').select('id, name, cta_url, start_at, end_at, updated_at')
            .eq('id', id).eq('status', 'pending_review').maybeSingle(),
          supabase.from('ad_creatives').select(CREATIVE_FIELDS).eq('campaign_id', id),
        ]);
        if (sentError || ownError) throw sentError || ownError;
        if (!sent) return jsonResponse({ error: 'campaign not in review queue' }, 404);
        const pictures = own || [];

        if (action === 'approve') {
          if (seen && seen !== await markOf([sent, ...pictures])) return jsonResponse({ error: CHANGED }, 409);
          if (!pictures.length) return jsonResponse({ error: 'This ad has no picture or words to show yet.' }, 409);
          // Pictures go first: a live campaign with none approved shows nothing. A
          // resubmitted ad still has the ones turned down last time, so take those too.
          const said = await Promise.all(pictures.filter((picture) => picture.status !== 'approved').map((picture) => supabase
            .from('ad_creatives')
            .update({ status: 'approved', review_note: null })
            .eq('id', picture.id)
            .eq('updated_at', picture.updated_at)
            .select('id')));
          const failed = said.find((result) => result.error);
          if (failed) throw failed.error;
          if (said.some((result) => !result.data?.length)) return jsonResponse({ error: CHANGED }, 409);
        } else {
          const { error: picturesError } = await supabase
            .from('ad_creatives')
            .update({ status: 'rejected', review_note: note || 'Rejected by moderation' })
            .eq('campaign_id', id)
            .eq('status', 'pending');
          if (picturesError) throw picturesError;
        }

        const update = action === 'approve'
          ? { status: 'active', approved_at: new Date().toISOString(), review_note: note || null, ...runFrom(Date.now(), sent.start_at, sent.end_at) }
          : { status: 'rejected', review_note: note || 'Rejected by moderation' };
        const { data, error } = await supabase
          .from('ad_campaigns')
          .update(update)
          .eq('id', id)
          .eq('status', 'pending_review')
          .eq('updated_at', sent.updated_at)
          .select('id, targeting')
          .maybeSingle();
        if (error) throw error;
        if (!data) return jsonResponse({ error: CHANGED }, 409);

        let audience: { members: number; creators: number } | undefined;
        if (action === 'approve' && (data.targeting?.followedCreators as string[] | undefined)?.length) {
          try {
            audience = await refreshAudience(supabase, id);
          } catch (err) {
            console.error('[ads-admin] audience refresh after approve failed:', err);
          }
        }
        return jsonResponse({ ok: true, audience });
      }

      const { data: picture, error: pictureError } = await supabase
        .from('ad_creatives').select(CREATIVE_FIELDS).eq('id', id).eq('status', 'pending').maybeSingle();
      if (pictureError) throw pictureError;
      if (!picture) return jsonResponse({ error: 'creative not in review queue' }, 404);
      if (action === 'approve' && seen && seen !== await markOf([picture])) return jsonResponse({ error: CHANGED }, 409);

      const update = action === 'approve'
        ? { status: 'approved', review_note: note || null }
        : { status: 'rejected', review_note: note || 'Rejected by moderation' };
      const { data, error } = await supabase
        .from('ad_creatives')
        .update(update)
        .eq('id', id)
        .eq('status', 'pending')
        .eq('updated_at', picture.updated_at)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) return jsonResponse({ error: CHANGED }, 409);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'method not allowed' }, 405);
  } catch (err) {
    console.error('[ads-admin] error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'admin action failed' }, 500);
  }
});
