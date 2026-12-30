import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../../CLOUDFLARE_WORKER_SEO.js';

const html = readFileSync('public/auth/copy-code.html', 'utf8');
const script = readFileSync('public/auth/copy-code.js', 'utf8');

function open(hash: string, writeText?: (text: string) => Promise<void>, language = 'en-GB') {
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)![1].replace(/<script[\s\S]*<\/script>/, '');
  new Function('location', 'navigator', script)({ hash }, { language, clipboard: writeText && { writeText } });
  return (id: string) => document.getElementById(id)!;
}

describe('copy code page', () => {
  afterEach(() => { document.body.innerHTML = ''; document.documentElement.removeAttribute('dir'); });

  it('shows the code from the address and copies it on a tap, not before', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const get = open('#482913', writeText);
    expect(get('code').textContent).toBe('482913');
    expect(writeText).not.toHaveBeenCalled();
    get('copy').click();
    await vi.waitFor(() => expect(get('word').textContent).toBe('Copied'));
    expect(writeText).toHaveBeenCalledWith('482913');
  });

  it('says to press and hold when the browser refuses to copy', async () => {
    const get = open('#482913', () => Promise.reject(new Error('blocked')));
    get('copy').click();
    await vi.waitFor(() => expect(get('hint').textContent).toBe('Press and hold the code to copy it.'));
    expect(get('word').textContent).toBe('Copy code');
  });

  it.each(['', '#', '#12', '#482913x', '#Call%20this%20number', '#<b>1</b>'])('shows no code for %s', (hash) => {
    const get = open(hash);
    expect(get('code').hidden).toBe(true);
    expect(get('copy').hidden).toBe(true);
    expect(get('code').textContent).toBe('');
  });

  it('speaks the reader\'s language', () => {
    expect(open('#482913', undefined, 'tr-TR')('word').textContent).toBe('Kodu kopyala');
    expect(open('#482913', undefined, 'xx')('word').textContent).toBe('Copy code');
  });

  it('never talks to a server', () => {
    expect(script).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|https?:/);
  });
});

describe('copy code route', () => {
  it.each([
    ['https://www.riftn.com/auth/copy-code', '/auth/copy-code'],
    ['https://riftn.com/auth/copy-code', '/auth/copy-code'],
    ['https://www.riftn.com/auth/copy-code.js', '/auth/copy-code.js'],
  ])('answers %s without a redirect', async (address, file) => {
    const fetch = vi.fn().mockResolvedValue(new Response('ok'));
    const response = await worker.fetch(new Request(address), { ASSETS: { fetch } });
    expect(response.status).toBe(200);
    expect(new URL((fetch.mock.calls[0][0] as Request).url).pathname).toBe(file);
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('still sends the rest of www to riftn.com', async () => {
    const response = await worker.fetch(new Request('https://www.riftn.com/auth/confirm'), { ASSETS: { fetch: vi.fn() } });
    expect(response.status).toBe(301);
  });
});
