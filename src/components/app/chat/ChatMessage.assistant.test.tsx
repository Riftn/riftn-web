import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

it("draws @assistant's Public Chat lines as ordinary lines, so they take reactions and the menu", () => {
  const chat = read('src/components/app/chat/PublicChat.tsx');
  expect(chat).not.toContain('AssistantReplyCard');
  expect(chat).toContain('assistant={assistant}');
  // Nobody bans, tips or downvotes the assistant.
  expect(chat).toContain('onBan={!assistant');
  expect(chat).toMatch(/onTip=\{selectedRoomId === 'global' && !assistant/);
  expect(chat).toMatch(/onDownvote=\{selectedRoomId === 'global' && !assistant/);
});

it('gives the side chat the same menu and reactions on assistant lines', () => {
  const side = read('src/components/app/sidebar/SidebarChat.tsx');
  const row = side.slice(side.indexOf('data-assistant-row'), side.indexOf('Unreachable'));
  expect(row).toContain('onContextMenu={line ?');
  expect(row).toContain('<SidebarReactions');
  expect(row).toContain('<MessageMoreButton');
});
