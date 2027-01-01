import type { TFunction } from "i18next";
import type { CommunityEvent } from '@/hooks/use-events';
import { shortestSpan, spanText } from '@/lib/short-span';

export const RIFTN_ACCOUNT = "0x06da979225262715ed57449d0573329a1e685140";
export type ActivityKind = "moment" | "stage" | "stream" | "lobby" | "scheduledStage" | "scheduledLive" | "replay" | "mint" | "event" | "post" | "year" | "tv" | "square";
/** Words and rings per kind, [on dark, on light]: Stage and Lobby sit far apart. */
export const colors = {
  moment: ["#7db4ff", "#1254b8"], stage: ["#b79bff", "#5b21b6"], stream: ["#ff7385", "#b3142c"],
  lobby: ["#4ade80", "#126b32"], scheduledStage: ["#b79bff", "#5b21b6"], scheduledLive: ["#ff7385", "#b3142c"],
  replay: ["#c9ced8", "#4a505b"], mint: ["#ffd15c", "#7a5200"], event: ["#ffa24d", "#a34508"], post: ["#ffffff", "#111114"], year: ["#ffffff", "#0e0e12"],
  tv: ["#2fd9ec", "#0b6375"], square: ["#ff7ad9", "#a3126f"],
};

/** The tag's fill and its ink: [fill on dark, ink on dark, fill on light, ink on light]. */
const STAGE = ["#7c3aed", "#ffffff", "#6d28d9", "#ffffff"];
const LIVE = ["#e0243f", "#ffffff", "#d31c37", "#ffffff"];
export const tagFills = {
  moment: ["#1d6ff0", "#ffffff", "#1463dc", "#ffffff"], stage: STAGE, stream: LIVE,
  lobby: ["#1fc55b", "#0c0c10", "#127a37", "#ffffff"], scheduledStage: STAGE, scheduledLive: LIVE,
  replay: ["#c9ced8", "#0c0c10", "#565c68", "#ffffff"], mint: ["#ffc21a", "#0c0c10", "#ffc21a", "#0c0c10"],
  event: ["#ff8a1f", "#0c0c10", "#c2540a", "#ffffff"], post: ["#ffffff", "#0c0c10", "#111114", "#ffffff"], year: ["#ffffff", "#0c0c10", "#111114", "#ffffff"],
  tv: ["#19cbe0", "#0c0c10", "#0b6e82", "#ffffff"], square: ["#ff6ad5", "#0c0c10", "#b3147a", "#ffffff"],
};

/** Later or already over: a soft tag instead of a solid one. */
export const isSoftTag = (kind: ActivityKind) => kind === "event" || kind === "replay" || kind.startsWith("scheduled");

/** The word on the tag. */
export const tagWord = (kind: ActivityKind, t: TFunction) =>
  kind === "moment" ? t("stories.play.story", { defaultValue: "Story" }) : activityLabel(kind, t);

const SHORT = { moment: "Story", stage: "Stage", stream: "Live", lobby: "Lobby", replay: "Replay", mint: "Mint", event: "Event", post: "News", tv: "TV", square: "Square" };

/** The word under a face: one that fits there in every language (checked by short-tags.test.ts). */
export function shortTag(kind: ActivityKind, t: TFunction) {
  const key = kind === "scheduledStage" ? "stage" : kind === "scheduledLive" ? "stream" : kind;
  return key === "year" ? tagWord(kind, t) : t(`stories.tag.${key}`, { defaultValue: SHORT[key] });
}

/** Time left in one short unit: 2d, 1d, 24h, 59m, then seconds in the last minute. */
export function timeLeft(at: string, now: number) {
  const s = Math.max(0, Math.ceil((Date.parse(at) - now) / 1000));
  if (!Number.isFinite(s)) return "";
  if (s < 3600) return shortestSpan(s);
  // Days hand over to hours at 24h, so it reads 1d, 24h, 23h.
  return s < 90000 ? spanText({ hour: Math.floor(s / 3600) }) : shortestSpan(s);
}

export function activityLabel(kind: ActivityKind, t: TFunction) {
  switch (kind) {
    case "moment": return t("stories.spot.oneMoment", { defaultValue: "1 story" });
    case "stage": case "scheduledStage": return t("profile.gridCard.stage", { defaultValue: "Stage" });
    case "stream": case "scheduledLive": return t("stages.tabLive", { defaultValue: "Live" });
    case "lobby": return t("arcade.lobbyLabel", { defaultValue: "Lobby" });
    case "replay": return t("stories.activity.replay", { defaultValue: "Replay" });
    case "mint": return t("nftPro.kindMint", { defaultValue: "Mint" });
    case "event": return t("profile.gridCard.event", { defaultValue: "Event" });
    case "year": return t("year.label", { defaultValue: "Your year" });
    case "tv": return t("tv.title", { defaultValue: "TV" });
    case "square": return t("stories.tag.square", { defaultValue: "Square" });
    case "post": return t("welcome.topic.news", { defaultValue: "News" });
  }
}

