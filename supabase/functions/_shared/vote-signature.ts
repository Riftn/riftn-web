// Every vote carries the voter's wallet signature over exactly what it does.
//
// A Riftn wallet is usually a smart account, sometimes one that is not
// deployed yet, so a signature is checked as a plain key first and then on
// Base the way sign-in is (ERC-1271 and ERC-6492). A smart account's signature
// names the chain it was open on, so BNB Chain is tried after Base.

import { createPublicClient, http, recoverMessageAddress } from "https://esm.sh/viem@2.44.4";
import { base, bsc } from "https://esm.sh/viem@2.44.4/chains";
import { freshSignedAt, voteMessage, type SignedVote } from "./vote-message.ts";

export interface VoteProof {
  signature: string;
  signed_message: string;
  signed_at: string;
}

export type VoteProofResult =
  | { ok: true; proof: VoteProof }
  | { ok: false; status: number; error: string; code: string };

function clients() {
  const key = Deno.env.get("ALCHEMY_API_KEY");
  return [
    createPublicClient({ chain: base, transport: http(key ? `https://base-mainnet.g.alchemy.com/v2/${key}` : "https://base-rpc.publicnode.com") }),
    createPublicClient({ chain: bsc, transport: http(key ? `https://bnb-mainnet.g.alchemy.com/v2/${key}` : "https://bsc-rpc.publicnode.com") }),
  ];
}

export async function proveVote(
  body: { signature?: unknown; signedAt?: unknown },
  vote: Omit<SignedVote, "signedAt">,
): Promise<VoteProofResult> {
  const signature = typeof body.signature === "string" ? body.signature : "";
  if (!signature) {
    return { ok: false, status: 400, code: "SIGNATURE_REQUIRED", error: "Votes are now signed with your wallet. Update Riftn and vote again." };
  }
  if (!/^0x[0-9a-f]+$/i.test(signature) || signature.length < 132 || signature.length > 20_000) {
    return { ok: false, status: 400, code: "SIGNATURE_INVALID", error: "That signature isn't valid. Please vote again." };
  }
  const signedAt = freshSignedAt(body.signedAt);
  if (!signedAt) {
    return { ok: false, status: 400, code: "SIGNATURE_EXPIRED", error: "That signature is too old. Check your device's clock and vote again." };
  }

  const message = voteMessage({ ...vote, signedAt });
  const address = vote.wallet.toLowerCase() as `0x${string}`;
  const proof = { signature, signed_message: message, signed_at: signedAt };

  if (signature.length === 132) {
    const signer = await recoverMessageAddress({ message, signature: signature as `0x${string}` }).catch(() => null);
    if (signer?.toLowerCase() === address) return { ok: true, proof };
  }
  try {
    for (const client of clients()) {
      if (await client.verifyMessage({ address, message, signature: signature as `0x${string}` })) return { ok: true, proof };
    }
  } catch (error) {
    console.error("vote-signature: check failed", error);
    return { ok: false, status: 503, code: "SIGNATURE_UNCHECKED", error: "Could not check your signature. Please try again." };
  }
  return { ok: false, status: 401, code: "SIGNATURE_INVALID", error: "That signature isn't from your Riftn wallet. Please vote again." };
}
