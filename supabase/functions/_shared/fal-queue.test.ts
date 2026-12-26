import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { falQueueUrls, readFalQueue } from './fal-queue.ts';

const urls = falQueueUrls('tripo3d/tripo/v2.5/image-to-3d', 'abc');
const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });

function fal(status: unknown, result?: unknown, code = 200) {
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    return url.endsWith('/status') ? new Response(JSON.stringify(status)) : new Response(typeof result === 'string' ? result : JSON.stringify(result), { status: code });
  }) as typeof fetch;
  return asked;
}

test('polls the app root, not the endpoint path', () => {
  assert.equal(urls.statusUrl, 'https://queue.fal.run/tripo3d/tripo/requests/abc/status');
});

test('a waiting request is not asked for its result', async () => {
  const asked = fal({ status: 'IN_PROGRESS' });
  assert.deepEqual(await readFalQueue('k', urls), { status: 'processing' });
  assert.equal(asked.length, 1);
});

test('a finished request hands over its result', async () => {
  fal({ status: 'COMPLETED' }, { model_mesh: { url: 'https://x/m.glb' } });
  assert.deepEqual(await readFalQueue('k', urls), { status: 'succeeded', result: { model_mesh: { url: 'https://x/m.glb' } } });
});

test('a refused request settles as failed, with a reason a person can use', async () => {
  fal({ status: 'COMPLETED', error: 'Unprocessable Entity' }, { detail: [{ loc: ['body', 'image_url'], msg: 'Unsupported image format', type: 'unsupported_image_format' }] }, 422);
  const read = await readFalQueue('k', urls);
  assert.equal(read.status, 'failed');
  if (read.status !== 'failed') return;
  assert.equal(read.reason, 'picture-unreadable');
  assert.match(read.error, /JPG or PNG/);
  assert.deepEqual(read.providerError, { type: 'unsupported_image_format', message: 'Unsupported image format' });
});

test('a refusal is read from the answer even when the status keeps quiet', async () => {
  fal({ status: 'COMPLETED' }, { detail: 'Nope' }, 422);
  const read = await readFalQueue('k', urls);
  assert.equal(read.status === 'failed' && read.reason, 'refused');
});

test("a provider's own crash settles too, once fal says the request failed", async () => {
  fal({ status: 'COMPLETED', error: 'Runner error', error_type: 'runner_server_error' }, 'oops', 500);
  const read = await readFalQueue('k', urls);
  assert.deepEqual(read.status === 'failed' && read.providerError, { type: 'runner_server_error', message: 'Runner error' });
});

test('a bad moment is asked about again, never refunded', async () => {
  fal({ status: 'COMPLETED' }, 'bad gateway', 502);
  await assert.rejects(readFalQueue('k', urls), /502/);
});
