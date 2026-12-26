// Pure rules that decide which phone numbers may receive a login code and
// how request budgets are bucketed. Kept free of I/O so it can be tested.
//
// Background: on 2026-12-17 a pumping run sent codes to dozens of sequential
// numbers (+2347020401669, ...671, ...673, ...) every three seconds from
// rotating addresses. Per-number and per-address windows can't stop that, so
// the buckets below group numbers by destination and by number block.

/**
 * Calling-code prefixes (no plus) that are classic SMS pumping / premium-rate
 * destinations and that no real Riftn phone sign-in has ever come from.
 * Extend with SMS_BLOCKED_COUNTRY_PREFIXES="xxx,yyy"; set
 * SMS_UNBLOCK_COUNTRY_PREFIXES to lift a default entry.
 */
export const DEFAULT_BLOCKED_PREFIXES = [
  "234", // Nigeria (the 2026-12-17 run)
  "244", // Angola
  "252", // Somalia
  "255", // Tanzania
  "257", // Burundi
  "269", // Comoros
  "235", // Chad
  "236", // Central African Republic
  "245", // Guinea-Bissau
  "670", // Timor-Leste
  "675", // Papua New Guinea
  "677", // Solomon Islands
  "678", // Vanuatu
  "682", // Cook Islands
  "685", // Samoa
  "686", // Kiribati
  "688", // Tuvalu
  "690", // Tokelau
  "881", // satellite
  "882", // international networks
  "883", // international networks
  "979", // international premium rate
  "992", // Tajikistan
  "993", // Turkmenistan
  "998", // Uzbekistan
];

function parsePrefixList(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return raw.split(",").map((s) => s.trim().replace(/^\+/, "")).filter((s) => /^\d{1,4}$/.test(s));
}

export function blockedPrefixes(extraRaw?: string | null, unblockRaw?: string | null): string[] {
  const unblock = new Set(parsePrefixList(unblockRaw));
  const all = new Set([...DEFAULT_BLOCKED_PREFIXES, ...parsePrefixList(extraRaw)]);
  return [...all].filter((p) => !unblock.has(p));
}

export function isBlockedDestination(phone: string, blocked: string[]): boolean {
  return blocked.some((p) => phone.startsWith(`+${p}`));
}

/**
 * Coarse destination bucket: the first three digits after the plus. That is a
 * whole country for most of the world (+234, +905 Turkey mobiles, +346 Spain
 * mobiles) and an area code for +1. Good enough to stop one destination from
 * draining the budget without needing a full numbering-plan table.
 */
export function destinationBucket(phone: string): string {
  return phone.slice(0, 4);
}

/**
 * Number block: everything except the last three digits. Pumping runs walk
 * through consecutive numbers; a real person never needs codes for more than
 * a couple of numbers in the same block of a thousand on one day.
 */
export function numberBlock(phone: string): string {
  return phone.slice(0, Math.max(phone.length - 3, 4));
}

export function positiveIntEnv(raw: string | undefined | null, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback;
}
