/**
 * The Riftn wallet's own Bitcoin words.
 *
 * Derived from the same private key as the EVM wallet, never generated, so they
 * come back with the member's Riftn recovery words on every device. They are
 * ordinary BIP39 words: another Spark wallet can open the same bitcoin with
 * them.
 */
import { hkdf } from '@noble/hashes/hkdf';
import { sha512 } from '@noble/hashes/sha2';
import { entropyToMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';

// Changing any of these changes everyone's Bitcoin wallet and strands what is in
// the old one. They must never move.
const BITCOIN_HKDF_INFO = 'Riftn Bitcoin BIP39 v1';
const BITCOIN_HKDF_SALT = 'Riftn Bitcoin derivation salt v1';
/** Spark's own default on mainnet, so the words open the same account elsewhere. */
export const BITCOIN_ACCOUNT = 1;

const utf8 = (text: string) => new TextEncoder().encode(text);

export function deriveBitcoinWords(evmPrivateKey: string): string {
  const clean = evmPrivateKey.trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) throw new Error('Cannot derive Bitcoin wallet: malformed EVM private key');
  const key = Uint8Array.from(clean.match(/../g)!, byte => parseInt(byte, 16));
  return entropyToMnemonic(hkdf(sha512, key, utf8(BITCOIN_HKDF_SALT), utf8(BITCOIN_HKDF_INFO), 16), wordlist);
}
