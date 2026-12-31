import { expect, it } from 'vitest';
import { identityMessage, signer, identityPayload } from './peerIdentityApi';

it('binds the exact target and the empty body hash to a short-lived status signature', () => {
  const target = '/v3/identity?platform=paypal&callerAddress=0xabc';
  expect(identityMessage('0xABC', target, '', '123')).toBe([
    'Peer API request v1', 'Audience: peer-prod', 'Wallet: 0xabc', 'Method: GET',
    'Target: ' + target,
    'Body SHA-256: e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    'Expires: 123',
  ].join('\n'));
});

it('rejects a disconnected or changed wallet', async () => {
  await expect(signer(null)).rejects.toThrow();
  await expect(signer({ request: async () => ['0x' + '1'.repeat(40)] }, '0x' + '2'.repeat(40))).rejects.toThrow();
});

it('forwards only encrypted material and the required sender field', () => {
  const event = {
    platform: 'venmo', expiresAt: Date.now() + 60000,
    buyerTeeCapture: { encryptedSessionMaterial: 'a.b.c.d.e', params: [{ SENDER_ID: '123', extra: 'discard' }] },
  };
  expect(identityPayload(event, 'venmo', 'wallet')).toEqual({
    platform: 'venmo', actionType: 'register_venmo', callerAddress: 'wallet',
    encryptedSessionMaterial: 'a.b.c.d.e', params: { SENDER_ID: '123' },
  });
  expect(() => identityPayload(event, 'paypal', 'wallet')).toThrow();
  expect(() => identityPayload({ ...event, expiresAt: 1 }, 'venmo', 'wallet')).toThrow();
  event.buyerTeeCapture.encryptedSessionMaterial = 'plaintext';
  expect(() => identityPayload(event, 'venmo', 'wallet')).toThrow();
});

it('requires the Wise profile identifier and drops other metadata', () => {
  const event = {
    platform: 'wise', expiresAt: Date.now() + 60000,
    buyerTeeCapture: { encryptedSessionMaterial: 'a.b.c.d.e' },
    metadata: [{ hidden: false, params: { PROFILE_ID: '456', SENDER_ID: '789' } }],
  };
  expect(identityPayload(event, 'wise', 'wallet').params).toEqual({ PROFILE_ID: '456' });
  event.metadata[0].hidden = true;
  expect(() => identityPayload(event, 'wise', 'wallet')).toThrow();
});
