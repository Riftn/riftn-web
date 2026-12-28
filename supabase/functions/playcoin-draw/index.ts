// PlayCoin "Draw it for me": four coin pictures from the coin's name plus an
// optional style line. The maker picks one and riftn-backend stamps it into
// the coin rim (POST /api/games/playcoins with `picture`, or .../:symbol/look).
//
// Free for the maker, so the cost is held down here instead of by a charge:
// the cheapest image model at 512px (about half a cent per set of four), a
// signed-in wallet, and per-wallet, per-IP and whole-site daily caps. The
// pictures land under the caller's own folder, which is the only place the
// backend accepts a picked picture from.
import {
  checkRateLimit, handleCorsPreflight, jsonResponse, rateLimitByIp, requireDeHubAuth, serviceClient,
} from '../_shared/auth.ts';

const DAY = 24 * 60 * 60 * 1000;
const PER_WALLET = { limit: 6, windowMs: DAY };
const PER_IP = { limit: 12, windowMs: DAY };
const SITE_WIDE = { limit: 500, windowMs: DAY };
const BUCKET = 'creator-public-posters';
const FOLDER = 'playcoin-drafts';
const MODEL = 'fal-ai/z-image/turbo';

// The style line is free text, so keep it to what a coin picture needs.
const BLOCKED = /\b(nude|naked|nsfw|sex|porn|boob|breast|nipple|genital|penis|vagina|gore|blood|corpse|nazi|swastika|hitler|kkk|isis|beheading|loli|logo of|trademark)\w*/i;

const clean = (value: unknown, max: number) =>
  String(value ?? '').replace(/[\u0000-\u001f<>{}\[\]\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function promptFor(name: string, style: string) {
  return [
    `A single round collectible game coin, seen straight on, filling the frame, on a plain dark background.`,
    `The coin is themed on "${name}": its face shows one bold emblem that captures that idea.`,
    style ? `Style: ${style}.` : 'Style: shiny embossed metal, crisp details, rich colours.',
    'No letters, no words, no numbers, no watermark. Friendly, clean, high detail.',
  ].join(' ');
}

async function generate(prompt: string): Promise<string[]> {
  const key = Deno.env.get('FAL_KEY');
  if (!key) throw new Error('fal not configured');
  const res = await fetch(`https://fal.run/${MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      num_images: 4,
      image_size: { width: 512, height: 512 },
      enable_safety_checker: true,
      output_format: 'png',
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`fal ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json() as { images?: { url?: string }[]; has_nsfw_concepts?: boolean[] };
  const flagged = data.has_nsfw_concepts ?? [];
  return (data.images ?? []).filter((img, i) => img?.url && !flagged[i]).map((img) => img.url!);
}

async function store(wallet: string, url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > 4_000_000) return null;
    const bucket = serviceClient().storage.from(BUCKET);
    const path = `${FOLDER}/${wallet}/${crypto.randomUUID()}.png`;
    const { error } = await bucket.upload(path, bytes, { contentType: 'image/png', upsert: false });
    if (error) throw error;
    return bucket.getPublicUrl(path).data.publicUrl;
  } catch (error) {
    console.error('[playcoin-draw] store failed', error);
    return null;
  }
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== 'POST') return jsonResponse({ error: 'POST only' }, 405);

  const auth = await requireDeHubAuth(req);
  if (!auth.ok) return auth.response;

  let body: { name?: unknown; style?: unknown };
  try { body = await req.json(); } catch { body = {}; }
  const name = clean(body.name, 24);
  const style = clean(body.style, 80);
  if (name.length < 2) return jsonResponse({ error: 'Type a coin name first' }, 400);
  if (BLOCKED.test(name) || BLOCKED.test(style)) {
    return jsonResponse({ error: 'Try different words for this picture' }, 400);
  }

  const limited = await rateLimitByIp(req, 'playcoin-draw', PER_IP);
  if (limited) return jsonResponse({ error: 'That is all the pictures for today. Try again tomorrow.' }, 429);
  const db = serviceClient();
  const mine = await checkRateLimit(db, auth.wallet, 'playcoin-draw', PER_WALLET);
  if (!mine.allowed) return jsonResponse({ error: 'That is all the pictures for today. Try again tomorrow.', resetAt: mine.resetAt }, 429);
  const site = await checkRateLimit(db, 'site', 'playcoin-draw', SITE_WIDE);
  if (!site.allowed) return jsonResponse({ error: 'Drawing is busy today. Try again tomorrow.' }, 429);

  try {
    const drawn = await generate(promptFor(name, style));
    const pictures = (await Promise.all(drawn.map((url) => store(auth.wallet, url)))).filter(Boolean);
    if (!pictures.length) return jsonResponse({ error: 'Could not draw this one. Try other words.' }, 422);
    return jsonResponse({ pictures, left: mine.remaining });
  } catch (error) {
    console.error('[playcoin-draw]', error);
    return jsonResponse({ error: 'Could not draw right now. Try again in a minute.' }, 503);
  }
});
