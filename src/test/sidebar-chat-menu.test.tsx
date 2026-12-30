import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

/**
 * The docked Public chat builds its own message menu. A shared gift there
 * offered only Reply, and showed its raw [gift:id] mark instead of the card.
 */
const src = readFileSync(resolve(__dirname, '../components/app/sidebar/SidebarChat.tsx'), 'utf8');
const menu = src.slice(src.indexOf('const menuActions'), src.indexOf('const lineMenu'));

it('offers the full chat\'s message options', () => {
  for (const key of ['reply', 'edit', 'pin', 'copy', 'copy-link', 'forward', 'translate', 'downvote', 'delete', 'ban', 'unban']) {
    expect(menu).toContain(`key: '${key}'`);
  }
});

it('copies the words of a gift, not its mark', () => {
  expect(menu).toContain('lineWords(menuMsg.content)');
  expect(menu).toContain('writeText(words)');
});

it('draws a gift as its card', () => {
  expect(src).toContain('<GroupGiftCard compact id={groupGiftId(msg)!} communityId="global"');
});

it('can send a gift, like the full chat', () => {
  expect(src).toContain('data-group-gift-open');
  expect(src).toContain('send(line, GROUP_GIFT_MESSAGE_TYPE)');
});
