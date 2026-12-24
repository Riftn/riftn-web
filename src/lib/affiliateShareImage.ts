export type InviteLayout = "wide" | "square" | "story";

export function getAffiliateShareImageUrl(code: string, layout: InviteLayout | "welcome" = "wide", version = "1"): string {
  return `https://riftn.com/_og/invite/v1/${encodeURIComponent(code.toUpperCase())}/${layout}.png?v=${encodeURIComponent(version)}`;
}
