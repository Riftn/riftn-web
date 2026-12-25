import { describe, expect, it } from 'vitest';
import { isNetworkError, rawErrorKind } from '@/lib/network-error';
import { RequestTimeoutError } from '@/lib/api/dehub/core';
import { friendlyToastText } from '@/lib/toast-i18n-interceptor';
import { refused } from '@/lib/chat-token-pay';

describe('error text', () => {
  it.each([
    'ThrottlerException: Too Many Requests',
    'Too Many Requests',
    '429 Too Many Requests',
    'Internal server error',
    'Bad Gateway',
    'Service Temporarily Unavailable',
    '504 Gateway Time-out',
    '<!DOCTYPE html><html><body>502</body></html>',
  ])('says the server is busy instead of "%s"', (text) => {
    expect(rawErrorKind(text)).toBe('busy');
    expect(friendlyToastText(text)).toBe('Riftn is busy right now. Try again in a moment.');
  });

  it.each([
    'Too many messages in a row. Try again in 20 seconds.',
    'You reached the daily limit of 5 posts.',
    'This username is taken',
  ])('keeps a reason the server explains itself: "%s"', (text) => {
    expect(rawErrorKind(text)).toBeNull();
    expect(friendlyToastText(text)).toBe(text);
  });

  it('knows a timeout in every language, and never shows milliseconds', () => {
    const err = new RequestTimeoutError('https://api.dehub.io/api/x', 20_000);
    expect(err.message).not.toMatch(/\d|ms/);
    expect(isNetworkError(err)).toBe(true);
    // The payment may have gone through, so its key is kept.
    expect(refused(err)).toBe(false);
  });
});
