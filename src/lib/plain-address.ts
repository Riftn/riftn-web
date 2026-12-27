/**
 * What only says who sent somebody here, from where, or in which language they
 * read. The page behind such an address is the usual one: every link a member
 * shares carries their `ref` (src/lib/share-url.ts).
 */
const SENT_FROM = /^(?:ref|aff|sub|live_ref|hl|utm_\w+|fbclid|gclid|gbraid|wbraid|msclkid|ttclid|twclid|li_fat_id|igshid?|srsltid|mc_[ce]id)$/;

/** False when the address asks for something: a tab, a search, one post. */
export const plainAddress = (search = location.search): boolean =>
  Array.from(new URLSearchParams(search).keys()).every(key => SENT_FROM.test(key));
