import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HandoffImage } from './HandoffImage';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('image recovery', () => {
  it('uses the original once when the selected responsive copy fails', () => {
    const src = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/feed-images/7.jpg';
    const props = { mediaKey: 'responsive-copy', src, srcSet: src + '.w800.webp 800w, ' + src + ' 1440w', sizes: '640px' };
    const { container, rerender, unmount } = render(<HandoffImage {...props} />);
    const img = container.querySelector('img')!;
    Object.defineProperty(img, 'currentSrc', { value: src + '.w800.webp' });
    fireEvent.error(img);
    rerender(<HandoffImage {...props} />);
    expect(img.getAttribute('srcset')).toBeNull();
    expect(img.getAttribute('src')).toBe(src);
    expect(container.querySelector('button')).toBeNull();
    fireEvent.error(img);
    expect(container.querySelector('button')).toBeTruthy();
    unmount();
  });

  it('does not measure or rewrite a cached image on unrelated feed updates', () => {
    const props = { mediaKey: 'layout-budget', src: '/photo.jpg', style: { width: '100%' }, onImageLoad: vi.fn() };
    const { container, rerender, unmount } = render(<HandoffImage {...props} />);
    const image = container.querySelector('img')!;
    Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 640 }, naturalHeight: { value: 480 } });
    const measure = vi.spyOn(image, 'getBoundingClientRect');
    fireEvent.load(image);
    expect(props.onImageLoad).toHaveBeenCalledTimes(1);
    measure.mockClear();
    const mutations = new MutationObserver(() => {});
    mutations.observe(image, { attributes: true, attributeFilter: ['style', 'class'] });
    rerender(<HandoffImage {...props} style={{ width: '100%' }} />);
    expect(measure).not.toHaveBeenCalled();
    expect(mutations.takeRecords()).toHaveLength(0);
    expect(props.onImageLoad).toHaveBeenCalledTimes(1);
    mutations.disconnect();
    unmount();
  });

  it('falls back once to the original and preserves that choice across renders', () => {
    const original = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/images/42.jpg';
    const transformed = `https://dehub.io/cdn-cgi/image/width=480/${original}`;
    const { container, rerender } = render(<HandoffImage mediaKey="fallback-test" src={transformed} />);
    const image = container.querySelector('img')!;
    fireEvent.error(image);
    expect(image.getAttribute('src')).toBe(original);
    rerender(<HandoffImage mediaKey="fallback-test" src={transformed} className="updated" />);
    expect(image.getAttribute('src')).toBe(original);
    fireEvent.error(image);
    expect(screen.getByRole('button', { name: 'common.retry' })).toBeTruthy();
    rerender(<HandoffImage mediaKey="fallback-test" src={transformed} />);
    expect(image.getAttribute('src')).toBe(original);
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(image.getAttribute('src')).toBe(transformed);
  });
  it('switches a resize that never finishes on screen to the original', () => {
    vi.useFakeTimers();
    try {
      const original = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/feed-images/7-1.jpg';
      const transformed = `https://dehub.io/cdn-cgi/image/width=1080/${original}`;
      const { container } = render(<HandoffImage mediaKey="stall-test" src={transformed} />);
      const image = container.querySelector('img')!;
      vi.spyOn(image, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 400 } as DOMRect);
      vi.advanceTimersByTime(5000);
      expect(image.getAttribute('src')).toBe(transformed);
      vi.advanceTimersByTime(5000);
      expect(image.getAttribute('src')).toBe(original);
      expect(screen.queryByRole('button', { name: 'common.retry' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it('does not append a cache buster to a signed source', () => {
    const signed = 'https://api.dehub.io/image/42?token=signature';
    const { container } = render(<HandoffImage mediaKey="signed-test" src={signed} />);
    const image = container.querySelector('img')!;
    fireEvent.error(image);
    expect(image.getAttribute('src')).toBe(signed);
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    expect(image.getAttribute('src')).toBe(signed);
  });
});

it('shows the photo index.html already had on screen, once its card is gone', () => {
  const card = document.createElement('div');
  card.innerHTML = '<div class="bskel-media"><img src="https://cdn.test/first.jpg"></div>';
  const drawn = card.querySelector('img');
  (window as unknown as { __firstPosts__?: Element[] }).__firstPosts__ = [card];
  document.body.append(card);
  const early = render(<HandoffImage mediaKey="first-early" src="https://cdn.test/first.jpg" />);
  expect(early.container.querySelector('img')).not.toBe(drawn);
  card.remove();
  const { container } = render(<HandoffImage mediaKey="first" src="https://cdn.test/first.jpg" />);
  expect(container.querySelector('img')).toBe(drawn);
  (window as unknown as { __firstPosts__?: Element[] }).__firstPosts__ = undefined;
});
