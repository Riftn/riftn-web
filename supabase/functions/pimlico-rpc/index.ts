// Relays the smart wallet's bundler and paymaster calls to Pimlico.
//
// get-pimlico-config used to hand every visitor `api.pimlico.io/...?apikey=`,
// so the key sat in sessionStorage and in any network log, and anyone who read
// it could spend Riftn's gas sponsorship on any account on any chain Pimlico
// serves. The clients now get a URL pointing here instead, in the same
// `/v2/{chainId}/rpc` shape, so both apps' per-chain rewrite keeps working and
// the key never leaves the server.
//
// Only the calls the wallet library makes are passed through, on the chains
// the apps set up. What we pay fees for is limited in policy.ts.
import { callerIp, checkRateLimit, corsHeaders, jsonResponse, rateLimitByIp, serviceClient } from "../_shared/auth.ts";
import { CHAINS, isAllowed, judgeSponsorship, SIGNING_METHOD } from "./policy.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const SPONSOR_LIMIT = { limit: 300, windowMs: HOUR };
const SEND_LIMIT = { limit: 600, windowMs: HOUR };
const SIGNED_PER_IP = { limit: 150, windowMs: DAY };
const MAX_BODY = 400_000;
const MAX_BATCH = 10;

type RpcCall = { id?: unknown; method?: unknown; params?: unknown };

function rpcError(id: unknown, message: string, code = -32601) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

/** Both apps turn these words into "free transactions are paused, try again shortly". */
const NOT_COVERED = "Insufficient balance for sponsorship";

/** Null when Riftn pays for this operation, otherwise the answer to send back. */
async function refuseSponsorship(req: Request, chainId: number, call: RpcCall): Promise<Response | null> {
  const verdict = judgeSponsorship(chainId, call.params);
  if (!verdict.ok) {
    console.warn(`[pimlico-rpc] not sponsored on ${chainId}: ${verdict.reason}`);
    return jsonResponse(rpcError(call.id, `${NOT_COVERED}: ${verdict.reason}`, -32000));
  }
  const { wallet, band } = verdict;
  const db = serviceClient();
  const allowances = [
    { bucket: `ip:${callerIp(req)}`, action: "pimlico_signed", cfg: SIGNED_PER_IP },
    { bucket: wallet, action: `pimlico_signed_${band.name}`, cfg: { limit: band.perWallet, windowMs: DAY } },
    { bucket: "everyone", action: `pimlico_signed_${band.name}`, cfg: { limit: band.everyone, windowMs: DAY } },
  ];
  for (const { bucket, action, cfg } of allowances) {
    const left = await checkRateLimit(db, bucket, action, cfg);
    if (left.allowed) continue;
    const line = `[pimlico-rpc] ${band.name} allowance used up for ${bucket === "everyone" ? "everyone" : "one caller"} on ${chainId}`;
    if (bucket === "everyone") console.error(line);
    else console.warn(line);
    return jsonResponse(rpcError(call.id, `${NOT_COVERED}: daily limit reached`, -32000));
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "POST a JSON-RPC request" }, 405);

  const apiKey = Deno.env.get("PIMLICO_API_KEY");
  if (!apiKey) return jsonResponse({ error: "Pimlico API key not configured" }, 500);

  const chainId = Number(new URL(req.url).pathname.match(/\/(\d+)\/rpc\/?$/)?.[1]);
  if (!CHAINS[chainId]) return jsonResponse({ error: "Unsupported chain" }, 404);

  let body: RpcCall | RpcCall[];
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return jsonResponse(rpcError(null, "Request is too large"), 413);
    body = JSON.parse(text);
  } catch {
    return jsonResponse(rpcError(null, "Invalid JSON"), 400);
  }

  const calls = Array.isArray(body) ? body : [body];
  const refused = calls.find((call) => !isAllowed(call?.method));
  if (!calls.length || refused) {
    console.warn(`[pimlico-rpc] refused ${String(refused?.method)} on ${chainId}`);
    return jsonResponse(rpcError(refused?.id, "Method not available"), 400);
  }
  const signing = calls.filter((call) => call.method === SIGNING_METHOD);
  if (calls.length > MAX_BATCH || signing.length > 1) {
    return jsonResponse(rpcError(calls[0]?.id, "Too many calls in one request"), 400);
  }

  if (calls.some((call) => String(call.method).startsWith("pm_"))) {
    const limited = await rateLimitByIp(req, "pimlico_sponsor", SPONSOR_LIMIT);
    if (limited) return limited;
  }
  if (calls.some((call) => call.method === "eth_sendUserOperation" || call.method === "eth_estimateUserOperationGas")) {
    const limited = await rateLimitByIp(req, "pimlico_send", SEND_LIMIT);
    if (limited) return limited;
  }
  if (signing.length) {
    const answer = await refuseSponsorship(req, chainId, signing[0]);
    if (answer) return answer;
  }

  const upstream = await fetch(`https://api.pimlico.io/v2/${chainId}/rpc?apikey=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  if (!upstream) return jsonResponse(rpcError(calls[0]?.id, "Bundler unreachable"), 502);

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
