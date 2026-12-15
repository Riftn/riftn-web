import { sha256, toUtf8Bytes, hexlify, verifyMessage } from 'ethers';
export type Platform = 'paypal' | 'venmo';
export type Provider = { request(args: { method: string; params?: string[] }): Promise<unknown> };
export type Signer = { address: string; provider: Provider };

export async function signer(provider: Provider | null, expected?: string): Promise<Signer> {
  const accounts = await provider?.request({ method: 'eth_accounts' });
  const address = Array.isArray(accounts) && typeof accounts[0] === 'string' ? accounts[0].toLowerCase() : '';
  if (!provider || !/^0x[0-9a-f]{40}$/.test(address) || /^0x0+$/.test(address) ||
      (expected && address !== expected.toLowerCase())) throw Error('Wallet unavailable');
  return { address, provider };
}

export function identityMessage(address: string, target: string, body: string, expires: string) {
  return [
    'Peer API request v1', 'Audience: peer-prod', 'Wallet: ' + address.toLowerCase(),
    'Method: ' + (body ? 'POST' : 'GET'), 'Target: ' + target,
    'Body SHA-256: ' + sha256(toUtf8Bytes(body)).slice(2), 'Expires: ' + expires,
  ].join('\n');
}

async function identityRequest(wallet: Signer, platform: Platform, signal: AbortSignal, proof?: unknown) {
  const { address, provider } = wallet;
  const target = proof ? '/v3/identity' : '/v3/identity?platform=' + platform + '&callerAddress=' + address;
  const body = proof ? JSON.stringify({ identityAttestation: proof }) : '';
  const expires = String(Math.floor(Date.now() / 1000) + 180);
  const message = identityMessage(address, target, body, expires);
  await signer(provider, address);
  if (signal.aborted) throw Error('Cancelled');
  const signature = await provider.request({ method: 'personal_sign', params: [hexlify(toUtf8Bytes(message)), address] });
  if (typeof signature !== 'string' || verifyMessage(message, signature).toLowerCase() !== address || signal.aborted)
    throw Error('Wrong signer');
  const response = await fetch('https://api.zkp2p.xyz' + target, {
    method: body ? 'POST' : 'GET', signal, credentials: 'omit', redirect: 'error', cache: 'no-store',
    headers: {
      'X-Peer-Wallet-Address': address, 'X-Peer-Wallet-Expires': expires,
      'X-Peer-Wallet-Signature': signature, ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body || undefined,
  });
  if (!response.ok) throw Error('Peer request failed');
  const data = await response.json();
  if (data?.success !== true) throw Error('Peer refused the request');
  return data.responseObject;
}

export async function checkIdentity(wallet: Signer, platform: Platform, signal: AbortSignal) {
  const result = await identityRequest(wallet, platform, signal);
  if (result?.verified === false) return 0;
  const raw = result?.validUntil;
  const expiry = /^\d{10}$/.test(String(raw)) ? Number(raw) * 1000 :
    /^\d{13}$/.test(String(raw)) ? Number(raw) : Date.parse(raw);
  if (result?.verified !== true || !Number.isFinite(expiry)) throw Error('Invalid identity status');
  return expiry > Date.now() ? expiry : 0;
}

const service = 'https://attestation-service.zkp2p.xyz';
interface Capture {
  platform: string;
  errorMessage?: string;
  expiresAt: number;
  buyerTeeCapture?: { encryptedSessionMaterial: string; params?: { SENDER_ID?: string }[] };
  metadata?: { hidden: boolean; params?: { SENDER_ID?: string } }[];
}
interface PeerAuth {
  checkConnectionStatus(): Promise<string>;
  requestConnection(): Promise<boolean>;
  onMetadataMessage(handler: (event: Capture) => void): () => void;
  authenticate(args: { platform: Platform; actionType: string; attestationServiceUrl: string; captureMode: 'buyerTee' }): void;
}

export function peerAuth() {
  return (window as Window & { peer?: PeerAuth }).peer;
}

async function capture(peer: PeerAuth, platform: Platform, signal: AbortSignal) {
  if (await peer.checkConnectionStatus() !== 'connected' && !await peer.requestConnection()) throw Error('Connection declined');
  if (signal.aborted) throw Error('Cancelled');
  return new Promise<Capture>((resolve, reject) => {
    let unsubscribe: () => void = () => {};
    const cleanup = () => { signal.removeEventListener('abort', cancel); unsubscribe(); };
    const cancel = () => { cleanup(); reject(Error('Cancelled')); };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      unsubscribe = peer.onMetadataMessage(event => {
        if (event.platform !== platform) return;
        cleanup();
        if (event.errorMessage || !event.buyerTeeCapture) reject(Error('Capture failed'));
        else resolve(event);
      });
      peer.authenticate({ platform, actionType: 'register_' + platform, attestationServiceUrl: service, captureMode: 'buyerTee' });
    } catch { cancel(); }
  });
}

// Only accept a compact encrypted JWE. Riftn never receives payment login details.
export function identityPayload(event: Capture, platform: Platform, callerAddress: string) {
  const encryptedSessionMaterial = event.buyerTeeCapture?.encryptedSessionMaterial;
  const expires = event.expiresAt < 1e12 ? event.expiresAt * 1000 : event.expiresAt;
  if (event.platform !== platform || !Number.isFinite(expires) || expires <= Date.now() ||
      typeof encryptedSessionMaterial !== 'string' || encryptedSessionMaterial.length > 2000000 ||
      !/^[\w-]+\.[\w-]*\.[\w-]+\.[\w-]+\.[\w-]+$/.test(encryptedSessionMaterial)) throw Error('Invalid capture');
  const sender = event.buyerTeeCapture?.params?.[0]?.SENDER_ID ?? event.metadata?.find(row => !row.hidden)?.params?.SENDER_ID;
  if (platform === 'venmo' && !/^\d{1,32}$/.test(String(sender))) throw Error('Missing sender');
  return { platform, actionType: 'register_' + platform, callerAddress, encryptedSessionMaterial,
    params: platform === 'venmo' ? { SENDER_ID: String(sender) } : {} };
}

export async function requestProof(peer: PeerAuth, wallet: Signer, platform: Platform, signal: AbortSignal) {
  const payload = identityPayload(await capture(peer, platform, signal), platform, wallet.address);
  const response = await fetch(service + '/identity', {
    method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    credentials: 'omit', redirect: 'error', signal,
  });
  if (!response.ok) throw Error('Verification failed');
  const data = await response.json();
  const proof = data?.responseObject;
  const signed = proof?.typedDataValue;
  if (data?.success !== true || proof?.platform !== platform || proof.actionType !== payload.actionType ||
      signed?.callerAddress?.toLowerCase() !== wallet.address || !(Number(signed.validUntil) > Date.now() / 1000) ||
      !proof.signature || !proof.identity?.payeeIdHash || signed.payeeIdHash !== proof.identity.payeeIdHash)
    throw Error('Invalid proof');
  const account = proof.identity.username || proof.identity.payeeId;
  if (typeof account !== 'string' || !account.trim() || account.length > 256) throw Error('Missing account');
  return {
    account,
    async confirm(current: Signer, abort: AbortSignal) {
      if (current.address !== wallet.address || Number(signed.validUntil) <= Date.now() / 1000) throw Error('Expired proof');
      await identityRequest(current, platform, abort, proof);
      return checkIdentity(current, platform, abort);
    },
  };
}
