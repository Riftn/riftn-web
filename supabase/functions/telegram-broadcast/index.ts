// Telegram broadcast bot — the live half of dehub.io/bots.
//
// The page used to be a demo: three invented subscribers, campaigns in
// localStorage, sends simulated in the browser. This function is what makes it
// real, and it is deliberately the only thing that touches the database or the
// Bot API:
//
//   GET                      → dashboard state for the owner's wallet
//   POST {action:connect}    → validate a BotFather token, register the webhook
//   POST {action:disconnect} → remove the webhook and forget the token
//   POST {action:queue}      → schedule a campaign
//   POST {action:cancel}     → stop the queued part of a campaign
//   POST {action:tick}       → send what is due (cron only, vault-keyed)
//   POST ?hook=1             → Telegram's webhook (secret header, no wallet)
//
// Identity is the platform's own: the browser presents the wallet token it
// already holds in localStorage, we verify it against api.dehub.io, and the
// wallet that connects the bot is the only one that can drive it afterwards.
// The bot token itself is never returned to a browser.
//
// Env: none of our own. SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  handleCorsPreflight,
  jsonResponse,
  requireDeHubAuth,
  serviceClient,
} from "../_shared/auth.ts";
import {
  FAREWELL_MESSAGE,
  MAX_BODY,
  WELCOME_MESSAGE,
  composeMessage,
  describeUpdate,
  displayName,
  isReachable,
  parseBotToken,
  toEpoch,
  type TgChat,
  type TgUser,
} from "./logic.ts";

const TELEGRAM_API = "https://api.telegram.org";

/** Messages per cron tick. The tick runs every minute; this is what fits in one. */
const TICK_BUDGET = 180;

/** How many messages between re-reading a campaign to see if it was cancelled. */
const CANCEL_CHECK_EVERY = 30;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface BotRow {
  id: number;
  owner_wallet: string | null;
  bot_token: string | null;
  bot_id: string | null;
  username: string | null;
  webhook_secret: string | null;
  connected_at: string | null;
  last_ok_at: string | null;
  last_error: string | null;
}

type Db = ReturnType<typeof serviceClient>;

interface TgResult {
  ok?: boolean;
  result?: any;
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number };
}