const steps = [
  [525600, "year", "y"], [43200, "month", "mo"], [10080, "week", "w"], [1440, "day", "d"], [60, "hour", "h"], [1, "minute", "m"],
] as const;

// The first relative formatter loads its language tables, a long pause on a
// slow phone. Plain American English reads the same without one.
const pageLanguage = () => (typeof document === "undefined" ? "" : document.documentElement.lang) || "en";

// The page's own language, not the browser's: English pages showed "4 uur geleden".
let madeFor = "";
function language() {
  const now = pageLanguage();
  if (now !== madeFor) { madeFor = now; ago = clock = dayClock = undefined; }
  return now;
}

// Building a formatter costs far more than using one, and the row asks for a
// dozen on every redraw, so each kind is made once.
let ago: Intl.RelativeTimeFormat | undefined;
let clock: Intl.DateTimeFormat | undefined;
let dayClock: Intl.DateTimeFormat | undefined;

/** How long ago in one short unit: 59m, 2h, 3d, 1w, 1mo. */
export function elapsed(at?: string | null) {
  const age = Math.floor((Date.now() - Date.parse(at || "")) / 60000);
  if (!Number.isFinite(age) || age < 0) return "";
  const [size, unit, short] = steps.find(step => age >= step[0]) ?? steps[5];
  const n = Math.max(1, Math.floor(age / size));
  const lang = language();
  if (/^en(-US)?$/.test(lang)) return n + short + " ago";
  if (typeof Intl.RelativeTimeFormat !== "function") return n + short;
  ago ??= new Intl.RelativeTimeFormat(lang, { style: "narrow" });
  return ago.format(-n, unit);
}

export interface Extra {
  kind: Exclude<ActivityKind, "moment" | "stage" | "stream" | "lobby" | "tv" | "square">;
  id: string;
  wallet: string;
  name: string;
  avatar?: string | null;
  at: string;
  detail?: string;
  open: () => void;
  /** Where open() goes, so the Moments viewer can show it and come back. */
  path?: string;
  /** Picture and title for its page in the Moments viewer. */
  cover?: string | null;
  title?: string | null;
  /** Post behind it, for the heart and "Go to post". */
  tokenId?: string | null;
  openPost?: () => void;
  /** What its page plays or shows (concept 12-21). */
  replayUrl?: string | null;
  price?: string | null;
  /** The minted item, to collect it without leaving the page. */
  nft?: { chainId: number; contract: string; tokenId: string };
  place?: string | null;
  going?: number;
  /** Paid or approval events can't be joined with one tap. */
  rsvpOpen?: boolean;
  /** The event itself, to open its details over the page. */
  event?: CommunityEvent;
  text?: string | null;
  video?: string | null;
  views?: number | null;
}

/** Row order: whatever is closest to now, so "5m ago" and "in 10m" both beat yesterday. */
export function byLatest(now: number) {
  const gap = (row: { at?: string | null }) => {
    const at = Date.parse(row.at || "");
    return Number.isFinite(at) ? Math.abs(now - at) : Infinity;
  };
  return (a: { at?: string | null }, b: { at?: string | null }) => {
    const x = gap(a), y = gap(b);
    return x === y ? 0 : x - y;
  };
}

/** A replay leaves the row a day after its live ended, like a Moment does. */
const REPLAY_MS = 24 * 60 * 60 * 1000;

export function rankActivity(rows: Extra[], now: number) {
  const seen = new Set<string>();
  const upcoming = (row: Extra) => row.kind === "event" || row.kind.startsWith("scheduled");
  return rows.filter(row => {
    const at = Date.parse(row.at);
    return row.wallet && row.id && (upcoming(row) ? at > now : at <= now) && (row.kind !== "replay" || now - at < REPLAY_MS);
  }).sort(byLatest(now))
    .filter(row => {
      const key = row.kind + ":" + row.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function detailOf(row: Extra) {
  if (row.detail) return row.detail;
  if (row.kind !== "event" && !row.kind.startsWith("scheduled")) return elapsed(row.at);
  const date = new Date(row.at);
  if (!Number.isFinite(date.getTime())) return "";
  const lang = language();
  if (date.toDateString() === new Date().toDateString()) {
    clock ??= new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" });
    return clock.format(date);
  }
  dayClock ??= new Intl.DateTimeFormat(lang, { weekday: "short", hour: "numeric", minute: "2-digit" });
  return dayClock.format(date);
}
