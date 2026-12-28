import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hasLookalikeLetters, isDownloadLink, isRememberedSite, isShortLink, openOutside, opensStraightAway, outsideUrl, rememberSite, setLinkAsker } from './outside-links';

const u = (s: string) => new URL(s);

describe('links that leave Riftn', () => {
  beforeEach(() => { localStorage.clear(); setLinkAsker(null); });

  it('leaves our own pages and files alone, but not a site that borrows the name', () => {
    for (const ours of ['https://riftn.com/app', 'https://docs.dehub.io/x', 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/a.zip', '/app', 'mailto:a@b.c', 'blob:https://riftn.com/1', '']) {
      expect(outsideUrl(ours), ours).toBeNull();
    }
    for (const other of ['https://riftn.com.evil.io', 'https://notriftn.com', 'https://evil.ams3.digitaloceanspaces.com/a']) {
      expect(outsideUrl(other), other).not.toBeNull();
    }
  });

  it('opens known sites straight away and asks about the rest', () => {
    for (const known of ['https://www.youtube.com/watch?v=1', 'https://x.com/a', 'https://t.me/riftn_com', 'https://t.me/share/url?url=x', 'https://github.com/Riftn/riftn-web']) {
      expect(opensStraightAway(u(known)), known).toBe(true);
    }
    for (const ask of ['https://youtube.com.evil.io', 'https://t.me/riftn_support', 'https://github.com/evil/tool', 'https://sites.google.com/view/x', 'https://youtube.com@evil.io/', 'https://x.com/app.apk']) {
      expect(opensStraightAway(u(ask)), ask).toBe(false);
    }
  });

  it('spots downloads, short links and borrowed letters', () => {
    expect(isDownloadLink(u('https://a.io/setup.EXE?x=1'))).toBe(true);
    expect(isDownloadLink(u('https://a.io/pack.zip'))).toBe(true);
    expect(isDownloadLink(u('https://a.io/page.html'))).toBe(false);
    expect(isShortLink(u('https://bit.ly/3x'))).toBe(true);
    expect(hasLookalikeLetters(u('https://аpple.com'))).toBe(true);
  });

  it('remembers one site, not its neighbours', () => {
    rememberSite(u('https://www.shop.io/a'));
    expect(isRememberedSite(u('https://shop.io/b'))).toBe(true);
    expect(isRememberedSite(u('https://evil.shop.io/b'))).toBe(false);
  });

  it('asks only when there is somebody to ask', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const ask = vi.fn();
    openOutside('https://shop.io/');
    expect(open).toHaveBeenCalledTimes(1);
    setLinkAsker(ask);
    openOutside('https://shop.io/');
    openOutside('https://youtube.com/');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(2);
    open.mockRestore();
  });
});
