import { describe, expect, it } from 'vitest';
import { ownerFromDesoLogin } from './deso-identity';
const key = 'BC' + '1'.repeat(53);
const opaque = { accessLevel: 2, encryptedSeedHex: 'example-ciphertext', accessLevelHmac: 'example-hmac' };
const payload = (user: Record<string, unknown>) => ({ publicKeyAdded: key, users: { [key]: user } });

describe('DeSo ownership-only browser login', () => {
  it('accepts only level 2 selected owner credentials', () => {
    expect(ownerFromDesoLogin(payload(opaque))).toEqual({ publicKey: key, ...opaque });
  });
  it('refuses higher permissions, derived keys, signup and missing credentials', () => {
    for (const bad of [0, 3, 4]) expect(() => ownerFromDesoLogin(payload({ ...opaque, accessLevel: bad }))).toThrow();
    expect(() => ownerFromDesoLogin(payload({ ...opaque, derivedPublicKeyBase58Check: key }))).toThrow();
    expect(() => ownerFromDesoLogin({ ...payload(opaque), signedUp: true })).toThrow();
    expect(() => ownerFromDesoLogin({ publicKeyAdded: key, users: {} })).toThrow();
  });
});
