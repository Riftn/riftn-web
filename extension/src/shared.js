// Drafts reach the composer through riftn.com's own startup hook, which reads
// localStorage "dehub.compose.draft" ({ text, at }) and keeps 500 characters.
export const RIFTN = 'https://riftn.com/';
export const API = 'https://api.dehub.io';
const LIMIT = 500;

/** Quote first, link last: when it is too long the quote is cut, never the link. */
export function buildDraft({ text = '', url = '' }) {
  const link = (url || '').trim();
  let body = (text || '').replace(/\s+\n/g, '\n').trim();
  const room = LIMIT - (link ? link.length + 2 : 0);
  if (body.length > room) body = body.slice(0, Math.max(0, room - 1)).trimEnd() + '…';
  return [body, link].filter(Boolean).join('\n\n');
}
