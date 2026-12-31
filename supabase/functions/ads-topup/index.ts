/**
 * ads-topup
 * =========
 * Credits an advertiser account after an on-chain DHB payment to the Riftn
 * treasury. The client sends the tx hash; we independently verify the
 * transfer via Alchemy asset-transfer enumeration (same pattern as
 * sync-staking-deposits): from = claimed wallet, to = treasury, token = DHB,
 * on Base or BNB. USD value locked at the live DHB price. Idempotent per tx
 * hash (ads_topup_credit raises TX_ALREADY_CREDITED on replays).
 *
 * Also answers `{ quote: true }` with the price it would credit at and the
 * configured minimum, so the client sizes a transfer against the number that
 * settles it rather than against a display price.
 *
 * Forgery note: crediting is intrinsically safe — credit always goes to the
 * account of the wallet that SENT the on-chain transfer, so submitting
 * someone else's tx hash only credits them, not you.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adsCorsHeaders, jsonResponse } from '../_shared/povr.ts';

const DHB_BASE = '0xD20ab1015f6a2De4a6FdDEbAB270113F689c2F7c';
const DHB_BNB = '0x680D3113caf77B61b510f332D5Ef4cf5b41A761D';
// Same treasury the AI credits + PPV paywalls pay into. Override via secret.
const TREASURY = (Deno.env.get('ADS_TREASURY_ADDRESS') || '0xbf3039b0bb672b268e8384e30d81b1e6a8a43b2c').toLowerCase();

/**
 * How recent a transfer must be to be claimable as an ads top-up.
 *
 * The treasury is shared with AI credit, PPV unlocks and governance, and this
 * lookup scans from block zero — so without a window any historical DHB the
 * advertiser ever sent to that address could be claimed as ad balance,
 * including their own past PPV unlocks and AI generation payments. Idempotency
 * per tx hash does not help: each of those hashes is only claimed once.
 */
const CLAIM_WINDOW_MS = 60 * 60 * 1000;

