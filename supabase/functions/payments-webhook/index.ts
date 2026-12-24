import { createClient } from "npm:@supabase/supabase-js@2";
import { type StripeEnv, createStripeClient, verifyWebhook } from "../_shared/stripe.ts";
import { AI_PLANS, invoicePlanMetadata, planGrantDhb } from "../_shared/ai-plans.ts";
import { isAllowanceCovered, XL_PRICE_ID } from "../_shared/subscription-rules.ts";
import { reportInvoiceToPlay, reportRefundToPlay } from "./play-report.ts";

function createSupabaseAdmin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}
type SupabaseAdminClient = ReturnType<typeof createSupabaseAdmin>;
let _supabase: SupabaseAdminClient | null = null;
function getSupabase(): SupabaseAdminClient {
  if (!_supabase) {
    _supabase = createSupabaseAdmin();
  }
  return _supabase;
}

function resolvePriceId(item: any): string {
  return (
    item?.price?.lookup_key ||
    item?.price?.metadata?.lovable_external_id ||
    item?.price?.id
  );
}

function resolveProductId(item: any): string {
  const product = item?.price?.product;
  return typeof product === "string" ? product : product?.id ?? "";
}

function isoFromUnix(seconds: number | null | undefined): string | null {
  return seconds ? new Date(seconds * 1000).toISOString() : null;
}

/**
 * Write a subscription's current state.
 *
 * Stripe does not promise event order: "updated" (active) can land before
 * "created" (incomplete), and the older snapshot would then overwrite the paid
 * one. So the event only says which subscription moved, and the state written
 * is read back from Stripe. A failed write throws, so Stripe sends it again.
 */
async function syncSubscription(event: any, env: StripeEnv) {
  const subscription: any = await createStripeClient(env).subscriptions.retrieve(event.id);
  const item = subscription.items?.data?.[0];
  const priceId = resolvePriceId(item);
  const state = {
    status: subscription.status,
    product_id: resolveProductId(item),
    price_id: priceId,
    current_period_start: isoFromUnix(
      item?.current_period_start ?? subscription.current_period_start,
    ),
    current_period_end: isoFromUnix(
      item?.current_period_end ?? subscription.current_period_end,
    ),
    cancel_at_period_end: subscription.cancel_at_period_end ?? false,
    updated_at: new Date().toISOString(),
  };

  const walletAddress = (
    subscription.metadata?.walletAddress ||
    subscription.metadata?.userId ||
    ""
  ).toLowerCase();
  const table = getSupabase().from("premium_subscriptions");
  const { error } = walletAddress
    ? await table.upsert(
      {
        ...state,
        wallet_address: walletAddress,
        stripe_subscription_id: subscription.id,
        stripe_customer_id:
          typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer?.id,
        environment: env,
      },
      { onConflict: "stripe_subscription_id" },
    )
    : await table
      .update(state)
      .eq("stripe_subscription_id", subscription.id)
      .eq("environment", env);
  if (error) throw new Error(`Could not save ${subscription.id}: ${error.message}`);
  if (!walletAddress) console.error("No wallet in subscription metadata", subscription.id);

  // First 50 active Extra Large subscribers hold a cashback slot.
  const isActive = ["active", "trialing", "past_due"].includes(subscription.status);
  if (walletAddress && priceId === XL_PRICE_ID && isActive) {
    const { data: claimed, error: claimError } = await getSupabase().rpc(
      "claim_xl_cashback_slot",
      { p_subscription_id: subscription.id, p_xl_price_id: priceId },
    );
    if (claimError) console.error("claim_xl_cashback_slot error", claimError);
    else console.log("XL cashback slot claimed:", claimed, subscription.id);
  }
}

/**
 * Ask the backend to deliver this invoice's DHB to the subscriber's wallet.
 *
 * This is now the only way a plan allowance is settled, so the return value
 * is a report rather than a routing decision: true when the tokens are on
 * their way, false when nobody took the job and the subscriber is owed.
 *
 * The backend says `granted` when it credited the balance and
 * `already_recorded` when a previous delivery for this invoice exists; both
 * mean the tokens are covered, which is what makes Stripe's webhook
 * redeliveries safe. Anything else — the feature switched off, a missing secret, a non-2xx, an
 * unreachable host — means they are not.
 */
async function deliverPlanTokens(args: {
  wallet: string;
  dhb: number;
  invoiceId: string;
  priceId: string;
  seats: number;
  env: StripeEnv;
}): Promise<boolean> {
  // Test-mode invoices never settle. There is no testnet DHB behind this path
  // — the backend sends on Base mainnet — so a sandbox subscription that
  // reached it would pay out real money against a card that was never charged.
  if (args.env !== "live") {
    console.log(`Sandbox invoice ${args.invoiceId}: no tokens delivered.`);
    return false;
  }

  const secret = Deno.env.get("INTERNAL_SERVICE_SECRET");
  if (!secret) return false;

  const base = Deno.env.get("DEHUB_API_URL") ?? "https://api.dehub.io";

  try {
    const res = await fetch(`${base}/api/dpay/subscription-grant`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": secret,
      },
      body: JSON.stringify({
        invoiceId: args.invoiceId,
        walletAddress: args.wallet,
        amountDhb: args.dhb,
        // Pegged at $0.001 per DHB; the backend credits this dollar value.
        amountUsd: Math.round(args.dhb * 1000) / 1_000_000,
        priceId: args.priceId,
        seats: args.seats,
      }),
    });

    if (!res.ok) {
      console.error(
        `Token delivery declined for ${args.invoiceId}: HTTP ${res.status}`,
      );
      return false;
    }

    const body = await res.json().catch(() => ({}));
    const handled = isAllowanceCovered(body);
    if (!handled) {
      console.log(
        `Token delivery not taken for ${args.invoiceId} (${body?.reason ?? "unknown"})`,
      );
    }
    return handled;
  } catch (e) {
    console.error(
      `Token delivery unreachable for ${args.invoiceId}: ${e}`,
    );
    return false;
  }
}

