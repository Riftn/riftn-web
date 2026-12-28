import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoGlitchLoader } from './VideoGlitchLoaderLazy';

const settings = vi.hoisted(() => ({ glitch: false }));
vi.mock('@/lib/video-glitch', () => ({ useVideoGlitch: () => settings.glitch }));

afterEach(() => {
  settings.glitch = false;
  cleanup();
});

describe('video loading picture', () => {
  it('leaves the player poster alone before and after loading the effect', async () => {
    const { container } = render(
      <div>
        <img src="portrait.jpg" alt="" className="object-contain" />
        <VideoGlitchLoader poster="portrait.jpg" posterFit="object-contain" />
      </div>,
    );
    expect(container.querySelectorAll('img')).toHaveLength(1);
    await waitFor(() => expect(container.querySelector('[data-video-glitch]')).toBeTruthy());
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('.theme-skeleton')).toBeTruthy();
  });

  it.each(['object-contain', 'object-contain object-left', 'object-cover'])(
    'keeps both optional colour channels aligned with %s', async (posterFit) => {
      settings.glitch = true;
      const { container } = render(<VideoGlitchLoader poster="portrait.jpg" posterFit={posterFit} />);
      await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(2));
      for (const copy of container.querySelectorAll('img')) {
        for (const token of posterFit.split(' ')) expect(copy.classList.contains(token)).toBe(true);
        expect(copy.classList.contains('object-cover')).toBe(posterFit === 'object-cover');
      }
    },
  );

  it('keeps the loading placeholder when no cover is available', async () => {
    const { container } = render(<VideoGlitchLoader />);
    await waitFor(() => expect(container.querySelector('.theme-skeleton')).toBeTruthy());
    expect(container.querySelector('img')).toBeNull();
  });
});
