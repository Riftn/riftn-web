// What Riftn pays network fees for, and how much of it.
//
// The relay answers every visitor, since a wallet made a minute ago has nothing
// else to show for itself. So the limits sit on the money: what one operation
// may cost, how many a wallet gets in a day, and how many everybody gets
// together. Dearer operations get far fewer turns.
//
// No Deno and no network in here, so tests can import it.

export interface SponsorChain {
  /** Rough price of the coin fees are paid in. It only has to be in the right range. */
  coinUsd: number;
  /** The most one operation may cost. 0 where the wallet pays its own fee. */
  maxUsd: number;
}

// Base, BNB, Ethereum, Robinhood Chain, Arc, Polygon: AA_CHAIN_CONFIGS on web,
// libs/wallet-core/smart-account.ts on mobile.
export const CHAINS: Record<number, SponsorChain> = {
  8453: { coinUsd: 4000, maxUsd: 2.5 },
  56: { coinUsd: 900, maxUsd: 2.5 },
  // Ethereum: the wallet pays its own fee. Listed so its operations still get relayed.
  1: { coinUsd: 4000, maxUsd: 0 },
  4663: { coinUsd: 4000, maxUsd: 2.5 },
  5042: { coinUsd: 1, maxUsd: 2.5 },
  137: { coinUsd: 0.3, maxUsd: 2.5 },
};

/** Everything the wallet library sends. Anything else is refused. */
const METHODS = new Set([
  "eth_chainId",
  "eth_supportedEntryPoints",
  "eth_estimateUserOperationGas",
  "eth_sendUserOperation",
  "eth_getUserOperationByHash",
  "eth_getUserOperationReceipt",
  "pimlico_getUserOperationGasPrice",
  "pimlico_getUserOperationStatus",
  "pm_getPaymasterStubData",
  "pm_getPaymasterData",
]);

/** The one call that promises our money. The stub before it is only a placeholder. */
export const SIGNING_METHOD = "pm_getPaymasterData";

export const isAllowed = (method: unknown): boolean => typeof method === "string" && METHODS.has(method);

export interface Band {
  name: "small" | "medium";
  upToUsd: number;
  /** Operations a day. */
  perWallet: number;
  everyone: number;
}

export const BANDS: Band[] = [
  { name: "small", upToUsd: 0.25, perWallet: 80, everyone: 1500 },
  { name: "medium", upToUsd: 2.5, perWallet: 10, everyone: 100 },
];

/** Gas the paymaster itself uses, when the operation does not name it yet. */
const PAYMASTER_GAS = 100_000n;

function quantity(value: unknown): bigint | null {
  return typeof value === "string" && /^0x[0-9a-f]{1,32}$/i.test(value) ? BigInt(value) : null;
}

/**
 * The most this operation can cost, in dollars, or null when it does not say.
 * The signature we hand out covers exactly these numbers, so an operation that
 * understates them cannot spend more later.
 */
export function operationCostUsd(chain: SponsorChain, operation: Record<string, unknown>): number | null {
  const call = quantity(operation.callGasLimit);
  const verification = quantity(operation.verificationGasLimit);
  const overhead = quantity(operation.preVerificationGas);
  const fee = quantity(operation.maxFeePerGas);
  if (call === null || verification === null || overhead === null || fee === null || fee === 0n) return null;
  const paymaster = (quantity(operation.paymasterVerificationGasLimit) ?? PAYMASTER_GAS)
    + (quantity(operation.paymasterPostOpGasLimit) ?? 0n);
  return Number((call + verification + overhead + paymaster) * fee) / 1e18 * chain.coinUsd;
}

export type Sponsorship = { ok: true; wallet: string; band: Band } | { ok: false; reason: string };

/** Whether an operation is one we pay for, and which daily allowance it uses. */
export function judgeSponsorship(chainId: number, params: unknown): Sponsorship {
  const chain = CHAINS[chainId];
  const [operation, , forChain] = Array.isArray(params) ? params : [];
  if (!chain || !operation || typeof operation !== "object") return { ok: false, reason: "Unreadable operation" };
  if (forChain !== undefined && Number(forChain) !== chainId) return { ok: false, reason: "Operation is for another chain" };
  const sender = (operation as Record<string, unknown>).sender;
  if (typeof sender !== "string" || !/^0x[0-9a-f]{40}$/i.test(sender)) return { ok: false, reason: "Unreadable operation" };
  if (!chain.maxUsd) return { ok: false, reason: "The wallet pays the fee on this chain" };
  const cost = operationCostUsd(chain, operation as Record<string, unknown>);
  if (cost === null) return { ok: false, reason: "Operation has no gas limits" };
  const band = cost > chain.maxUsd ? undefined : BANDS.find((b) => cost <= b.upToUsd);
  if (!band) return { ok: false, reason: "Operation costs more than we cover" };
  return { ok: true, wallet: sender.toLowerCase(), band };
}
