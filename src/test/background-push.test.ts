// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

const worker = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

async function deliver(payload: Record<string, string>) {
  const handlers = new Map();
  const showNotification = vi.fn();
  const self = {
    addEventListener: handlers.set.bind(handlers),
    registration: { showNotification },
    clients: { matchAll: async () => [] },
  };
  runInNewContext(worker, { self });
  await new Promise<void>(resolve => {
    handlers.get('push')({ data: { json: () => payload }, waitUntil: resolve });
  });
  expect(showNotification).toHaveBeenCalledTimes(1);
  return showNotification.mock.calls[0];
}

it('formats a legacy sale with all tabs closed and keeps the click target and tag', async () => {
  const payload = {
    title: 'DHB', body: 'DHB bought fractions for 1,250.50 $DHB',
    tag: 'fraction_sold:42', url: '/app/notifications?trade=42',
  };
  const [title, options] = await deliver(payload);
  expect(title).toBe(payload.title);
  expect(options).toMatchObject({
    body: 'DHB bought fractions for 1,250.50 tokens', tag: payload.tag, data: { url: payload.url },
  });
});

it('recognizes a typed purchase and preserves other currencies', async () => {
  const [, options] = await deliver({ type: 'fraction_purchased', body: 'Paid 12 DHB and 2 USDC' });
  expect(options.body).toBe('Paid 12 tokens and 2 USDC');
});

it('leaves unclassified and unrelated messages alone', async () => {
  const body = 'Sold for 20 DHB';
  for (const payload of [{ body }, { body, tag: 'fraction_soldier' }, { body, type: 'new_message', tag: 'fraction_sold' }]) {
    const [, options] = await deliver(payload);
    expect(options.body).toBe(body);
  }
});
