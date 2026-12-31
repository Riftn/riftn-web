import type { BitcoinNetwork } from './request';

/**
 * Bitcoin in the wallet is off for everyone until it has been tried with real
 * money. /app/wallet?bitcoin=on opens it on one device, ?bitcoin=test does the
 * same on Spark's test network, ?bitcoin=off closes it.
 */
const KEY = 'riftn.bitcoin';

export function bitcoinNetwork(): BitcoinNetwork | null {
  try {
    const asked = new URLSearchParams(window.location.search).get('bitcoin');
    if (asked === 'on' || asked === 'test') localStorage.setItem(KEY, asked);
    else if (asked === 'off') localStorage.removeItem(KEY);
    const saved = localStorage.getItem(KEY);
    return saved === 'on' ? 'MAINNET' : saved === 'test' ? 'REGTEST' : null;
  } catch {
    return null;
  }
}
