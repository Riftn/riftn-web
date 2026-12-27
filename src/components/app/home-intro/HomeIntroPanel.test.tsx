import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { HomeIntroPanel } from './HomeIntroPanel';
import { CHRISTMAS_DECOR_END } from '@/lib/christmas-decor';

const noop = () => {};
const panel = (liveArt?: boolean) => (
  <MemoryRouter>
    <HomeIntroPanel active={0} runId={0} onDismiss={noop} onGoTo={noop} onJoin={noop} liveArt={liveArt} />
  </MemoryRouter>
);

afterEach(cleanup);

describe('HomeIntroPanel hero art', () => {
  it('prerenders only the visible slide with a high-priority responsive image', () => {
    const host = document.createElement('div');
    host.innerHTML = renderToStaticMarkup(panel());
    const imgs = [...host.querySelectorAll<HTMLImageElement>('img.dehub-intro-art')];
    expect(imgs).toHaveLength(1);
    expect(imgs[0].style.opacity).toBe('1');
    expect(imgs[0].getAttribute('fetchpriority')).toBe('high');
    expect(imgs[0].srcset).toContain('globe-240.webp 240w');
    expect(imgs[0].srcset).toContain('globe-480.webp 480w');
    expect(imgs[0].sizes).toContain('(max-width: 639px) 120px');
  });

  it('draws the app copy as border-image, never <img>, so it cannot become a later largest paint', () => {
    const { container } = render(panel(true));
    expect(container.querySelectorAll('img.dehub-intro-art')).toHaveLength(0);
    const art = [...container.querySelectorAll<HTMLElement>('.dehub-intro-art')];
    expect(art).toHaveLength(3);
    expect(art.map((el) => el.style.opacity)).toEqual(['1', '0', '0']);
    expect(art[0].style.borderImage).toContain('globe-');
  });
});

describe('HomeIntroPanel Christmas scene', () => {
  it('carries the scene in both copies, so only the attribute on <html> decides whether it shows', () => {
    for (const live of [false, true]) {
      const host = document.createElement('div');
      host.innerHTML = renderToStaticMarkup(panel(live));
      expect(host.querySelectorAll('.dehub-intro-tree')).toHaveLength(1);
      expect(host.querySelectorAll('.dehub-intro-merry')).toHaveLength(1);
      expect(host.querySelectorAll('.dehub-intro-ctas .dehub-intro-snow')).toHaveLength(2);
    }
  });

  it('ends with the other Christmas decorations', () => {
    const boot = readFileSync('index.html', 'utf8');
    const end = /Date\.now\(\) < new Date\((\d+), (\d+), (\d+)\)\.getTime\(\)\) d\.dataset\.welcomeTree/.exec(boot);
    expect(end).not.toBeNull();
    const [y, m, d] = end!.slice(1).map(Number);
    expect(new Date(y, m, d).getTime()).toBe(CHRISTMAS_DECOR_END.getTime() + 1);
  });
});
