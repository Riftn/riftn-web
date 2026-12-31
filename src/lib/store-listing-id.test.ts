import { expect, it } from 'vitest';
import { stableListingId } from './store-listing-id';

it('gives one product one listing id per store', async () => {
  const id = await stableListingId('store-1', 'print-shop:42');
  expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  expect(await stableListingId('store-1', 'print-shop:42')).toBe(id);
  expect(await stableListingId('store-2', 'print-shop:42')).not.toBe(id);
  expect(await stableListingId('store-1', 'print-shop:43')).not.toBe(id);
});
