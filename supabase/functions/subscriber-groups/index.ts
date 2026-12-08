/**
 * subscriber-groups
 * =================
 * Lets the Riftn API keep subscriber group chats in step with subscriptions.
 * A creator links a group to one of their plans (communities.subscriber_plan_id);
 * the API knows who subscribes, this side knows who is in the group.
 *
 * GET
 *   → { groups: [{ id, slug, subscriber_plan_id, creator_wallet_address }] }
 *     every group linked to a plan.
 *
 * POST { communityId, wallets: string[] }
 *   → { added, removed, subscribers }
 *     makes the group's subscriber members exactly `wallets`
 *     (see community_subscriber_sync in the migrations).
 *
 * Called by the Riftn API only: x-internal-secret = INTERNAL_SERVICE_SECRET.
 * The API checks the plan belongs to the group's owner before it sends a list.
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WALLET = /^0x[0-9a-f]{40}$/i;
const MAX_WALLETS = 50_000;

Deno.serve(async (req) => {
  if (!allowed(req)) return jsonResponse({ error: "unauthorized" }, 401);
  const db = serviceClient();

  try {
    if (req.method === "GET") {
      const { data, error } = await db
        .from("communities")
        .select("id, slug, subscriber_plan_id, creator_wallet_address")
        .not("subscriber_plan_id", "is", null)
        .limit(5000);
      if (error) throw error;
      return jsonResponse({ groups: data ?? [] });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      const communityId = String(body?.communityId ?? "");
      const wallets: unknown = body?.wallets;
      if (!UUID.test(communityId) || !Array.isArray(wallets) || wallets.length > MAX_WALLETS) {
        return jsonResponse({ error: "bad_request" }, 400);
      }
      const clean = wallets.filter((w): w is string => typeof w === "string" && WALLET.test(w)).map((w) => w.toLowerCase());
      const { data, error } = await db.rpc("community_subscriber_sync", { _community_id: communityId, _wallets: clean });
      if (error) throw error;
      return jsonResponse(data ?? {});
    }

    return jsonResponse({ error: "GET or POST only" }, 405);
  } catch (e) {
    console.error("[subscriber-groups]", e);
    return jsonResponse({ error: "failed" }, 500);
  }
});
