import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = (file: string) => readFileSync(`src/components/app/${file}`, 'utf8');

// A sheet that opens another sheet steps aside for it, so there is never a
// drawer on top of a drawer, and comes back when the second one closes.
describe('one sheet at a time', () => {
  it.each([
    ['events/EventDetailDrawer.tsx', 'open && !showEditDrawer && !attendeesType && !showShareDrawer'],
    ['fractions/WholeSaleDrawer.tsx', 'open && !sendOpen'],
    ['accounts/BuyAccountDrawer.tsx', 'open && !shareOpen'],
    ['usernames/BuyUsernameDrawer.tsx', 'open && !shareOpen'],
    ['stores/ListingDetailDrawer.tsx', 'open && !shareOpen'],
    ['chat/ScheduledMessages.tsx', 'open && !moving'],
  ])('%s hides while its second sheet is up', (file, condition) => {
    expect(app(file)).toContain(`open={${condition}}`);
  });
});
