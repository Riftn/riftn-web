import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { blockedPrefixes, destinationBucket, isBlockedDestination, numberBlock, positiveIntEnv } from './sms-guard.ts';

Deno.test('the 2026-12-17 pumping numbers are refused, real sign-in countries are not', () => {
  const blocked = blockedPrefixes();
  assertEquals(isBlockedDestination('+2347020401669', blocked), true);
  assertEquals(isBlockedDestination('+998500994648', blocked), true);
  assertEquals(isBlockedDestination('+34659265340', blocked), false);
  assertEquals(isBlockedDestination('+905321112233', blocked), false);
  assertEquals(isBlockedDestination('+14155552671', blocked), false);
});

Deno.test('block list can be extended and lifted from env values', () => {
  assertEquals(isBlockedDestination('+201063784093', blockedPrefixes('20')), true);
  assertEquals(isBlockedDestination('+2347020401669', blockedPrefixes(null, '+234')), false);
  assertEquals(blockedPrefixes('abc, ,12345').includes('abc'), false);
});

Deno.test('consecutive numbers share one number block', () => {
  assertEquals(numberBlock('+2347020401669'), numberBlock('+2347020401724'));
  assertEquals(numberBlock('+2347020401669') === numberBlock('+2347020402669'), false);
  assertEquals(destinationBucket('+34659265340'), '+346');
});

Deno.test('env caps fall back on junk', () => {
  assertEquals(positiveIntEnv(undefined, 60), 60);
  assertEquals(positiveIntEnv('0', 60), 60);
  assertEquals(positiveIntEnv('25', 60), 25);
});
