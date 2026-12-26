import { describe, expect, it } from 'vitest';
import { buildCsv, classifyError, groupReference, isSupergroup, missingInviteeStatus, sourceList } from '../../public/bots/consolidator-core.js';
// Parse the browser-only modules too; their initializers run only in the page.
import '../../public/bots/consolidator-store.js';
import '../../public/bots/consolidator.js';

describe('Telegram group consolidator source parsing', () => {
  it('accepts only public source groups', () => {
    expect(groupReference('https://t.me/s/Public_Group', true)).toBe('@Public_Group');
    expect(groupReference('tg://resolve?domain=Public_Group', true)).toBe('@Public_Group');
    expect(sourceList('@group_one\nhttps://t.me/group_two')).toEqual(['@group_one', '@group_two']);
    expect(sourceList('@group_one\n')).toEqual(['@group_one']);
    expect(() => groupReference('https://t.me/+private', true)).toThrow();
    expect(() => groupReference('12345', true)).toThrow();
  });
});

describe('Telegram supergroup validation', () => {
  it('accepts supergroups without requiring the megagroup flag', () => {
    class Channel {
      broadcast?: boolean;
      gigagroup?: boolean;
    }
    class Chat {}
    const Api = { Channel };
    const destination = new Channel();
    expect(isSupergroup(destination, Api)).toBe(true);
    destination.broadcast = false;
    expect(isSupergroup(destination, Api)).toBe(true);
    destination.gigagroup = true;
    expect(isSupergroup(destination, Api)).toBe(true);
    destination.broadcast = true;
    expect(isSupergroup(destination, Api)).toBe(false);
    expect(isSupergroup(new Chat(), Api)).toBe(false);
  });
});

describe('Telegram direct-invite outcomes', () => {
  it('separates privacy, existing members and account-wide failures', () => {
    expect(classifyError({ errorMessage: 'USER_PRIVACY_RESTRICTED' }).status).toBe('privacy_restricted');
    expect(classifyError({ errorMessage: 'USER_ALREADY_PARTICIPANT' }).status).toBe('already_member');
    expect(classifyError({ errorMessage: 'CHANNELS_TOO_MUCH' })).toMatchObject({ status: 'pending', destinationError: true });
    expect(classifyError({ errorMessage: 'FLOOD_PREMIUM_WAIT_123', seconds: 123 })).toMatchObject({ status: 'pending', waitSeconds: 123, stop: true });
    expect(classifyError({ errorMessage: 'SESSION_TOO_FRESH_456', seconds: 456 }).waitSeconds).toBe(456);
    expect(classifyError({ errorMessage: 'PEER_FLOOD' }).waitSeconds).toBe(86400);
    expect(classifyError({ errorMessage: 'USER_BANNED_IN_CHANNEL' })).toMatchObject({ status: 'kicked', stop: false });
    expect(classifyError(new Error('WebSocket disconnected'))).toMatchObject({ status: 'pending', stop: true });
  });

  it('reads missing invitee flags instead of counting an invite as added', () => {
    const result: any = { missingInvitees: [{ userId: 10, premiumWouldAllowInvite: true, premiumRequiredForPm: false }] };
    expect(missingInviteeStatus(result, 10)).toBe('premium_required');
    expect(missingInviteeStatus(result, 11)).toBeNull();
    result.missingInvitees[0].premiumWouldAllowInvite = false;
    expect(missingInviteeStatus(result, 10)).toBe('privacy_restricted');
  });
});

describe('member outcome CSV', () => {
  it('keeps Telegram-controlled formulas literal', () => {
    const csv = buildCsv([{
      userId: '10', username: '@example', displayName: '=2+2', sources: ['@source'],
      status: 'added', attempts: 1, lastError: null,
    }]);
    expect(csv).toContain("'=2+2");
    expect(csv).toContain("'@source");
    expect(csv).toContain('"10"');
  });
});
