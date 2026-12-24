// Reads the live error log for the assistant's explain_error lookup.
//
// The table is readable by the service role only. The one caller is Riftn's own
// API, proved by the shared secret, and that API decides what may be said about
// whom. What leaves here is already cut down: see rows.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { literal, shapeRow, spreadOf } from "./rows.ts";

const ROWS_MAX = 60;
const SPREAD_MAX = 500;
const NOT_FAILURES = "(AuthTrace,LaunchTiming,NavigationTiming,JsStall,MemoryWarning)";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const secret = Deno.env.get("ASSISTANT_SERVICE_SECRET");
  if (!secret || req.headers.get("x-assistant-secret") !== secret) return json({ error: "Unauthorized" }, 401);

  try {
    const body = await req.json();
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const since = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

    if (typeof body.spreadOf === "string" && body.spreadOf.length >= 6) {
      const { data, error } = await db.from("client_error_logs")
        .select("created_at,user_address")
        .gte("created_at", since(168))
        .ilike("message", `%${literal(body.spreadOf.slice(0, 120))}%`)
        .order("created_at", { ascending: false })
        .limit(SPREAD_MAX);
      if (error) throw error;
      return json({ spread: spreadOf(data ?? [], SPREAD_MAX) });
    }

    const hours = Math.min(Math.max(Number(body.hours) || 72, 1), 720);
    const address = typeof body.address === "string" && /^0x[a-f0-9]{40}$/i.test(body.address) ? body.address.toLowerCase() : null;
    // Letters and digits only, so a typed word can never change the filter.
    const words = (Array.isArray(body.words) ? body.words : [])
      .filter((w: unknown): w is string => typeof w === "string" && /^[\p{L}\p{N}]{3,40}$/u.test(w)).slice(0, 8);
    if (!address && !words.length) return json({ error: "Say whose error or which words" }, 400);

    let query = db.from("client_error_logs")
      .select("created_at,level,component,message,stack_trace,metadata")
      .gte("created_at", since(hours))
      .neq("level", "info")
      .or(`component.is.null,component.not.in.${NOT_FAILURES}`)
      .order("created_at", { ascending: false })
      .limit(ROWS_MAX);
    query = address
      ? query.eq("user_address", address)
      : query.or(words.flatMap((w: string) => [`message.ilike.*${w}*`, `component.ilike.*${w}*`]).join(","));
    const { data, error } = await query;
    if (error) throw error;
    return json({ rows: (data ?? []).map(shapeRow) });
  } catch (err) {
    console.error("[assistant-error-logs]", (err as Error).message);
    return json({ error: "The error log could not be read" }, 500);
  }
});