async function tgCall(token: string, method: string, payload: Record<string, unknown>): Promise<TgResult> {
  try {
    const response = await fetch(`${TELEGRAM_API}/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    return (await response.json().catch(() => ({}))) as TgResult;
  } catch {
    // A timeout is a failed send, not a crashed tick: the reservation row is
    // already written and the campaign carries on with the next recipient.
    return { ok: false, description: "Telegram did not answer" };
  }
}

async function loadBot(db: Db): Promise<BotRow | null> {
  const { data, error } = await db.from("telegram_bot").select("*").eq("id", 1).maybeSingle();
  if (error) {
    throw new Error("Could not verify broadcast ownership");
  }
  return (data as BotRow | null) ?? null;
}

function nowIso(): string {
  return new Date().toISOString();
}

// ─── State ──────────────────────────────────────────────────────────────────

function emptyState(overrides: Record<string, unknown> = {}) {
  return {
    demo: false,
    connected: false,
    owner: true,
    bot: null,
    health: "Not connected",
    maxMessage: MAX_BODY,
    totals: { active: 0, stopped: 0, blocked: 0, captured: 0, reachable: 0 },
    subscribers: [],
    campaigns: [],
    groups: [],
    sentCount: 0,
    pendingCount: 0,
    ...overrides,
  };
}

async function countOf(db: Db, build: (query: any) => any): Promise<number> {
  const { count } = await build(db.from("telegram_subscribers").select("*", { count: "exact", head: true }));
  return count ?? 0;
}

async function buildState(db: Db, wallet: string) {
  const bot = await loadBot(db);

  // Nobody has connected a bot yet, or someone else did.
  if (!bot?.bot_token) return jsonResponse(emptyState({ owner: !bot || bot.owner_wallet === wallet }));

  if (bot.owner_wallet !== wallet) {
    return jsonResponse(
      emptyState({ owner: false, health: "Connected to a different wallet" }),
    );
  }

  const [active, stopped, blocked, reachable, captured, sentCount, pendingCampaigns] = await Promise.all([
    countOf(db, (q) => q.eq("state", "active")),
    countOf(db, (q) => q.eq("state", "stopped")),
    countOf(db, (q) => q.eq("state", "blocked")),
    countOf(db, (q) => q.eq("state", "active").not("started_at", "is", null)),
    countOf(db, (q) => q.is("started_at", null)),
    (async () => {
      const { count } = await db
        .from("telegram_deliveries")
        .select("*", { count: "exact", head: true })
        .eq("status", "sent");
      return count ?? 0;
    })(),
    (async () => {
      const { count } = await db
        .from("telegram_broadcasts")
        .select("*", { count: "exact", head: true })
        .in("status", ["queued", "sending"]);
      return count ?? 0;
    })(),
  ]);

  const [{ data: subscribers }, { data: campaigns }, { data: counts }, { data: groups }] = await Promise.all([
    db
      .from("telegram_subscribers")
      .select("tg_user_id,username,first_name,last_name,state,source,started_at,changed_at")
      .order("changed_at", { ascending: false })
      .limit(300),
    db
      .from("telegram_broadcasts")
      .select("id,title,body,run_at,status,audience,created_at")
      .order("created_at", { ascending: false })
      .limit(25),
    db.rpc("telegram_broadcast_counts"),
    db.rpc("telegram_group_summary"),
  ]);

  const perCampaign = new Map<string, Record<string, number>>();
  for (const row of (counts ?? []) as Array<{ broadcast_id: string; status: string; total: number }>) {
    const bucket = perCampaign.get(row.broadcast_id) ?? {};
    bucket[row.status] = Number(row.total);
    perCampaign.set(row.broadcast_id, bucket);
  }

  return jsonResponse({
    demo: false,
    connected: true,
    owner: true,
    bot: bot.username,
    health: bot.last_error ? bot.last_error : "Connected",
    maxMessage: MAX_BODY,
    totals: { active, stopped, blocked, captured, reachable },
    subscribers: (subscribers ?? []).map((row: any) => ({
      id: Number(row.tg_user_id),
      name: displayName(row),
      username: row.username || null,
      state: row.state,
      changed: toEpoch(row.changed_at),
      reachable: isReachable(row),
      source: row.source,
    })),
    campaigns: (campaigns ?? []).map((row: any) => {
      const counts = { ...(perCampaign.get(row.id) ?? {}) };
      // Deliveries in flight are not "sent" yet; the composer counted the
      // audience when it queued, so the remainder is what is still owed.
      const done = (counts.sent ?? 0) + (counts.blocked ?? 0) + (counts.failed ?? 0) + (counts.sending ?? 0);
      if (row.status === "queued" || row.status === "sending") {
        const remaining = Math.max(0, Number(row.audience || 0) - done);
        if (remaining) counts.pending = remaining;
      }
      delete counts.sending;
      if (row.status === "cancelled") counts.cancelled = counts.cancelled ?? 0;
      return {
        id: row.id,
        title: row.title,
        run_at: toEpoch(row.run_at),
        counts,
        cancelled: row.status === "cancelled",
        status: row.status,
        pending: row.status === "queued" || row.status === "sending",
      };
    }),
    groups: ((groups ?? []) as any[]).map((row) => ({
      id: Number(row.chat_id),
      title: row.title || String(row.chat_id),
      username: row.username || null,
      kind: row.kind,
      admin: !!row.bot_is_admin,
      added: toEpoch(row.added_at),
      captured: Number(row.captured || 0),
      reachable: Number(row.reachable || 0),
    })),
    sentCount,
    pendingCount: pendingCampaigns,
  });
}

// ─── Connect / disconnect ───────────────────────────────────────────────────

async function connectBot(db: Db, wallet: string, body: Record<string, unknown>) {
  const parsed = parseBotToken(body.token as string);
  if (!parsed) {
    return jsonResponse(
      { error: "That is not a bot token. It looks like 123456789:AAH…, from @BotFather." },
      400,
    );
  }

  const existing = await loadBot(db);
  if (existing && existing.owner_wallet !== wallet) {
    return jsonResponse({ error: "This dashboard is already connected to a bot." }, 403);
  }

  // getMe is the only honest way to know the token works before storing it.
  const me = await tgCall(parsed.token, "getMe", {});
  if (!me.ok || !me.result?.is_bot || String(me.result.id) !== parsed.botId) {
    return jsonResponse({ error: me.description || "Telegram rejected that token." }, 400);
  }

  // The audience and campaign history survive disconnect. Reserve the
  // singleton before changing any webhook so competing connects cannot
  // take ownership or reuse an audience with another bot.
  if (existing && existing.bot_id !== parsed.botId) {
    return jsonResponse({ error: "Reconnect the original bot to this audience." }, 409);
  }
  if (!existing) {
    const { error } = await db.from("telegram_bot").insert({
      id: 1, owner_wallet: wallet, bot_id: parsed.botId,
    });
    if (error) return jsonResponse({ error: "Could not reserve this dashboard. Refresh and retry." }, 409);
  }

  // Telegram echoes this back in a header on every webhook call, so a stranger
  // who finds the URL cannot post fake /start commands into the subscriber list.
  const secret = crypto.randomUUID().replace(/-/g, "");
  const hook = await tgCall(parsed.token, "setWebhook", {
    url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram-broadcast?hook=1`,
    secret_token: secret,
    allowed_updates: ["message", "my_chat_member", "chat_member"],
    drop_pending_updates: true,
    max_connections: 20,
  });
  if (!hook.ok) {
    return jsonResponse({ error: hook.description || "Telegram would not accept the webhook." }, 400);
  }

  const { error } = await db.from("telegram_bot").update(
    {
      bot_token: parsed.token,
      bot_id: parsed.botId,
      username: me.result.username ?? null,
      webhook_secret: secret,
      connected_at: nowIso(),
      connected_by: wallet,
      last_ok_at: nowIso(),
      last_error: null,
    },
  ).eq("id", 1).eq("owner_wallet", wallet).eq("bot_id", parsed.botId).select("id").single();
  if (error) {
    console.error("telegram-broadcast: could not save bot", error.code);
    return jsonResponse({ error: "Could not save the bot. Try again." }, 500);
  }

  console.log("telegram-broadcast: connected", { username: me.result.username, wallet });
  return jsonResponse({ connected: true, bot: me.result.username ?? null });
}