/** Only the Riftn API knows this secret; it holds the tokens and asks for the credit. */
function internalCaller(req: Request): boolean {
  const secret = Deno.env.get('INTERNAL_SERVICE_SECRET');
  const got = req.headers.get('x-internal-secret') ?? '';
  if (!secret || got.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= secret.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

/**
 * Credit a top-up paid with in-app tokens. The API holds the tokens first and
 * only spends them once this answers ok. `receipt` is its id for the payment,
 * so asking twice credits once. `refused: true` is a firm no and sends the
 * tokens back; anything else is asked again.
 */
// deno-lint-ignore no-explicit-any
async function appTopUp(req: Request, supabase: any, body: Record<string, unknown>): Promise<Response> {
  if (!internalCaller(req)) return jsonResponse({ error: 'Forbidden' }, 403);
  if (body.action === 'app-check') return jsonResponse({ ok: true });
  if (body.action === 'notices') return jsonResponse({ ok: true, notices: await takeNotices(supabase) });

  const wallet = String(body.wallet || '').toLowerCase();
  const receipt = String(body.receipt || '');
  const usd = Number(body.usd);
  const tokens = Number(body.tokens);
  if (!/^0x[a-f0-9]{40}$/.test(wallet) || !/^app:ads-[a-f0-9]{24}$/.test(receipt) ||
      !Number.isFinite(usd) || usd <= 0 || tokens !== Math.round(usd * 1000)) {
    return jsonResponse({ error: 'That top-up could not be read', refused: true }, 400);
  }
  const { data: paid, error: paidErr } = await supabase.from('ad_payments').select('id').eq('tx_hash', receipt).maybeSingle();
  if (paidErr) throw paidErr;
  if (paid) return jsonResponse({ ok: true, already: true });

  const { data: account, error: accountErr } = await supabase
    .from('ad_accounts').select('status').eq('wallet_address', wallet).maybeSingle();
  if (accountErr) throw accountErr;
  if (account && account.status !== 'active') {
    return jsonResponse({ error: 'This ads account is suspended', refused: true }, 409);
  }

  const { data: balance, error } = await supabase.rpc('ads_topup_credit', {
    p_wallet: wallet, p_tx_hash: receipt, p_chain: 'App', p_dhb: tokens, p_price: 0.001, p_usd: usd,
  });
  if (error) {
    if (String(error.message || '').includes('TX_ALREADY_CREDITED')) return jsonResponse({ ok: true, already: true });
    throw error;
  }
  return jsonResponse({ ok: true, balanceUsd: Number(balance) });
}

/** The review alerts nobody has been told about yet. Each is handed out once. */
// deno-lint-ignore no-explicit-any
async function takeNotices(supabase: any) {
  const { data: rows, error } = await supabase
    .from('ad_notices').update({ told_at: new Date().toISOString() }).is('told_at', null).select('id, campaign_id, kind');
  if (error) throw error;
  if (!rows?.length) return [];
  const { data: campaigns } = await supabase
    .from('ad_campaigns').select('id, wallet_address, name, total_budget_usd, review_note')
    .in('id', rows.map((row: { campaign_id: string }) => row.campaign_id));
  // deno-lint-ignore no-explicit-any
  const byId = new Map((campaigns ?? []).map((campaign: any) => [campaign.id, campaign]));
  return rows.flatMap((row: { id: string; campaign_id: string; kind: string }) => {
    // deno-lint-ignore no-explicit-any
    const campaign = byId.get(row.campaign_id) as any;
    return campaign ? [{
      id: row.id, kind: row.kind, wallet: campaign.wallet_address, name: campaign.name,
      budgetUsd: Number(campaign.total_budget_usd), note: campaign.review_note,
    }] : [];
  });
}

interface AlchemyTransfer {
  hash: string;
  value: number;
  metadata?: { blockTimestamp?: string };
}

async function fetchTransfers(rpcUrl: string, fromAddress: string, contractAddress: string): Promise<AlchemyTransfer[]> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'alchemy_getAssetTransfers',
      params: [{
        fromBlock: '0x0',
        toBlock: 'latest',
        fromAddress,
        toAddress: TREASURY,
        contractAddresses: [contractAddress],
        category: ['erc20'],
        // Required for metadata.blockTimestamp — the freshness check below has
        // nothing to read without it and would pass everything.
        withMetadata: true,
        order: 'desc',
      }],
    }),
  });
  const json = await res.json();
  return json?.result?.transfers ?? [];
}

