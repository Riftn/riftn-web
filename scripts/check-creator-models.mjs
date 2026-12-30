#!/usr/bin/env node
/**
 * Asks the maker whether every model Creator can send a job to still exists.
 *
 *   npm run check:creator-models
 *
 * A maker can switch a model off without telling us, and then every job sent to
 * it fails. This reads the endpoints out of the edge functions and looks each
 * one up in fal's public catalogue: no key, no cost, nothing is generated.
 * Exits 1 when one is gone. Network trouble is reported but is not a failure,
 * and neither is a model that is paused already: that one is named when it
 * answers again, so it can come off the list in _shared/retired-models.ts.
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

/** Ids on the paused list, and the endpoints their catalogue entries name. */
const pausedTable = readFileSync(join(ROOT, '_shared/retired-models.ts'), 'utf8').match(/const PAUSED_MODELS[\s\S]*?\n\};/)?.[0] ?? '';
const pausedIds = [...pausedTable.matchAll(/^\s*'([^']+)':\s*\{/gm)].map(([, id]) => id);
const paused = new Map();

const endpoints = new Map();
for (const file of FILES) {
  const source = readFileSync(join(ROOT, file), 'utf8').replace(KIE_TABLE, '');
  for (const [, id] of source.matchAll(FIELD)) {
    if (!endpoints.has(id)) endpoints.set(id, file);
  }
  for (const model of pausedIds) {
    const entry = source.split(`id: '${model}'`)[1]?.split(/\n\s*\}\)?,/)[0] ?? '';
    for (const [, id] of entry.matchAll(FIELD)) paused.set(id, model);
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
const gone = found.gone.filter((id) => !paused.has(id));
for (const id of gone) console.error(`GONE ${id} (${endpoints.get(id)})`);
for (const model of new Set(paused.values())) {
  const back = [...paused].every(([id, owner]) => owner !== model || found.live.includes(id));
  console.log(back ? `BACK ${model} answers again: take it off PAUSED_MODELS.` : `Paused: ${model} is still down.`);
}
process.exitCode = gone.length ? 1 : 0;
