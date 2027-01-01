import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BadgeIcon } from './BadgeIcon';
import { BadgedName } from './BadgedName';
import { badgeHoverArt } from '@/lib/badge-hover-art';
import { badgeInk } from '@/lib/badge-poster-bounds';
import { openBadgeShowcase, preloadBadgeShowcase } from '@/lib/badge-showcase';

vi.mock('@/hooks/use-badge-balance', () => ({
  useBadgeVisual: () => ({ url: '/assets/' + badgeTier + '.webp', name: badgeTier, big: false }),
}));
vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'system' }) }));
vi.mock('@/lib/badge-showcase', () => ({
  openBadgeShowcase: vi.fn(), preloadBadgeShowcase: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipContent: () => null,
}));

let reducedMotion = false;
let badgeTier = 'Octopus';
beforeEach(() => {
  reducedMotion = false;
  badgeTier = 'Octopus';
  vi.clearAllMocks();
  window.matchMedia = vi.fn().mockImplementation(() => ({
    matches: reducedMotion, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
});
afterEach(cleanup);

describe('badge hover playback', () => {
  it('leaves the 3D showcase unloaded until the reader interacts with a badge', () => {
    const idle = vi.fn();
    vi.stubGlobal('requestIdleCallback', idle);
    render(<><BadgeIcon /><BadgeIcon /></>);
    expect(preloadBadgeShowcase).not.toHaveBeenCalled();
    expect(idle).not.toHaveBeenCalled();
    fireEvent.focus(screen.getAllByRole('button')[0]);
    expect(preloadBadgeShowcase).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it('uses the adjacent name font when its wrapper has a different size', async () => {
    render(<span style={{ fontSize: 16 }}><span style={{ fontSize: 24 }}>H Profile</span><BadgeIcon /></span>);
    await act(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
    expect(screen.getByRole('button').style.fontSize).toBe('24px');
    expect(screen.getByRole('button').style.verticalAlign).toBe('baseline');
  });

  it('draws every tier at one visible height with its last row on the name baseline', () => {
    vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => false });
    for (const [tier, [top, bottom]] of Object.entries(badgeInk)) {
      if (tier === 'Riftn Gold') continue;
      badgeTier = tier;
      const { container, unmount } = render(<BadgeIcon />);
      const image = container.querySelector<HTMLElement>('[data-badge-icon]')!;
      const box = screen.getByRole('button');
      const em = (value: string) => value.match(/-?[\d.]+(?:e-?\d+)?/g)!.slice(0, 2).map(Number).reduce((a, b) => a * b);
      const canvas = em(image.style.height);
      expect(canvas * (bottom - top) / 128).toBeCloseTo(0.93, 3);
      expect(em(image.style.top) + canvas * bottom / 128).toBeCloseTo(em(box.style.height), 3);
      unmount();
    }
    vi.unstubAllGlobals();
  });

  it('stands the verified mark on the name line too, at the same height', () => {
    vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => false });
    render(<BadgedName verified>Profile</BadgedName>);
    const mark = screen.getByRole('button').nextElementSibling as HTMLElement;
    expect(mark.hasAttribute('data-verified-badge')).toBe(true);
    expect(mark.style.height).toBe('0.93em');
    for (const badge of [mark, screen.getByRole('button')]) {
      expect(badge.style.verticalAlign).toBe('baseline');
      expect(badge.classList.contains('self-baseline')).toBe(true);
    }
    vi.unstubAllGlobals();
  });

  it.each(['Crab', 'Killer Whale', 'Megalodon'])('centers all of %s inside a shared badge height', (tier) => {
    badgeTier = tier;
    render(<BadgeIcon artworkSize="22px" />);
    const badge = screen.getByRole('button');
    expect(badge.style.height).toBe('22px');
    expect(badge.classList.contains('self-center')).toBe(true);
    expect(badge.querySelector('[data-badge-still]')?.childElementCount).toBe(0);
    fireEvent.pointerEnter(badge);
    expect(badge.style.height).toBe('22px');
  });

  it('offers the small still per screen density and keeps the full one as the source', () => {
    badgeTier = 'Crab';
    render(<BadgeIcon />);
    const image = screen.getByRole('img');
    expect(image.getAttribute('src')).toBe(badgeHoverArt('Crab')?.poster);
    const set = image.getAttribute('srcset') ?? '';
    expect(set.split(',').map(entry => entry.trim().split(' ')[1])).toEqual(['1x', '2x', '3x']);
    expect(set).toContain('crab');
    expect(image.getAttribute('loading')).toBeNull();
  });
  it('paints the still inside the box that rests on the baseline', () => {
    badgeTier = 'Crab';
    render(<BadgeIcon />);
    const still = document.querySelector<HTMLElement>('[data-badge-still]')!;
    expect(still.style.position).toBe('absolute');
    expect(still.parentElement).toBe(screen.getByRole('button'));
    expect(screen.getByRole('img').className).toContain('opacity-0');
  });

  it('sizes the idle image from its own transparent bounds', () => {
    badgeTier = 'Crab';
    render(<BadgeIcon />);
    expect(screen.getByRole('img').getAttribute('style')).toContain(String(128 / 96));
    fireEvent.pointerEnter(screen.getByRole('button'));
    expect(document.querySelector('[data-badge-animation]')?.getAttribute('style')).toContain(String(128 / 96));
  });
  it('keeps the poster until decoding completes and starts fresh on the next hover', async () => {
    render(<BadgeIcon />);
    const poster = screen.getByRole('img');
    const badge = screen.getByRole('button');
    fireEvent.pointerEnter(badge);
    const animation = document.querySelector<HTMLImageElement>('[data-badge-animation]')!;
    expect(screen.getByRole('img')).toBe(poster);
    expect(animation.style.opacity).toBe('0');
    let decoded!: () => void;
    animation.decode = vi.fn(() => new Promise<void>((resolve) => { decoded = resolve; }));
    fireEvent.load(animation);
    expect(animation.style.opacity).toBe('0');
    await act(async () => { decoded(); });
    expect(animation.style.opacity).toBe('1');
    fireEvent.pointerLeave(badge);
    expect(document.querySelector('[data-badge-animation]')).toBeNull();
    expect(screen.getByRole('img')).toBe(poster);
    fireEvent.pointerEnter(badge);
    expect(document.querySelector<HTMLImageElement>('[data-badge-animation]')!.style.opacity).toBe('0');
  });
  it('keeps the original orca image and sizing while idle and restores it after hover', () => {
    badgeTier = 'Killer Whale';
    render(<BadgeIcon />);
    const badge = screen.getByRole('button', { name: 'Killer Whale' });
    const original = '/assets/Killer Whale.webp';
    expect(screen.getByRole('img').getAttribute('src')).toBe(original);
    const style = screen.getByRole('img').getAttribute('style');
    expect(style).toContain(String(128 / 104));
    fireEvent.pointerEnter(badge);
    expect(document.querySelector('[data-badge-animation]')?.getAttribute('src')).toBe(badgeHoverArt(badgeTier)!.animation);
    expect(screen.getByRole('img').getAttribute('style')).toBe(style);
    fireEvent.pointerLeave(badge);
    expect(screen.getByRole('img').getAttribute('src')).toBe(original);
    fireEvent.pointerEnter(badge);
    fireEvent.error(document.querySelector('[data-badge-animation]')!);
    expect(screen.getByRole('img').getAttribute('src')).toBe(original);
  });

  it('keeps the same still mounted while loading hover playback without a glow', () => {
    render(<BadgeIcon badgeBalance={500000} />);
    const art = badgeHoverArt('Octopus')!;
    const badge = screen.getByRole('button', { name: 'Octopus' });
    expect(screen.getByRole('img').getAttribute('src')).toBe(art.poster);
    const style = screen.getByRole('img').getAttribute('style');
    fireEvent.pointerEnter(badge);
    expect(document.querySelector('[data-badge-animation]')?.getAttribute('src')).toBe(art.animation);
    expect(screen.getByRole('img').className).not.toContain('drop-shadow');
    expect(screen.getByRole('img').getAttribute('style')).toBe(style);
    fireEvent.pointerLeave(badge);
    expect(screen.getByRole('img').getAttribute('src')).toBe(art.poster);
    expect(screen.getByRole('img').className).not.toContain('drop-shadow');
  });

  it('draws the animation in the same box as the still so hover never resizes the badge', () => {
    render(<BadgeIcon badgeBalance={500000} />);
    const still = screen.getByRole('img').getAttribute('style');
    fireEvent.pointerEnter(screen.getByRole('button'));
    const motion = document.querySelector('[data-badge-animation]')!.getAttribute('style')!;
    for (const prop of ['width', 'height', 'left', 'top']) {
      const read = (css: string) => css.match(new RegExp(`(?:^|;\\s*)${prop}:\\s*([^;]+)`))?.[1];
      expect(read(motion)).toBe(read(still!));
    }
  });

  it('keeps the still image without a glow when reduced motion is enabled', () => {
    reducedMotion = true;
    render(<BadgeIcon badgeBalance={500000} />);
    fireEvent.pointerEnter(screen.getByRole('button'));
    expect(screen.getByRole('img').getAttribute('src')).toBe(badgeHoverArt('Octopus')!.poster);
    expect(screen.getByRole('img').className).not.toContain('drop-shadow');
    expect(document.querySelector('[data-badge-animation]')).toBeNull();
  });

  it('plays on keyboard focus, opens the existing showcase, and stops on blur', () => {
    render(<BadgeIcon badgeBalance={500000} />);
    const badge = screen.getByRole('button');
    fireEvent.focus(badge);
    expect(document.querySelector('[data-badge-animation]')?.getAttribute('src')).toBe(badgeHoverArt('Octopus')!.animation);
    fireEvent.keyDown(badge, { key: 'Enter' });
    expect(openBadgeShowcase).toHaveBeenCalledWith('Octopus', badge, null);
    fireEvent.blur(badge);
    expect(screen.getByRole('img').getAttribute('src')).toBe(badgeHoverArt('Octopus')!.poster);
  });

  it('falls back to the still when the animation fails to load', () => {
    render(<BadgeIcon badgeBalance={500000} />);
    fireEvent.pointerEnter(screen.getByRole('button'));
    fireEvent.error(document.querySelector('[data-badge-animation]')!);
    expect(screen.getByRole('img').getAttribute('src')).toBe(badgeHoverArt('Octopus')!.poster);
  });
});
