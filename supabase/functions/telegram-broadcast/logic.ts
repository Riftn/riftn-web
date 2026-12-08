// Pure helpers for the Telegram broadcast bot.
//
// Everything that decides *what* to send and *who* said what lives here, away
// from Deno and Supabase, so it can be tested from src/test with vitest — the
// same split telegram-auth uses for its HMAC verification.

/** Telegram rejects a sendMessage body longer than this. */
export const TELEGRAM_LIMIT = 4096;

/** Appended to every broadcast, so the way out is always in the message. */
export const UNSUBSCRIBE_SUFFIX = "\n\nSend /stop to unsubscribe.";

/** What the composer lets you type. The suffix is added on top by the sender. */
export const MAX_BODY = TELEGRAM_LIMIT - UNSUBSCRIBE_SUFFIX.length;

export const WELCOME_MESSAGE =
  "You're subscribed. You'll get updates here, and nothing else. Send /stop at any time to leave.";

export const FAREWELL_MESSAGE =
  "You won't get any more messages. Send /start whenever you want them back.";

/** BotFather tokens are "<bot_id>:<secret>". */
const BOT_TOKEN = /^(\d{5,}):([A-Za-z0-9_-]{20,})$/;

export function parseBotToken(raw: string | null | undefined): { token: string; botId: string } | null {
  const value = String(raw ?? "").trim();
  const found = value.match(BOT_TOKEN);
  return found ? { token: value, botId: found[1] } : null;
}

export interface TgUser {
  id?: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TgChat {
  id?: number;
  type?: string;
  title?: string;
  username?: string;
}

export type TgEvent =
  | { kind: "command"; command: string; payload: string; user: TgUser; chat: TgChat }
  | { kind: "group-message"; user: TgUser; chat: TgChat }
  | { kind: "member-joined"; user: TgUser; chat: TgChat }
  | { kind: "bot-added"; chat: TgChat; admin: boolean }
  | { kind: "bot-removed"; chatId: number }
  | { kind: "ignore" };

const MEMBER_STATUSES = new Set(["member", "administrator", "creator"]);
const GONE_STATUSES = new Set(["left", "kicked"]);

function isPresent(status: unknown, isMember?: unknown): boolean {
  const value = String(status ?? "");
  if (MEMBER_STATUSES.has(value)) return true;
  return value === "restricted" && isMember !== false;
}

function isGroupChat(type: unknown): boolean {
  return type === "group" || type === "supergroup";
}

/**
 * Telegram sends an update with exactly one of ~20 keys set. We care about
 * five of them and ignore the rest — a bot that answers every update type is a
 * bot that replies to its own edits.
 */
export function describeUpdate(update: unknown): TgEvent {
  const u = (update ?? {}) as Record<string, any>;

  // The bot's own membership: added to a group, removed from one.
  if (u.my_chat_member) {
    const chat = (u.my_chat_member.chat ?? {}) as TgChat;
    const before = u.my_chat_member.old_chat_member?.status;
    const after = u.my_chat_member.new_chat_member?.status;
    if (chat.id && isPresent(after, u.my_chat_member.new_chat_member?.is_member) && !isPresent(before)) {
      return { kind: "bot-added", chat, admin: after === "administrator" };
    }
    if (chat.id && GONE_STATUSES.has(String(after))) return { kind: "bot-removed", chatId: Number(chat.id) };
    return { kind: "ignore" };
  }

  // Somebody else joining or leaving a group the bot is in.
  if (u.chat_member) {
    const chat = (u.chat_member.chat ?? {}) as TgChat;
    const user = (u.chat_member.new_chat_member?.user ?? {}) as TgUser;
    const before = u.chat_member.old_chat_member?.status;
    const after = u.chat_member.new_chat_member?.status;
    if (!chat.id || !user.id || user.is_bot) return { kind: "ignore" };
    if (isPresent(after, u.chat_member.new_chat_member?.is_member) && !isPresent(before)) {
      return { kind: "member-joined", user, chat };
    }
    return { kind: "ignore" };
  }

  const message = u.message ?? u.channel_post;
  if (!message) return { kind: "ignore" };

  const chat = (message.chat ?? {}) as TgChat;
  const user = (message.from ?? {}) as TgUser;
  if (!chat.id || !user.id || user.is_bot) return { kind: "ignore" };

  if (chat.type === "private") {
    const command = commandOf(message.text);
    return command ? { kind: "command", ...command, user, chat } : { kind: "ignore" };
  }

  if (!isGroupChat(chat.type)) return { kind: "ignore" };
  return { kind: "group-message", user, chat };
}

/** "/Start@DeHubBot please" → { command: "start", payload: "please" }. */
export function commandOf(text: unknown): { command: string; payload: string } | null {
  const raw = String(text ?? "").trim();
  if (!raw.startsWith("/")) return null;
  const [head, ...rest] = raw.split(/\s+/);
  const command = head.slice(1).split("@")[0].toLowerCase();
  if (!/^[a-z_]{1,32}$/.test(command)) return null;
  return { command, payload: rest.join(" ").trim() };
}

/**
 * The text Telegram actually receives. Kept under the hard limit by trimming
 * rather than by letting Telegram reject the whole campaign, and always ending
 * with the way out.
 */
export function composeMessage(body: string): string {
  const clean = String(body ?? "").replace(/\r\n/g, "\n").trim();
  const room = MAX_BODY;
  if (clean.length <= room) return clean + UNSUBSCRIBE_SUFFIX;
  return clean.slice(0, room - 1).trimEnd() + "…" + UNSUBSCRIBE_SUFFIX;
}

/** The name to show in the dashboard: a real name, else the handle, else the id. */
export function displayName(row: {
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  tg_user_id?: number | string | null;
}): string {
  const full = [row.first_name, row.last_name].map((part) => String(part ?? "").trim()).filter(Boolean).join(" ");
  if (full) return full;
  const handle = String(row.username ?? "").trim();
  if (handle) return "@" + handle.replace(/^@/, "");
  return String(row.tg_user_id ?? "").trim() || "Unknown";
}

/** Whether a group member can actually be messaged. */
export function isReachable(row: { state?: string | null; started_at?: string | null }): boolean {
  return row.state === "active" && !!row.started_at;
}

/** Delivery rows for one campaign, collapsed into the counts the dashboard prints. */
export function deliveryCounts(rows: Array<{ status?: string | null }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const status = String(row.status ?? "");
    if (!status) continue;
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}

/** Epoch seconds, which is what the page's date formatter expects. */
export function toEpoch(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}