async function disconnectBot(db: Db) {
  const bot = await loadBot(db);
  if (bot?.bot_token) await tgCall(bot.bot_token, "deleteWebhook", { drop_pending_updates: true });
  const { error } = await db
    .from("telegram_bot")
    .update({
      bot_token: null,
      username: null,
      webhook_secret: null,
      connected_at: null,
      connected_by: null,
      last_error: null,
    })
    .eq("id", 1);
  if (error) return jsonResponse({ error: "Could not disconnect the bot." }, 500);
  return jsonResponse({ connected: false });
}

// ─── Queue / cancel ─────────────────────────────────────────────────────────

async function queueBroadcast(db: Db, wallet: string, body: Record<string, unknown>) {
  const title = String(body.title ?? "").trim().slice(0, 80);
  const message = String(body.body ?? "").trim();
  if (!title || !message) return jsonResponse({ error: "Enter a campaign name and a message." }, 400);
  if (message.length > MAX_BODY) {
    return jsonResponse({ error: "Shorten the message to fit the Telegram limit." }, 400);
  }

  const requested = Number(body.run_at);
  const runAt = Number.isFinite(requested) && requested > 0 ? new Date(requested * 1000) : new Date();
  if (Number.isNaN(runAt.getTime())) return jsonResponse({ error: "That send time is not a date." }, 400);
  if (runAt.getTime() > Date.now() + 366 * 86_400_000) {
    return jsonResponse({ error: "Choose a time within the next year." }, 400);
  }
  // A time in the past means "now" rather than an error: the cron picks it up
  // on its next tick either way.
  if (runAt.getTime() < Date.now()) runAt.setTime(Date.now());

  const reachable = await countOf(db, (q) => q.eq("state", "active").not("started_at", "is", null));
  if (!reachable) {
    return jsonResponse(
      { error: "Nobody can be messaged yet. Telegram needs a /start from each person first." },
      400,
    );
  }

  const requestId = String(body.request_id ?? "").trim();
  const row: Record<string, unknown> = {
    title,
    body: message,
    run_at: runAt.toISOString(),
    audience: reachable,
    created_by: wallet,
  };
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
    row.request_id = requestId;
  }

  const { error } = await db.from("telegram_broadcasts").insert(row);
  // A repeated request_id is the review dialog confirmed twice, not a failure.
  if (error && !/duplicate key/i.test(error.message)) {
    console.error("telegram-broadcast: could not queue", error);
    return jsonResponse({ error: "Could not queue the broadcast." }, 500);
  }
  return jsonResponse({ queued: true, audience: reachable, run_at: Math.floor(runAt.getTime() / 1000) });
}

