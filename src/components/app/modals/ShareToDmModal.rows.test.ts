import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const SOURCE = readFileSync('src/components/app/modals/ShareToDmModal.tsx', 'utf8');

it('a row that only opens a chat is one button, and says its group kind only when it is not a group', () => {
  expect(SOURCE).toContain('aria-checked={onOpen ? undefined : picked}');
  expect(SOURCE).not.toContain('Open chat');
  expect(SOURCE).not.toContain('dm.shareKindGroup');
});
