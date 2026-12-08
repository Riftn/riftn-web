import { describe, expect, it } from 'vitest';
import {
  MAX_BODY,
  TELEGRAM_LIMIT,
  UNSUBSCRIBE_SUFFIX,
  commandOf,
  composeMessage,
  deliveryCounts,
  describeUpdate,
  displayName,
  isReachable,
  parseBotToken,
  toEpoch,
} from '../../supabase/functions/telegram-broadcast/logic';

const ALICE = { id: 42, first_name: 'Alice', last_name: 'Nolan', username: 'alice' };
const GROUP = { id: -1001234567890, type: 'supergroup', title: 'Riftn traders', username: 'riftntraders' };
const PRIVATE = { id: 42, type: 'private' };

describe('parseBotToken', () => {
  it('accepts a BotFather token and keeps the bot id', () => {
    expect(parseBotToken('123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw')).toEqual({
      token: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw',
      botId: '123456789',
    });
  });

  it('trims the whitespace a pasted token arrives with', () => {
    expect(parseBotToken('  123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw\n')?.botId).toBe('123456789');
  });

  it.each(['', '   ', 'not-a-token', '123:short', 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw', null])(
    'rejects %j',
    (value) => {
      expect(parseBotToken(value as string)).toBeNull();
    },
  );
});

describe('composeMessage', () => {
  it('always ends with the way out', () => {
    expect(composeMessage('Ship it')).toBe('Ship it' + UNSUBSCRIBE_SUFFIX);
  });

  it('normalises windows newlines and trims the edges', () => {
    expect(composeMessage('\r\n  two\r\nlines  \r\n')).toBe('two\nlines' + UNSUBSCRIBE_SUFFIX);
  });

  it('keeps the whole message inside Telegram’s limit', () => {
    const text = composeMessage('a'.repeat(MAX_BODY + 500));
    expect(text.length).toBeLessThanOrEqual(TELEGRAM_LIMIT);
    expect(text.endsWith(UNSUBSCRIBE_SUFFIX)).toBe(true);
    expect(text).toContain('…');
  });

  it('leaves a message that exactly fits untouched', () => {
    const body = 'b'.repeat(MAX_BODY);
    expect(composeMessage(body)).toBe(body + UNSUBSCRIBE_SUFFIX);
  });
});

describe('commandOf', () => {
  it('reads a plain command', () => {
    expect(commandOf('/start')).toEqual({ command: 'start', payload: '' });
  });

  it('ignores the bot name a group appends', () => {
    expect(commandOf('/stop@RiftnBroadcastBot')).toEqual({ command: 'stop', payload: '' });
  });

  it('is case-insensitive and keeps the deep-link payload', () => {
    expect(commandOf('/START group42')).toEqual({ command: 'start', payload: 'group42' });
  });

  it.each(['hello', '', '   ', 'not/a/command', '/'])('is not a command: %j', (text) => {
    expect(commandOf(text)).toBeNull();
  });
});

describe('describeUpdate', () => {
  it('reads a private /start as a command', () => {
    const event = describeUpdate({ message: { chat: PRIVATE, from: ALICE, text: '/start' } });
    expect(event).toMatchObject({ kind: 'command', command: 'start', user: ALICE });
  });

  it('ignores private chatter that is not a command', () => {
    expect(describeUpdate({ message: { chat: PRIVATE, from: ALICE, text: 'hey' } })).toEqual({ kind: 'ignore' });
  });

  it('treats a group message as a member sighting', () => {
    expect(describeUpdate({ message: { chat: GROUP, from: ALICE, text: 'gm' } })).toEqual({
      kind: 'group-message',
      user: ALICE,
      chat: GROUP,
    });
  });

  it('ignores other bots, so a bot never records itself', () => {
    const bot = { id: 7, is_bot: true, first_name: 'SomeBot' };
    expect(describeUpdate({ message: { chat: GROUP, from: bot, text: 'gm' } })).toEqual({ kind: 'ignore' });
  });

  it('ignores channel posts and edits', () => {
    expect(describeUpdate({ edited_message: { chat: GROUP, from: ALICE, text: 'edited' } })).toEqual({ kind: 'ignore' });
    expect(describeUpdate({ channel_post: { chat: { id: -1, type: 'channel' }, from: ALICE } })).toEqual({
      kind: 'ignore',
    });
  });

  it('reads the bot being added to a group', () => {
    expect(
      describeUpdate({
        my_chat_member: {
          chat: GROUP,
          old_chat_member: { status: 'left' },
          new_chat_member: { status: 'administrator' },
        },
      }),
    ).toEqual({ kind: 'bot-added', chat: GROUP, admin: true });
  });

  it('reads the bot being removed from a group', () => {
    expect(
      describeUpdate({
        my_chat_member: {
          chat: GROUP,
          old_chat_member: { status: 'member' },
          new_chat_member: { status: 'kicked' },
        },
      }),
    ).toEqual({ kind: 'bot-removed', chatId: GROUP.id });
  });

  it('ignores a promotion that does not change membership', () => {
    expect(
      describeUpdate({
        my_chat_member: {
          chat: GROUP,
          old_chat_member: { status: 'member' },
          new_chat_member: { status: 'administrator' },
        },
      }),
    ).toEqual({ kind: 'ignore' });
  });

  it('reads somebody joining a group the bot watches', () => {
    expect(
      describeUpdate({
        chat_member: {
          chat: GROUP,
          old_chat_member: { status: 'left' },
          new_chat_member: { status: 'member', user: ALICE },
        },
      }),
    ).toEqual({ kind: 'member-joined', user: ALICE, chat: GROUP });
  });

  it('counts a restricted member who is still in the group', () => {
    expect(
      describeUpdate({
        chat_member: {
          chat: GROUP,
          old_chat_member: { status: 'left' },
          new_chat_member: { status: 'restricted', is_member: true, user: ALICE },
        },
      }).kind,
    ).toBe('member-joined');
  });

  it('does not treat a leave as an event', () => {
    expect(
      describeUpdate({
        chat_member: {
          chat: GROUP,
          old_chat_member: { status: 'member' },
          new_chat_member: { status: 'left', user: ALICE },
        },
      }),
    ).toEqual({ kind: 'ignore' });
  });

  it('survives an update it has never seen', () => {
    expect(describeUpdate(undefined)).toEqual({ kind: 'ignore' });
    expect(describeUpdate({})).toEqual({ kind: 'ignore' });
    expect(describeUpdate({ poll: { id: '1' } })).toEqual({ kind: 'ignore' });
  });
});

describe('displayName', () => {
  it('prefers the name Telegram gave us', () => {
    expect(displayName({ first_name: 'Alice', last_name: 'Nolan', username: 'alice', tg_user_id: 42 })).toBe(
      'Alice Nolan',
    );
  });

  it('falls back to the handle, then the id', () => {
    expect(displayName({ username: 'alice', tg_user_id: 42 })).toBe('@alice');
    expect(displayName({ tg_user_id: 42 })).toBe('42');
    expect(displayName({})).toBe('Unknown');
  });
});

describe('isReachable', () => {
  it('is the exact rule the sender uses', () => {
    expect(isReachable({ state: 'active', started_at: '2026-12-08T10:00:00Z' })).toBe(true);
    expect(isReachable({ state: 'active', started_at: null })).toBe(false);
    expect(isReachable({ state: 'stopped', started_at: '2026-12-08T10:00:00Z' })).toBe(false);
    expect(isReachable({})).toBe(false);
  });
});

describe('deliveryCounts', () => {
  it('collapses rows into the numbers the dashboard prints', () => {
    expect(deliveryCounts([{ status: 'sent' }, { status: 'sent' }, { status: 'blocked' }])).toEqual({
      sent: 2,
      blocked: 1,
    });
    expect(deliveryCounts([])).toEqual({});
  });
});

describe('toEpoch', () => {
  it('gives the page epoch seconds, which is what its formatter takes', () => {
    expect(toEpoch('2026-12-08T10:00:00.000Z')).toBe(1796724000);
    expect(toEpoch(null)).toBeNull();
    expect(toEpoch('not a date')).toBeNull();
  });
});
