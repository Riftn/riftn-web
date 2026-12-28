// Live TV channel checker.
//
// Runs on a schedule. Each run:
//   1. Once a day, reads the Free-TV playlist and adds channels we do not have
//      yet as hidden candidates.
//   2. Loads the playlists of the channels checked longest ago, from here on
//      the server, and records what came back.
//
// A candidate goes live the first time its stream loads and desktop browsers
// may read it. A live channel is switched off after three checks in a row
// find the stream gone or unreachable, and comes back by itself when it loads
// again. Country blocks, time-outs and server errors never switch a channel
// off: from one data centre they say little about what a viewer sees.
// Channels switched off by hand or by viewer reports are left alone.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import {
  allowsWeb,
  firstVariant,
  judge,
  parsePlaylist,
  statusFromHttp,
  type Probe,
} from "./playlist.ts";

const SOURCE_URL = "https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8";
const BATCH = 100;
const WORKERS = 20;
const TIMEOUT_MS = 8000;
const SYNC_EVERY_MS = 20 * 60 * 60 * 1000;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// deno-lint-ignore no-explicit-any
type Db = any;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function load(url: string): Promise<{ code: number; body: string; allowOrigin: string | null } | "timeout" | "unreachable"> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctl.signal,
      redirect: "follow",
      headers: { "User-Agent": UA, Origin: "https://riftn.com", Referer: "https://riftn.com/" },
    });
    // A playlist is small. Anything large is not one, so stop reading early.
    const reader = res.body?.getReader();
    let body = "";
    if (reader) {
      const decoder = new TextDecoder();
      while (body.length < 65536) {
        const { done, value } = await reader.read();
        if (done) break;
        body += decoder.decode(value, { stream: true });
      }
      reader.cancel().catch(() => {});
    }
    return { code: res.status, body, allowOrigin: res.headers.get("access-control-allow-origin") };
  } catch (_e) {
    return ctl.signal.aborted ? "timeout" : "unreachable";
  } finally {
    clearTimeout(timer);
  }
}

async function probe(url: string): Promise<Probe> {
  const first = await load(url);
  if (first === "timeout" || first === "unreachable") return { status: first, web: false };
  const status = statusFromHttp(first.code);
  if (status !== "ok") return { status, web: false };
  if (!first.body.includes("#EXTM3U")) return { status: "gone", web: false };
  const web = allowsWeb(first.allowOrigin, url);
  const variant = firstVariant(first.body, url);
  if (!variant) return { status: "ok", web };
  const second = await load(variant);
  if (second === "timeout") return { status: "timeout", web };
  if (second === "unreachable") return { status: "unreachable", web: false };
  const inner = statusFromHttp(second.code);
  if (inner !== "ok") return { status: inner, web: false };
  if (!second.body.includes("#EXTM3U")) return { status: "gone", web: false };
  return { status: "ok", web: web && allowsWeb(second.allowOrigin, variant) };
}

async function syncSource(db: Db): Promise<number> {
  const { data: state } = await db.from("tv_channel_check_state").select("last_sync_at").eq("id", true).maybeSingle();
  const last = state?.last_sync_at ? Date.parse(state.last_sync_at) : 0;
  if (Date.now() - last < SYNC_EVERY_MS) return 0;

  const res = await fetch(SOURCE_URL, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`source ${res.status}`);
  const source = parsePlaylist(await res.text());

  const { data: known, error } = await db.from("tv_channels_verified").select("id,stream_url").limit(10000);
  if (error) throw error;
  const ids = new Set((known ?? []).map((r: { id: string }) => r.id));
  const urls = new Set((known ?? []).map((r: { stream_url: string }) => r.stream_url));
  const fresh = source.filter((c) => !ids.has(c.id) && !urls.has(c.stream_url));

  for (let i = 0; i < fresh.length; i += 200) {
    const rows = fresh.slice(i, i + 200).map((c) => ({
      id: c.id,
      name: c.name,
      logo: c.logo,
      country: c.country,
      category: "other",
      stream_url: c.stream_url,
      is_active: false,
      auto_state: "candidate",
    }));
    const { error: insertError } = await db.from("tv_channels_verified").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
    if (insertError) throw insertError;
  }
  await db.from("tv_channel_check_state").upsert({ id: true, last_sync_at: new Date().toISOString() });
  return fresh.length;
}

async function checkBatch(db: Db) {
  // Everything live, plus what the checker itself is holding back. Channels
  // switched off by hand or by viewer reports (no auto_state) stay untouched.
  const { data: rows, error } = await db
    .from("tv_channels_verified")
    .select("id,stream_url,is_active,auto_state,check_failures")
    .or("is_active.eq.true,auto_state.in.(candidate,off)")
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (error) throw error;

  const tally: Record<string, number> = {};
  let switchedOn = 0;
  let switchedOff = 0;
  const queue = [...(rows ?? [])];
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      const result = await probe(row.stream_url);
      const verdict = judge(row, result);
      tally[result.status] = (tally[result.status] || 0) + 1;
      if (verdict.is_active && !row.is_active) switchedOn++;
      if (!verdict.is_active && row.is_active) switchedOff++;
      const now = new Date().toISOString();
      const patch: Record<string, unknown> = {
        ...verdict,
        last_checked_at: now,
        check_status: result.status,
      };
      if (result.status === "ok") {
        patch.web_playable = result.web;
        patch.last_verified_at = now;
        // Old reports must not add up to a switch-off while the stream works.
        patch.broken_reports = 0;
      }
      const { error: updateError } = await db.from("tv_channels_verified").update(patch).eq("id", row.id);
      if (updateError) console.error("[tv-channel-health] update failed", row.id, updateError.message);
    }
  }));
  return { checked: rows?.length ?? 0, switchedOn, switchedOff, tally };
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Only the scheduler may start a run: it makes a hundred outside requests.
  const token = (req.headers.get("authorization") || "").replace(/^bearer\s+/i, "");
  const { data: allowed, error: authError } = token
    ? await db.rpc("tv_channel_check_authorized", { p_token: token })
    : { data: false, error: null };
  if (authError || allowed !== true) return json({ error: "Not allowed" }, 401);

  try {
    let added = 0;
    try {
      added = await syncSource(db);
    } catch (e) {
      // The source being down must not stop the checks.
      console.error("[tv-channel-health] sync failed", (e as Error).message);
    }
    const result = await checkBatch(db);
    console.log("[tv-channel-health]", JSON.stringify({ added, ...result }));
    return json({ added, ...result });
  } catch (e) {
    console.error("[tv-channel-health] failed", (e as Error).message);
    return json({ error: "Check failed" }, 500);
  }
});