async function cancelBroadcast(db: Db, body: Record<string, unknown>) {
  const id = String(body.id ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonResponse({ error: "Unknown broadcast." }, 400);
  const { data, error } = await db
    .from("telegram_broadcasts")
    .update({ status: "cancelled" })
    .eq("id", id)
    .in("status", ["queued", "sending"])
    .select("id");
  if (error) return jsonResponse({ error: "Could not cancel that broadcast." }, 500);
  if (!data?.length) return jsonResponse({ error: "That broadcast has already gone out." }, 409);
  return jsonResponse({ cancelled: true });
}

// ─── Sending ────────────────────────────────────────────────────────────────

interface SendOutcome {
  ok: boolean;
  blocked?: boolean;
  messageId?: number;
  error?: string;
}

async function sendMessage(token: string, chatId: number, text: string): Promise<SendOutcome> {
  let response = await tgCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  });

  // 429 is the only error worth waiting on: Telegram tells you how long.
  if (!response.ok && response.error_code === 429) {
    const wait = Math.min(30, Number(response.parameters?.retry_after ?? 3));
    await sleep(wait * 1000);
    response = await tgCall(token, "sendMessage", { chat_id: chatId, text, disable_web_page_preview: true });
  }

  if (response.ok) return { ok: true, messageId: response.result?.message_id };

  const description = String(response.description ?? `Telegram error ${response.error_code ?? ""}`);
  return {
    ok: false,
    // 403 covers "bot was blocked by the user" and "user is deactivated"; both
    // mean this subscriber will never receive anything again.
    blocked: response.error_code === 403 || /blocked|deactivated|chat not found|user not found/i.test(description),
    error: description.slice(0, 200),
  };
}

async function finishCampaign(db: Db, id: string) {
  await db.from("telegram_broadcasts").update({ status: "sent", sent_at: nowIso() }).eq("id", id);
}

