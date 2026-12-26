/**
 * admin-suggest-categories
 * ========================
 * The "Suggest" button in the admin hub's video editor: reads one post's title,
 * description and image and returns categories to offer. Nothing is saved here.
 *
 * POST { title?, description?, imageUrl?, availableCategories, maxCategories?, minConfidence? }
 *   → { categories, confidence, reasoning, model }
 *
 * Same classifier as the automatic pass. Free models first, then Riftn's own
 * OpenAI account, because someone is waiting on the answer. Callers are
 * checked against api.dehub.io /api/admin/me.
 */

import { AdminAuthError, requirePanelAdmin } from '../_shared/admin-auth.ts';
import { CategorizationUnavailable, classify } from '../_shared/categorize.ts';
import { adsCorsHeaders, jsonResponse } from '../_shared/povr.ts';

declare const Deno: { serve(handler: (req: Request) => Promise<Response>): unknown };

const MAX_CATEGORIES_SHOWN = 1000;
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

export async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: adsCorsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  try {
    await requirePanelAdmin(req, ['SUPER_ADMIN', 'ADMIN', 'MODERATOR']);
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const availableCategories = (Array.isArray(body.availableCategories) ? body.availableCategories : [])
      .filter((c): c is string => typeof c === 'string' && c.trim().length > 0 && c.length <= 100)
      .slice(0, MAX_CATEGORIES_SHOWN);
    if (!availableCategories.length) return jsonResponse({ error: 'availableCategories required' }, 400);
    const imageUrl = text(body.imageUrl, 2000);

    const result = await classify({
      title: text(body.title, 500),
      description: text(body.description, 5000),
      imageUrl: /^https:\/\//i.test(imageUrl) ? imageUrl : null,
      availableCategories,
      maxCategories: number(body.maxCategories),
      minConfidence: number(body.minConfidence),
      paidFallback: true,
    });
    return jsonResponse({
      categories: result.categories,
      confidence: result.confidence,
      reasoning: result.reasoning,
      model: result.model,
    });
  } catch (error) {
    if (error instanceof AdminAuthError) return jsonResponse({ error: error.message }, error.status);
    if (error instanceof CategorizationUnavailable) {
      return jsonResponse({ error: 'The AI models are busy right now. Try again in a moment.' }, 503);
    }
    console.error('admin-suggest-categories failed', error);
    return jsonResponse({ error: 'Could not suggest categories.' }, 500);
  }
}

Deno.serve(handle);
