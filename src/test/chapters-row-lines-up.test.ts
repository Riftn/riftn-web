import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

it('keeps chapter cards on one line whatever the length of their titles', () => {
  expect(read('src/components/app/post-stage/WatchChapters.tsx')).toMatch(/className="[^"]*\bitems-start\b[^"]*overflow-x-auto/);
});

it.each(['BulkSell', 'BuyFraction', 'MakeOffer', 'WholeSale'])('%s can scroll on a small phone', (name) => {
  expect(read(`src/components/app/fractions/${name}Drawer.tsx`)).toContain('<DrawerContent scrollable column');
});