async function runTick(db: Db) {
  const bot = await loadBot(db);
  if (!bot?.bot_token) return { ok: true, skipped: "no bot connected" };
  const token = bot.bot_token;

  const { data: due } = await db
    .from("telegram_broadcasts")
    .select("id,title,body,status,run_at")
    .in("status", ["queued", "sending"])
    .lte("run_at", nowIso())
    .order("run_at", { ascending: true })
    .limit(2);

  let budget = TICK_BUDGET;
  let sent = 0;
  let failed = 0;

  for (const campaign of due ?? []) {
    if (budget <= 0) break;

    if (campaign.status === "queued") {
      // Only one tick wins the transition, so two overlapping runs cannot both
      // start the same campaign.
      const { data: claimed } = await db
        .from("telegram_broadcasts")
        .update({ status: "sending" })
        .eq("id", campaign.id)
        .eq("status", "queued")
        .select("id");
      if (!claimed?.length) continue;
    }

    const { data: targets } = await db
      .from("telegram_subscribers")
      .select("tg_user_id")
      .eq("state", "active")
      .not("started_at", "is", null)
      .order("tg_user_id", { ascending: true })
      .limit(4000);

    if (!targets?.length) {
      await finishCampaign(db, campaign.id);
      continue;
    }

    const { data: taken } = await db
      .from("telegram_deliveries")
      .select("tg_user_id")
      .eq("broadcast_id", campaign.id);
    const delivered = new Set((taken ?? []).map((row: any) => Number(row.tg_user_id)));
    const pending = targets
      .map((row: any) => Number(row.tg_user_id))
      .filter((id: number) => !delivered.has(id));

    if (!pending.length) {
      await finishCampaign(db, campaign.id);
      continue;
    }

    const text = composeMessage(campaign.body);
    const batch = pending.slice(0, budget);
    budget -= batch.length;
    let cancelled = false;

    for (let index = 0; index < batch.length; index++) {
      if (index > 0 && index % CANCEL_CHECK_EVERY === 0) {
        const { data: current } = await db
          .from("telegram_broadcasts")
          .select("status")
          .eq("id", campaign.id)
          .maybeSingle();
        if (current?.status === "cancelled") {
          cancelled = true;
          break;
        }
      }

      const chatId = batch[index];
      // The reservation row is the lock: a second tick's insert fails here and
      // it moves on instead of sending a duplicate.
      const { error: reserveError } = await db
        .from("telegram_deliveries")
        .insert({ broadcast_id: campaign.id, tg_user_id: chatId, status: "sending" });
      if (reserveError) continue;

      const outcome = await sendMessage(token, chatId, text);
      if (outcome.ok) {
        sent++;
        await db
          .from("telegram_deliveries")
          .update({ status: "sent", tg_message_id: outcome.messageId ?? null })
          .eq("broadcast_id", campaign.id)
          .eq("tg_user_id", chatId);
        continue;
      }

      failed++;
      await db
        .from("telegram_deliveries")
        .update({ status: outcome.blocked ? "blocked" : "failed", error: outcome.error ?? null })
        .eq("broadcast_id", campaign.id)
        .eq("tg_user_id", chatId);
      if (outcome.blocked) {
        await db
          .from("telegram_subscribers")
          .update({ state: "blocked", changed_at: nowIso() })
          .eq("tg_user_id", chatId);
      }
      if (/unauthorized/i.test(outcome.error ?? "")) {
        await db.from("telegram_bot").update({ last_error: "Telegram rejected the bot token" }).eq("id", 1);
      }
    }

    if (!cancelled && batch.length >= pending.length) await finishCampaign(db, campaign.id);
  }

  if (sent || failed) {
    console.log("telegram-broadcast: tick", { sent, failed });
  }
  return { ok: true, sent, failed };
}

// ─── Webhook ────────────────────────────────────────────────────────────────

async function upsertGroup(db: Db, chat: TgChat, admin: boolean | null) {
  const chatId = Number(chat.id);
  if (!chatId) return;
  const row: Record<string, unknown> = {
    chat_id: chatId,
    title: chat.title ?? null,
    username: chat.username ?? null,
    kind: chat.type ?? null,
    last_seen_at: nowIso(),
  };
  // A group message says nothing about whether the bot is an admin, so it must
  // not overwrite what a my_chat_member update already established.
  if (admin !== null) row.bot_is_admin = admin;
  await db.from("telegram_groups").upsert(row, { onConflict: "chat_id" });
}

/**
 * A member seen in a group. They are recorded, not subscribed: `started_at`
 * stays null and every send query filters on it, so nothing is ever messaged
 * that did not press Start itself.
 */
async function captureMember(db: Db, chat: TgChat, user: TgUser) {
  const chatId = Number(chat.id);
  const userId = Number(user.id);
  if (!chatId || !userId) return;
  await db.from("telegram_subscribers").upsert(
    {
      tg_user_id: userId,
      username: user.username ?? null,
      first_name: user.first_name ?? null,
      last_name: user.last_name ?? null,
      source: "group",
      source_chat_id: chatId,
      seen_at: nowIso(),
      changed_at: nowIso(),
    },
    { onConflict: "tg_user_id", ignoreDuplicates: true },
  );
}

async function subscribe(db: Db, user: TgUser, chat: TgChat) {
  const userId = Number(user.id);
  const now = nowIso();
  const { data: existing } = await db
    .from("telegram_subscribers")
    .select("tg_user_id,started_at")
    .eq("tg_user_id", userId)
    .maybeSingle();

  const fields: Record<string, unknown> = {
    username: user.username ?? null,
    first_name: user.first_name ?? null,
    last_name: user.last_name ?? null,
    state: "active",
    changed_at: now,
    seen_at: now,
  };

  if (existing) {
    // A returning subscriber keeps the date they first joined, so "how long
    // have they been with us" survives a stop/start cycle.
    await db
      .from("telegram_subscribers")
      .update({ ...fields, started_at: (existing as any).started_at ?? now })
      .eq("tg_user_id", userId);
    return;
  }

  await db.from("telegram_subscribers").insert({
    ...fields,
    tg_user_id: userId,
    source: "start",
    started_at: now,
    source_chat_id: Number(chat.id) || null,
  });
}

