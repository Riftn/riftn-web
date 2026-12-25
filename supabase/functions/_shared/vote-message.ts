// The words a voter signs. The web app (src/lib/vote-signature.ts) and the
// phone app (libs/vote-signature.ts) build the same text, and the server
// rebuilds it from the request, so all three must match byte for byte.

export type VoteBoard = "governance" | "dao";

export interface SignedVote {
  board: VoteBoard;
  proposalId: string;
  /** 1 for, -1 against, 0 to take the vote back. */
  voteType: 1 | -1 | 0;
  /** The answer picked on a multiple choice proposal, 0-based. */
  optionIndex?: number | null;
  wallet: string;
  /** ISO time the voter signed. */
  signedAt: string;
}

export function voteMessage(vote: SignedVote): string {
  const choice = vote.voteType === 0
    ? "Take my vote back"
    : typeof vote.optionIndex === "number"
      ? `Answer ${vote.optionIndex + 1}`
      : vote.voteType === 1 ? "For" : "Against";
  return [
    vote.board === "dao" ? "Riftn DAO treasury vote" : "Riftn governance vote",
    "",
    `Proposal: ${vote.proposalId.toLowerCase()}`,
    `Vote: ${choice}`,
    `Wallet: ${vote.wallet.toLowerCase()}`,
    `Signed: ${vote.signedAt}`,
    "",
    "Signing is free and cannot move funds.",
  ].join("\n");
}

/** Wide enough for a slow wallet or a phone clock that is a little off. */
export const VOTE_SIGNATURE_WINDOW_MS = 30 * 60 * 1000;

/** The signed time as an ISO string, or null when it is missing, malformed or stale. */
export function freshSignedAt(value: unknown, now = Date.now()): string | null {
  if (typeof value !== "string") return null;
  const at = Date.parse(value);
  if (!Number.isFinite(at) || new Date(at).toISOString() !== value) return null;
  return Math.abs(now - at) <= VOTE_SIGNATURE_WINDOW_MS ? value : null;
}
