import { describe, expect, it } from 'vitest';
import { cleanFilePrice, MAX_FILE_PRICE, postFileKey } from './post-files';

describe('cleanFilePrice', () => {
  it('keeps whole tokens and reads empty or zero as free', () => {
    expect(cleanFilePrice('25')).toBe('25');
    expect(cleanFilePrice('1,250 ')).toBe('1250');
    expect(cleanFilePrice('0')).toBe('');
    expect(cleanFilePrice('007')).toBe('7');
    expect(cleanFilePrice('abc')).toBe('');
  });
  it('stops at the ceiling', () => {
    expect(cleanFilePrice('9999999')).toBe(String(MAX_FILE_PRICE));
  });
});

it('keeps what one account owns apart from the next', () => {
  expect(postFileKey('9', '0xAB')).toEqual(postFileKey('9', '0xab'));
  expect(postFileKey('9', '0xab')).not.toEqual(postFileKey('9', null));
});
