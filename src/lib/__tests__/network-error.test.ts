import { describe, expect, it } from 'vitest';
import { isNetworkError, rawErrorKind } from '@/lib/network-error';
import { RequestTimeoutError } from '@/lib/api/dehub/core';
import { friendlyToastText } from '@/lib/toast-i18n-interceptor';
import { refused } from '@/lib/chat-token-pay';
import { errorLine } from '@/lib/error-line';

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

  it('never prints what the functions client says when it did not read the answer', () => {
    const raw = new Error('Edge Function returned a non-2xx status code');
    expect(errorLine(raw)).toBe('Something went wrong');
    expect(errorLine(raw, 'Could not get the price.')).toBe('Could not get the price.');
    expect(errorLine(new Error('Failed to send a request to the Edge Function'))).toBe('Check your connection and try again.');
    expect(errorLine(new Error('This listing is sold out'), 'x')).toBe('This listing is sold out');
    expect(errorLine(null, 'x')).toBe('x');
  });
});
