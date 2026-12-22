import { describe, expect, it } from 'vitest';
import { describeMethods, maskPhone, realEmail, signUpTelegramId } from '../../supabase/functions/login-methods/methods';

const confirmed = '2026-12-22T00:00:00Z';
const link = { telegram_id: '88', username: 'ada' };

describe('ways to sign in', () => {
  it('never shows a made-up mailbox as an email', () => {
    for (const email of ['p34600111222@phone.dehub.internal', 'tg88@telegram.dehub.internal', 'x@anything.dehub.internal']) {
      expect(realEmail({ email, email_confirmed_at: confirmed })).toBeNull();
    }
    expect(realEmail({ email: 'ada@example.com' })).toBeNull();
    expect(realEmail({ email: 'Ada@Example.com', email_confirmed_at: confirmed })).toBe('ada@example.com');
  });

  it('masks what it shows', () => {
    expect(describeMethods({ email: 'ada@example.com', email_confirmed_at: confirmed, phone: '34600111340', phone_confirmed_at: confirmed }, link))
      .toEqual({ phone: '+34 ••• 340', email: 'ad***@example.com', telegram: { name: 'ada', removable: true } });
    expect(maskPhone('34600111340')).not.toContain('600111');
  });

  it('keeps the last way in', () => {
    // Opened with Telegram: that is the account's own door, linked row or not.
    const signUp = { email: 'tg88@telegram.dehub.internal', email_confirmed_at: confirmed };
    expect(signUpTelegramId(signUp)).toBe('88');
    expect(describeMethods(signUp, null).telegram).toEqual({ name: null, removable: false });
    expect(describeMethods({ email: 'k@passkey.dehub.internal', email_confirmed_at: confirmed }, link).telegram?.removable).toBe(false);
    // An unconfirmed number is not a way in.
    expect(describeMethods({ phone: '34600111340' }, link)).toMatchObject({ phone: null, telegram: { removable: false } });
  });
});