async function getDhbPriceUsd(): Promise<number | null> {
  // DexScreener first (same source as get-dhb-price), CoinGecko fallback.
  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${DHB_BASE}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      const price = parseFloat(data?.pairs?.[0]?.priceUsd);
      if (Number.isFinite(price) && price > 0) return price;
    }
  } catch { /* fall through */ }
  try {
    const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=dehub&vs_currencies=usd', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      const price = Number(data?.dehub?.usd);
      if (Number.isFinite(price) && price > 0) return price;
    }
  } catch { /* fall through */ }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: adsCorsHeaders });

  try {
    const body = await req.json();
    const { txHash, quote } = body;
    const wallet = (req.headers.get('x-wallet-address') || '').toLowerCase();

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    if (['app-check', 'app-credit', 'notices'].includes(body.action)) return await appTopUp(req, supabase, body);

    // ---- quote mode --------------------------------------------------------
    // The client used to size a top-up off get-dhb-price, which pins DHB at
    // $0.001. Crediting happens at the live market price, so a $25 top-up
    // quoted at the peg arrived here worth well under the $25 minimum and was
    // refused — after the DHB had already left the advertiser's wallet. The
    // quote and the credit have to come from one number, so they come from
    // here.
    if (quote === true) {
      const price = await getDhbPriceUsd();
      if (!price) return jsonResponse({ error: 'Token price unavailable, try again shortly' }, 503);
      const { data: cfg } = await supabase.from('ad_config').select('value').eq('key', 'min_topup_usd').maybeSingle();
      return jsonResponse({
        ok: true,
        dhbPriceUsd: price,
        minTopupUsd: Number(cfg?.value ?? 25),
        treasury: TREASURY,
      });
    }

    if (!wallet || !/^0x[a-f0-9]{40}$/.test(wallet)) {
      return jsonResponse({ error: 'wallet address required' }, 400);
    }
    if (!txHash || typeof txHash !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return jsonResponse({ error: 'valid txHash required' }, 400);
    }

    const alchemyKey = Deno.env.get('ALCHEMY_API_KEY');
    if (!alchemyKey) return jsonResponse({ error: 'Alchemy not configured' }, 500);

    const baseRpc = `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`;
    const bnbRpc = `https://bnb-mainnet.g.alchemy.com/v2/${alchemyKey}`;

    // Find the claimed tx among this wallet's DHB transfers to the treasury.
    const [baseTransfers, bnbTransfers] = await Promise.all([
      fetchTransfers(baseRpc, wallet, DHB_BASE),
      fetchTransfers(bnbRpc, wallet, DHB_BNB),
    ]);

    const wanted = txHash.toLowerCase();
    let match: AlchemyTransfer | undefined;
    let chain: 'Base' | 'BNB' | undefined;
    match = baseTransfers.find((t) => t.hash.toLowerCase() === wanted);
    if (match) chain = 'Base';
    if (!match) {
      match = bnbTransfers.find((t) => t.hash.toLowerCase() === wanted);
      if (match) chain = 'BNB';
    }

    if (!match || !chain) {
      return jsonResponse({ error: 'Transfer not found on-chain (from your wallet to the ads treasury). If you just sent it, wait a few seconds and retry.' }, 404);
    }

    const dhbAmount = Number(match.value);
    if (!Number.isFinite(dhbAmount) || dhbAmount <= 0) {
      return jsonResponse({ error: 'Invalid transfer amount' }, 400);
    }

    // Reject anything outside the claim window. A missing timestamp counts as
    // unclaimable rather than fresh, so a provider that stops returning
    // metadata fails closed instead of opening the whole history.
    const minedAt = match.metadata?.blockTimestamp ? Date.parse(match.metadata.blockTimestamp) : NaN;
    if (!Number.isFinite(minedAt)) {
      return jsonResponse({ error: 'Could not establish when that transfer was mined.' }, 400);
    }
    if (Date.now() - minedAt > CLAIM_WINDOW_MS) {
      return jsonResponse({ error: 'That transfer is too old to claim. Send a new one.' }, 400);
    }

    const price = await getDhbPriceUsd();
    if (!price) return jsonResponse({ error: 'Token price unavailable, try again shortly' }, 503);

    const usdValue = Math.round(dhbAmount * price * 1e6) / 1e6;

    // Minimum top-up guard (config-driven).
    const { data: cfg } = await supabase.from('ad_config').select('value').eq('key', 'min_topup_usd').maybeSingle();
    const minTopup = Number(cfg?.value ?? 25);
    if (usdValue < minTopup) {
      return jsonResponse({ error: `Minimum top-up is $${minTopup} (this transfer is worth ~$${usdValue.toFixed(2)})` }, 400);
    }

    const { data: newBalance, error } = await supabase.rpc('ads_topup_credit', {
      p_wallet: wallet,
      p_tx_hash: match.hash,
      p_chain: chain,
      p_dhb: dhbAmount,
      p_price: price,
      p_usd: usdValue,
    });

    if (error) {
      if (String(error.message || '').includes('TX_ALREADY_CREDITED')) {
        return jsonResponse({ error: 'This transaction was already credited' }, 409);
      }
      throw error;
    }

    console.log(`[ads-topup] ${wallet} +$${usdValue} (${dhbAmount} DHB @ $${price}, ${chain}, ${match.hash})`);
    return jsonResponse({
      ok: true,
      chain,
      dhbAmount,
      dhbPriceUsd: price,
      usdCredited: usdValue,
      balanceUsd: Number(newBalance),
    });
  } catch (err) {
    console.error('[ads-topup] error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'topup failed' }, 500);
  }
});
