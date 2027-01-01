import { afterEach, describe, expect, it, vi } from 'vitest';
import { platformFromParam, platformFromUserAgent, openObs } from '@/lib/device-platform';
import { DESKTOP_FILES, desktopDownloadUrl } from '@/lib/desktop-app';
import { readFileSync } from 'node:fs';

const UA = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  ubuntuFirefox: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-S926B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromebook: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

describe('download page device detection', () => {
  it('gives each device its own download', () => {
    expect(platformFromUserAgent(UA.windows)).toBe('windows');
    expect(platformFromUserAgent(UA.mac)).toBe('mac');
    expect(platformFromUserAgent(UA.linux)).toBe('linux');
    expect(platformFromUserAgent(UA.ubuntuFirefox)).toBe('linux');
    expect(platformFromUserAgent(UA.android)).toBe('android');
    expect(platformFromUserAgent(UA.iphone)).toBe('ios');
    expect(platformFromUserAgent(UA.chromebook)).toBe('android');
  });

  it('tells an iPad (which says Mac) from a Mac by touch', () => {
    expect(platformFromUserAgent(UA.mac, 5)).toBe('ios');
    expect(platformFromUserAgent(UA.mac, 0)).toBe('mac');
  });

  it('honours ?for=, including the old desktop and android links', () => {
    expect(platformFromParam('android', 'windows')).toBe('android');
    expect(platformFromParam('desktop', 'mac')).toBe('mac');
    expect(platformFromParam('desktop', 'android')).toBe('windows');
    expect(platformFromParam('iphone', 'windows')).toBe('ios');
    expect(platformFromParam('nonsense', 'windows')).toBeNull();
    expect(platformFromParam(null, 'windows')).toBeNull();
  });

  it('links the exact file names the desktop build publishes', () => {
    const workflow = readFileSync('.github/workflows/desktop-app.yml', 'utf8');
    for (const name of Object.values(DESKTOP_FILES)) expect(workflow).toContain(`out/${name}`);
    expect(desktopDownloadUrl('windows')).toBe('https://git.riftn.com/RiftnApps/web/releases/download/desktop-v0.1.1/Riftn-Setup-x64.exe');
  });
});

describe('openObs', () => {
  afterEach(() => vi.unstubAllGlobals());
  const press = (marker?: object) => {
    const location = { href: '' };
    vi.stubGlobal('window', { __RIFTN_DESKTOP__: marker, location });
    openObs();
    return location.href;
  };

  it('asks the desktop app only when OBS is on that computer', () => {
    expect(press()).toBe('');
    expect(press({ version: '0.1.2', os: 'windows' })).toBe('');
    expect(press({ version: '0.1.3', os: 'windows', obs: false })).toBe('');
    expect(press({ version: '0.1.3', os: 'mac', obs: true })).toBe('riftn-obs:open');
  });
});
