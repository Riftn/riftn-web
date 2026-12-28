import { describe, expect, it } from 'vitest';
import { gifLink, pastedGif } from './pasted-gif';

const clip = (text: string, html = '') => ({ getData: (type: string) => (type === 'text/plain' ? text : type === 'text/html' ? html : '') });

describe('pasted GIFs', () => {
  it('knows a GIF link on its own', () => {
    expect(gifLink(' https://media2.giphy.com/media/abc/200w.gif?cid=1 ')).toBe('https://media2.giphy.com/media/abc/200w.gif?cid=1');
    expect(gifLink('https://media.giphy.com/media/abc/giphy.webp')).toBe('https://media.giphy.com/media/abc/giphy.webp');
    expect(gifLink('https://cdn.example/a.GIF')).toBe('https://cdn.example/a.GIF');
  });

  it('leaves words, pages and videos alone', () => {
    expect(gifLink('look https://cdn.example/a.gif')).toBeNull();
    expect(gifLink('https://giphy.com/gifs/abc')).toBeNull();
    expect(gifLink('https://media.giphy.com/media/abc/giphy.mp4')).toBeNull();
    expect(gifLink('https://example.com/?file=a.gif')).toBeNull();
  });

  it('knows its own copied GIF when the address does not say so', () => {
    const url = 'https://cdn.example/packs/1?a=1&b=2';
    expect(pastedGif(clip(url, '<img src="https://cdn.example/packs/1?a=1&amp;b=2" alt="GIF">'))).toBe(url);
    expect(pastedGif(clip(url))).toBeNull();
    expect(pastedGif(clip(url, '<img src="https://other.example/x" alt="GIF">'))).toBeNull();
  });
});
