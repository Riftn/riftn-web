import { cleanup, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { HomeIntroPanel } from './HomeIntroPanel';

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

  it.each([false, true])('omits seasonal decorations with liveArt=%s', (live) => {
    const { container } = render(panel(live));
    expect(container.querySelector('.dehub-intro-tree, .dehub-intro-merry, .dehub-intro-snow')).toBeNull();
    expect(container.textContent).not.toContain('Merry Christmas');
  });
});
