import { afterEach, describe, expect, it, vi } from 'vitest';
import { glassParts, revealGlass } from './glass-reveal';

const page = (html: string) => {
  document.body.innerHTML = `<div id="root">${html}</div>`;
  const root = document.getElementById('root')!;
  const animated: { id: string; first: Keyframe }[] = [];
  document.querySelectorAll<HTMLElement>('#root, #root *').forEach((el) => {
    el.animate = vi.fn((frames: Keyframe[]) => { animated.push({ id: el.id, first: frames[0] }); return {} as Animation; }) as unknown as HTMLElement['animate'];
  });
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => ({
    display: (el as HTMLElement).dataset.display ?? 'block',
    backdropFilter: (el as HTMLElement).dataset.glass === undefined ? 'none' : 'blur(24px)',
  }) as CSSStyleDeclaration);
  return { root, animated };
};
const ids = (els: Element[] = []) => els.map((el) => el.id);

afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('fading a page in with its glass whole', () => {
  it('leaves a page without glass to the plain fade', () => {
    expect(glassParts(page('<p id="a">Words</p>').root)).toBeNull();
  });

  it('finds the panels, and what stands beside them', () => {
    const { root } = page('<h1 id="title"></h1><div id="list"><div id="card" data-glass><p id="words"></p></div><p id="note"></p></div><div id="gone" data-display="none" data-glass></div>');
    const parts = glassParts(root);
    expect(ids(parts?.glass)).toEqual(['card']);
    expect(ids(parts?.plain).sort()).toEqual(['note', 'title']);
  });

  it('never fades a panel or anything around it, only what is on it', () => {
    const { root, animated } = page('<h1 id="title"></h1><div id="list"><div id="card" data-glass><p id="words"></p></div></div>');
    revealGlass(glassParts(root)!, 320);
    const faded = animated.filter((a) => a.first.opacity === 0.01).map((a) => a.id).sort();
    expect(faded).toEqual(['title', 'words']);
    expect(animated.find((a) => a.id === 'card')?.first).toMatchObject({ backdropFilter: 'blur(0px) saturate(1)' });
  });

  it('stays out of the way for people who asked for less motion', () => {
    const { root } = page('<div id="card" data-glass></div>');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    expect(glassParts(root)).toBeNull();
  });
});
