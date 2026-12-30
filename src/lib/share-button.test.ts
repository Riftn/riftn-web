import { expect, it } from 'vitest';
import { shareButtonCode, shareLink } from './share-button';
import { shareLinkWords } from './shared-in';

const anchor = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return box.querySelector('a')!;
};

it('makes a link the share page reads back', () => {
  const url = shareLink({ url: 'https://a.b/c?d=1&e=2', text: `it's "here" & now` });
  expect(shareLinkWords(new URL(url).search)).toEqual({ url: 'https://a.b/c?d=1&e=2', text: `it's "here" & now`, title: '' });
  expect(shareLink({})).toBe('https://riftn.com/share');
});

it('shares the page the button sits on when no page is set', () => {
  const link = anchor(shareButtonCode({ text: `it's "here"`, label: 'Share to Riftn', look: 'dark' }));
  document.title = 'A & B';
  new Function(link.getAttribute('onclick')!).call(link);
  expect(shareLinkWords(new URL(link.href).search)).toEqual({ url: location.href, title: 'A & B', text: `it's "here"` });
});

it('keeps one page when it is set, and words from the visitor out of the markup', () => {
  const link = anchor(shareButtonCode({ url: 'https://a.b/?q="><b>', label: '<b>Share</b>', look: 'light' }));
  expect(link.hasAttribute('onclick')).toBe(false);
  expect(link.querySelector('b')).toBeNull();
  expect(shareLinkWords(new URL(link.href).search)?.url).toBe('https://a.b/?q="><b>');
});
