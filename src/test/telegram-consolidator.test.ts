import { describe, expect, it } from 'vitest';
// @ts-expect-error plain browser module shared directly with the static dashboard
import { buildCsv, classifyError, groupReference, missingInviteeStatus, sourceList } from '../../public/bots/consolidator-core.js';
// Parse the browser-only modules too; their initializers run only in the page.
// @ts-expect-error no declarations for the static browser module
import '../../public/bots/consolidator-store.js';
// @ts-expect-error no declarations for the static browser module
import '../../public/bots/consolidator.js';

describe('Telegram group consolidator source parsing', () => {
  it('accepts only public source groups', () => {
    expect(groupReference('https://t.me/s/Public_Group', true)).toBe('@Public_Group');
    expect(groupReference('tg://resolve?domain=Public_Group', true)).toBe('@Public_Group');
    expect(sourceList('@one\nhttps://t.me/two')).toEqual(['@one', '@two']);
    expect(sourceList('@one\n')).toEqual(['@one']);
    expect(() => groupReference('https://t.me/+private', true)).toThrow();
    expect(() => groupReference('12345', true)).toThrow();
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
