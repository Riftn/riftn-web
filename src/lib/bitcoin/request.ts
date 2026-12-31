/** What someone pasted or scanned: a Lightning invoice, a Lightning address or a Spark address. */
export type PayTarget =
  | { kind: 'invoice'; value: string; sats: number | null }
  | { kind: 'address'; value: string }
  | { kind: 'spark'; value: string };

export type BitcoinNetwork = 'MAINNET' | 'REGTEST';

const PICO_PER_BTC: Record<string, bigint> = { m: 1_000_000_000n, u: 1_000_000n, n: 1_000n, p: 1n };

/** Whole sats an invoice asks for, null when the payer chooses, undefined when it isn't one. */
export function invoiceSats(invoice: string, network: BitcoinNetwork): number | null | undefined {
  const prefix = network === 'MAINNET' ? 'lnbc' : 'lnbcrt';
  const text = invoice.toLowerCase();
  // The data part starts after the last 1, and no amount ever holds one after it.
  const split = text.lastIndexOf('1');
  if (split < prefix.length || text.length - split < 100 || !text.startsWith(prefix)) return undefined;
  const amount = text.slice(prefix.length, split);
  if (!amount) return null;
  const match = /^(\d{1,15})([munp]?)$/.exec(amount);
  if (!match) return undefined;
  const pico = BigInt(match[1]) * (match[2] ? PICO_PER_BTC[match[2]] : 1_000_000_000_000n);
  // A sat is 10,000 pico-bitcoin. Part of a sat is paid as a whole one.
  const sats = Number((pico + 9_999n) / 10_000n);
  return sats > 0 && Number.isSafeInteger(sats) ? sats : undefined;
}

export function readPayTarget(raw: string, network: BitcoinNetwork): PayTarget | null {
  let text = raw.trim();
  // bitcoin:…?lightning=… is what many shops put in one code.
  const inside = /[?&]lightning=([^&]+)/i.exec(text);
  if (inside) text = inside[1];
  text = text.replace(/^lightning:/i, '').trim();
  const sats = invoiceSats(text, network);
  if (sats !== undefined) return { kind: 'invoice', value: text.toLowerCase(), sats };
  if (new RegExp(`^${network === 'MAINNET' ? 'spark' : 'sparkrt'}1[02-9ac-hj-np-z]{50,120}$`, 'i').test(text)) {
    return { kind: 'spark', value: text.toLowerCase() };
  }
  if (/^[a-z0-9._+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(text)) return { kind: 'address', value: text.toLowerCase() };
  return null;
}

/** Ask a Lightning address for an invoice of exactly this amount. */
export async function invoiceForAddress(address: string, sats: number, network: BitcoinNetwork): Promise<string> {
  const [name, host] = address.split('@');
  const read = async (url: string) => {
    const answer = await fetch(url, { signal: AbortSignal.timeout(15_000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    return answer.json();
  };
  const terms = await read(`https://${host}/.well-known/lnurlp/${encodeURIComponent(name)}`);
  if (terms?.tag !== 'payRequest' || typeof terms.callback !== 'string') throw new PayError('address');
  const callback = new URL(terms.callback);
  if (callback.protocol !== 'https:') throw new PayError('address');
  const msat = sats * 1000;
  if (msat < Number(terms.minSendable) || msat > Number(terms.maxSendable)) throw new PayError('addressAmount');
  callback.searchParams.set('amount', String(msat));
  const invoice = String((await read(callback.href))?.pr ?? '');
  // Never pay an invoice for anything but the amount that was reviewed.
  if (invoiceSats(invoice, network) !== sats) throw new PayError('address');
  return invoice.toLowerCase();
}

export class PayError extends Error {
  constructor(readonly problem: 'address' | 'addressAmount') { super(problem); }
}
