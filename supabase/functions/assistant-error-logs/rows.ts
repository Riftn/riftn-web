/** What leaves client_error_logs. No wallet, no raw stack, no free-form metadata. */

export interface StoredRow {
  created_at: string;
  level: string | null;
  component: string | null;
  message: string | null;
  stack_trace?: string | null;
  metadata?: Record<string, unknown> | null;
}

const str = (value: unknown, max: number) => (typeof value === "string" && value ? value.slice(0, max) : null);

/**
 * Screen and component names in a stack. The web build names its files after
 * the page ("assets/MerchPage-x1.js") and the app keeps function names, so
 * these survive when the rest of a release stack says nothing.
 */
export function screensIn(stack: unknown): string[] {
  const text = typeof stack === "string" ? stack.slice(0, 4000) : "";
  const names = [...text.matchAll(/assets\/([A-Z][A-Za-z]{3,40})-|\bat ([A-Z][A-Za-z]{3,40})\b/g)].map((m) => m[1] || m[2]);
  return [...new Set(names)].filter((n) => !/^(Object|Array|Promise|Function|Error|TypeError|Generator|Module)$/.test(n)).slice(0, 5);
}

export function shapeRow(row: StoredRow) {
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  // The app says which system it runs on. Only web rows carry the site they came from.
  const platform = meta.platform === "ios" || meta.platform === "android" ? meta.platform : meta.origin_host ? "web" : null;
  return {
    at: str(meta.client_time, 40) && !Number.isNaN(Date.parse(meta.client_time as string)) ? (meta.client_time as string) : row.created_at,
    level: str(row.level, 10) ?? "error",
    area: str(row.component, 80),
    message: str(row.message, 500) ?? "",
    platform,
    appVersion: str(meta.appVersion, 20),
    updateFrom: str(meta.updateCreatedAt, 40),
    screens: screensIn(row.stack_trace),
  };
}

/** Counts only: how many people and when. Rows without a wallet count once together. */
export function spreadOf(rows: Array<{ created_at: string; user_address: string | null }>, limit: number, now = Date.now()) {
  const day = now - 24 * 3600_000;
  return {
    people: new Set(rows.map((r) => (r.user_address || "signed-out").toLowerCase())).size,
    last24h: rows.filter((r) => Date.parse(r.created_at) >= day).length,
    last7d: rows.length,
    lastSeen: rows[0]?.created_at ?? null,
    capped: rows.length >= limit,
  };
}

/** Text as a literal inside an ILIKE pattern. */
export const literal = (text: string) => text.replace(/[%_\\*]/g, "_");
