/**
 * ad-settlement
 * =============
 * Lets the Riftn API pay ad earnings out in app tokens.
 *
 * GET  → { rows: [{ wallet, earned, paid, support: [{ id, postId, share }] }] }
 *        wallets whose ad earnings are not all paid yet, with their credited
 *        creator-support ads not yet settled. Dollars as decimal strings.
 * POST { wallet, paidUsd, sessionIds } → records what the API has paid that
 *        wallet in total (only ever goes up, never past what was earned) and
 *        marks those creator-support ads settled.
 *
 * Called by the Riftn API only: x-internal-secret = INTERNAL_SERVICE_SECRET.
 */
import { jsonResponse, serviceClient } from "../_shared/auth.ts";

function allowed(req: Request): boolean {
  const secret = Deno.env.get("INTERNAL_SERVICE_SECRET");
  const got = req.headers.get("x-internal-secret") ?? "";
  if (!secret || got.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= secret.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

const WALLET = /^0x[0-9a-f]{40}$/;
const USD = /^\d{1,9}(\.\d{1,6})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (!allowed(req)) return jsonResponse({ error: "unauthorized" }, 401);
  const db = serviceClient();
  try {
    if (req.method === "GET") {
      const { data, error } = await db.rpc("ads_settlement_owed", { p_limit: 200 });
      if (error) throw error;
      return jsonResponse({ rows: Array.isArray(data) ? data : [] });
    }
    if (req.method !== "POST") return jsonResponse({ error: "GET or POST only" }, 405);
    const body = await req.json().catch(() => null);
    const wallet = String(body?.wallet ?? "").toLowerCase();
    const paidUsd = String(body?.paidUsd ?? "");
    const sessionIds = Array.isArray(body?.sessionIds) ? body.sessionIds.map(String) : [];
    if (!WALLET.test(wallet) || !USD.test(paidUsd) || sessionIds.length > 500 || !sessionIds.every((id: string) => UUID.test(id))) {
      return jsonResponse({ error: "bad request" }, 400);
    }
    const { data, error } = await db.rpc("ads_mark_settled", { p_wallet: wallet, p_paid: paidUsd, p_sessions: sessionIds });
    if (error) throw error;
    return jsonResponse(data ?? {});
  } catch (error) {
    console.error("[ad-settlement]", String((error as Error)?.message ?? error));
    return jsonResponse({ error: "unavailable" }, 503);
  }
});