/**
 * Grant the plan's monthly DHB allowance.
 *
 * Hung off invoice.paid rather than subscription.created so renewals grant too
 * — an allowance that only ever landed once would be a one-off, not a plan.
 * The invoice id is the idempotency key, so Stripe re-delivering a webhook (it
 * does) cannot pay the allowance twice.
 *
 * The allowance is settled one way only: real DHB sent to the subscriber's
 * wallet. There is no credit balance behind it any more.
 */
async function handleInvoicePaid(invoice: any, env: StripeEnv) {
  const line = invoice.lines?.data?.[0];
  let metadata = invoicePlanMetadata(invoice);
  const subscription = invoice.subscription || invoice.parent?.subscription_details?.subscription;
  const subscriptionId = typeof subscription === "string" ? subscription : subscription?.id;
  if (subscriptionId && !metadata.priceId) {
    const stored = await createStripeClient(env).subscriptions.retrieve(subscriptionId);
    metadata = { ...stored.metadata, ...metadata };
  }
  let priceId = resolvePriceId(line);
  // Current invoices carry a price ID rather than an expanded Price object.
  const stripePriceId = line?.pricing?.price_details?.price ||
    (typeof line?.price === "string" ? line.price : line?.price?.id);
  if ((!priceId || !AI_PLANS[priceId]) && typeof stripePriceId === "string") {
    const price = await createStripeClient(env).prices.retrieve(stripePriceId);
    priceId = price.lookup_key || price.metadata?.lovable_external_id || price.id;
  }
  priceId ||= metadata.priceId;
  const seats = Number(line?.quantity ?? 1);
  // A seat-change proration is not a second billing period's allowance.
  if (metadata.ai_plan_policy && !["subscription_create", "subscription_cycle"].includes(invoice.billing_reason)) {
    return;
  }
  const grantDhb = planGrantDhb(priceId, seats, metadata.ai_plan_policy);

  if (!grantDhb) {
    console.log("No AI allowance for price:", priceId);
    return;
  }

  let wallet: string | undefined =
    metadata.walletAddress;

  // Renewal invoices often carry no metadata, so fall back to the row the
  // subscription handlers already wrote.
  if (!wallet && subscriptionId) {
    const { data } = await getSupabase()
      .from("premium_subscriptions")
      .select("wallet_address")
      .eq("stripe_subscription_id", subscriptionId)
      .eq("environment", env)
      .maybeSingle();
    wallet = data?.wallet_address as string | undefined;
  }

  if (!wallet) {
    throw new Error(`No wallet for paid invoice ${invoice.id}`);
  }

  const deliveredAsTokens = await deliverPlanTokens({
    wallet: wallet.toLowerCase(),
    dhb: grantDhb,
    invoiceId: invoice.id,
    priceId,
    seats,
    env,
  });

  if (deliveredAsTokens) {
    console.log(
      `Delivered ${grantDhb} tokens to ${wallet} for ${priceId} (${invoice.id})`,
    );
    return;
  }

  // Sandbox invoices never settle, so there is nothing to try again.
  if (env !== "live") return;

  // The subscriber has paid and holds nothing. Failing the webhook makes Stripe
  // send the invoice again for the next three days; the invoice id keeps a
  // repeat from paying twice.
  throw new Error(
    `UNDELIVERED ALLOWANCE: ${grantDhb} DHB owed to ${wallet} for ${priceId} (invoice ${invoice.id}, sub ${subscriptionId ?? "unknown"}, env ${env}). Token delivery declined.`,
  );
}

async function handleWebhook(req: Request, env: StripeEnv) {
  const event = await verifyWebhook(req, env);

  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(event.data.object, env);
      break;
    case "invoice.paid":
      // Reporting never throws, so it goes first: a failed delivery below must
      // not hold back the report Google expects.
      await reportInvoiceToPlay(event.data.object, env);
      await handleInvoicePaid(event.data.object, env);
      break;
    case "charge.refunded":
      await reportRefundToPlay(event.data.object, env);
      break;
    default:
      console.log("Unhandled event:", event.type);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  const rawEnv = new URL(req.url).searchParams.get("env");
  if (rawEnv !== "sandbox" && rawEnv !== "live") {
    console.error("Webhook bad env:", rawEnv);
    return new Response(
      JSON.stringify({ received: true, ignored: "invalid env" }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
  try {
    await handleWebhook(req, rawEnv as StripeEnv);
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Webhook error:", e);
    return new Response("Webhook error", { status: 400 });
  }
});