async function applyUpdate(db: Db, bot: BotRow, update: unknown) {
  const event = describeUpdate(update);
  const token = bot.bot_token!;

  switch (event.kind) {
    case "command": {
      if (event.command === "start") {
        await subscribe(db, event.user, event.chat);
        await tgCall(token, "sendMessage", { chat_id: event.chat.id, text: WELCOME_MESSAGE });
        return;
      }
      if (event.command === "stop") {
        await db
          .from("telegram_subscribers")
          .update({ state: "stopped", changed_at: nowIso() })
          .eq("tg_user_id", Number(event.user.id));
        await tgCall(token, "sendMessage", { chat_id: event.chat.id, text: FAREWELL_MESSAGE });
        return;
      }
      return;
    }
    case "group-message": {
      await upsertGroup(db, event.chat, null);
      await captureMember(db, event.chat, event.user);
      return;
    }
    case "member-joined": {
      await upsertGroup(db, event.chat, true);
      await captureMember(db, event.chat, event.user);
      return;
    }
    case "bot-added": {
      await upsertGroup(db, event.chat, event.admin);
      return;
    }
    case "bot-removed": {
      await db.from("telegram_groups").delete().eq("chat_id", event.chatId);
      return;
    }
    default:
      return;
  }
}

async function handleWebhook(req: Request, db: Db) {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const bot = await loadBot(db);
  if (!bot?.bot_token || !bot.webhook_secret) return new Response("ok", { status: 200 });

  // Telegram sends the secret_token we registered with setWebhook on every call.
  const supplied = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (supplied !== bot.webhook_secret) return new Response("forbidden", { status: 403 });

  let update: unknown;
  try {
    update = await req.json();
  } catch {
    return new Response("bad request", { status: 400 });
  }

  try {
    await applyUpdate(db, bot, update);
  } catch (error) {
    // Always 200: Telegram retries anything else, which turns one bad update
    // into a loop of bad updates.
    console.error("telegram-broadcast: update failed", error);
  }
  return new Response("ok", { status: 200 });
}

// ─── Routing ────────────────────────────────────────────────────────────────

serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const url = new URL(req.url);
  const db = serviceClient();

  if (url.searchParams.has("hook")) return handleWebhook(req, db);

  if (req.method === "GET") {
    const auth = await requireDeHubAuth(req);
    if (!auth.ok) return auth.response;
    return buildState(db, auth.wallet);
  }

  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const action = String(body.action ?? "");

  // Cron. Carries the vault key, never a wallet, and can only send.
  if (action === "tick") {
    const bearer = (req.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "");
    const { data: authorized } = bearer
      ? await db.rpc("telegram_broadcast_scheduler_authorized", { p_token: bearer })
      : { data: false };
    if (authorized !== true) return jsonResponse({ error: "Not permitted" }, 403);
    return jsonResponse(await runTick(db));
  }

  const auth = await requireDeHubAuth(req);
  if (!auth.ok) return auth.response;
  const wallet = auth.wallet;

  const bot = await loadBot(db);
  const owned = !!bot?.bot_token && bot.owner_wallet === wallet;

  switch (action) {
    case "state":
      return buildState(db, wallet);
    case "connect":
      return connectBot(db, wallet, body);
    case "disconnect":
      if (!owned) return jsonResponse({ error: "No bot is connected." }, 404);
      return disconnectBot(db);
    case "queue":
      if (!owned) return jsonResponse({ error: "Connect a bot first." }, 409);
      return queueBroadcast(db, wallet, body);
    case "cancel":
      if (!owned) return jsonResponse({ error: "Connect a bot first." }, 409);
      return cancelBroadcast(db, body);
    default:
      return jsonResponse({ error: "Unknown action" }, 400);
  }
});
