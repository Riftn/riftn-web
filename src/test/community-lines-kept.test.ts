import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const chat = readFileSync('src/components/app/communities/CommunityChat.tsx', 'utf8');
const row = chat.slice(chat.indexOf('const row = keepRow('), chat.indexOf('if (unreadAnchor?.id !== msg.id'));

// A kept line is not drawn again when a handler changes, so one it held on to
// would react, answer or delete with an old list of messages.
it('a community chat line looks its handlers up when it is tapped', () => {
  expect(row.length).toBeGreaterThan(1000);
  const names = chat.match(/const actions = \{([^}]*)\}/)![1].split(',').map((name) => name.trim()).filter(Boolean);
  expect(names).toContain('handleReact');
  for (const name of names) {
    const held = row.match(new RegExp(`(?<![.\\w])${name}\\b(?!:)`, 'g')) ?? [];
    expect({ name, held }).toEqual({ name, held: [] });
  }
});

it('a community chat line is drawn again when anything it shows changes', () => {
  const from = chat.slice(chat.indexOf('const from = ['), chat.indexOf('const row = keepRow('));
  for (const read of ['canPinMessages', 'canRestrictMembers', 'canChoose', 'isMember', 'isAuthenticated', 'walletAddress', 'buyBotHidden', 'pinPendingId', 'editingId', 'highlight', 'i18n']) {
    expect(row).toContain(read);
    expect(from).toContain(read);
  }
});
