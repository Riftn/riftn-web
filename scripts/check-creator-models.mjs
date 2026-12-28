#!/usr/bin/env node
/**
 * Asks the maker whether every model Creator can send a job to still exists.
 *
 *   npm run check:creator-models
 *
 * A maker can switch a model off without telling us, and then every job sent to
 * it fails. This reads the endpoints out of the edge functions and looks each
 * one up in fal's public catalogue: no key, no cost, nothing is generated.
 * Exits 1 when one is gone. Network trouble is reported but is not a failure.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../supabase/functions/', import.meta.url).pathname;
const FILES = [
  ...readdirSync(join(ROOT, '_shared')).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => join('_shared', f)),
  ...['generate-image', 'generate-video', 'generate-3d', 'fal-ai-tools'].map((f) => join(f, 'index.ts')),
];
/** The fields that hold an endpoint, in every catalogue shape the functions use. */
const FIELD = /\b(?:text|edit|appId|fal\w*Model)\s*:\s*['"]([a-z0-9][\w.-]*(?:\/[\w.-]+)+)['"]/g;

/** kie.ai's own table: other names, and every job it turns down goes to fal anyway. */
const KIE_TABLE = /const KIE_IMAGE_MODELS[\s\S]*?\n\};/;

const endpoints = new Map();
for (const file of FILES) {
  const source = readFileSync(join(ROOT, file), 'utf8').replace(KIE_TABLE, '');
  for (const [, id] of source.matchAll(FIELD)) {
    if (!endpoints.has(id)) endpoints.set(id, file);
  }
}

async function lookUp(id) {
  const url = `https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=${encodeURIComponent(id)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (response.ok) return 'live';
      if (response.status === 404) return 'gone';
    } catch { /* try again */ }
  }
  return 'unknown';
}

const queue = [...endpoints.keys()];
const found = { live: [], gone: [], unknown: [] };
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let id = queue.shift(); id; id = queue.shift()) found[await lookUp(id)].push(id);
}));

console.log(`${found.live.length} of ${endpoints.size} endpoints answer.`);
for (const id of found.unknown) console.warn(`Could not check ${id} (${endpoints.get(id)})`);
for (const id of found.gone) console.error(`GONE ${id} (${endpoints.get(id)})`);
process.exitCode = found.gone.length ? 1 : 0;
