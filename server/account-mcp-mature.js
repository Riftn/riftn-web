/**
 * ChatGPT is open from 13 years, and its apps may not bring in anything for adults. What is marked 18+ on Riftn,
 * or says so itself, is left out of what ChatGPT reads. The person still sees it on riftn.com.
 */
const RATED = ['', 'safe', 'general', 'kids'];
const WORDS = /🔞|(^|[^a-z0-9])(nsfw|porn\w*|xxx|onlyfans|hentai|adults? only|adult[- ](oriented|content))(?=$|[^a-z0-9])/i;
const BIO_WORDS = /(^|[^a-z0-9])18\s?\+/;
const said = (...values) => values.filter(value => typeof value === 'string').join(' ');

const isAccount = node => node.username !== undefined && node.tokenId === undefined && node.token_id === undefined;
const adultAccount = node => {
  const words = said(node.displayName, node.display_name, node.aboutMe, node.bio);
  return node.matureAccount === true || WORDS.test(words) || BIO_WORDS.test(words);
};
// A post is `pending` until its pictures are checked: only its author gets to see it then.
const unrated = (node, me) => node.contentRating === 'pending' && !!me && String(node.minter ?? '').toLowerCase() === me;
const adultContent = (node, me) => !(RATED.includes(String(node.contentRating ?? '')) || unrated(node, me)) || node.isMature === true || String(node.ageRating) === '18'
  || [node.category, node.categories].flat().some(name => /^(adult|nsfw|mature|18\+)$/i.test(String(name)))
  || ((node.tokenId ?? node.token_id) !== undefined && WORDS.test(said(node.name, node.title, node.description, node.content)));

const adultsOnly = () => Object.assign(new Error('This is not for all ages, so it only opens on https://riftn.com.'), { status: 400, adult: true });
/** Where a single record sits in an answer. */
const WRAPPERS = ['result', 'data', 'profile', 'account'];

/** A filter for one tool call. Lists lose what is marked 18+ and `left` counts it; a single record is refused. */
export function forEveryone(me) {
  const clean = (node, at) => {
    if (Array.isArray(node)) return node.flatMap(item => {
      try { return [clean(item, 'list')]; } catch (error) { if (!error.adult) throw error; filter.left++; return []; }
    });
    if (!node || typeof node !== 'object') return node;
    if (isAccount(node)) {
      if (adultAccount(node) && String(node.address ?? '').toLowerCase() !== me) {
        if (at) throw adultsOnly();
        // Next to something else, such as the other side of the person's own chat: only the words go.
        const { aboutMe: _, bio: __, ...rest } = node;
        return rest;
      }
    } else if (adultContent(node, me)) throw adultsOnly();
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, clean(value, at === 'top' && WRAPPERS.includes(key) ? 'top' : '')]));
  };
  const filter = value => clean(value, 'top');
  filter.left = 0;
  return filter;
}
