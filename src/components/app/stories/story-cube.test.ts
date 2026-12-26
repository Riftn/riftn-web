import { afterEach, describe, expect, it, vi } from 'vitest';
import { cubeFace, holdCube, turnCube } from './story-cube';

function page() {
  const parent = document.createElement('div');
  const el = document.createElement('div');
  el.id = 'page';
  el.innerHTML = '<video data-story-video class="fit"></video><button id="like">Like</button><audio></audio>';
  parent.appendChild(el);
  document.body.appendChild(parent);
  const animate = vi.fn(() => ({ cancel: vi.fn(), onfinish: null as null | (() => void) }));
  el.animate = animate as unknown as typeof el.animate;
  return { parent, el, animate };
}
afterEach(() => { document.body.innerHTML = ''; });

describe('story cube', () => {
  it('leaves a still, silent face that nobody can tap', () => {
    const { el } = page();
    el.querySelector('video')!.poster = '/still.jpg';
    const face = cubeFace(el)!;
    expect(face.querySelector('video, audio')).toBeNull();
    expect(face.querySelector('img.fit')?.getAttribute('src')).toBe(new URL('/still.jpg', location.href).href);
    expect(face.querySelector('[id]')).toBeNull();
    expect(face.getAttribute('aria-hidden')).toBe('true');
    expect(face.style.pointerEvents).toBe('none');
  });

  it('leaves the background visible when neither frame nor poster exists', () => {
    const { el } = page();
    el.insertAdjacentHTML('afterbegin', '<img data-sv-face src="/face.jpg">');
    const face = cubeFace(el)!;
    expect(face.querySelector('canvas,video')).toBeNull();
    expect(face.querySelector('[data-sv-face]')).not.toBeNull();
  });

  it('falls back to the poster when drawing a decoded frame fails', () => {
    const { el } = page();
    const video = el.querySelector('video')!;
    video.poster = '/poster.jpg';
    Object.defineProperties(video, { videoWidth: { value: 40 }, videoHeight: { value: 60 }, readyState: { value: 2 } });
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => { throw new Error('frame unavailable'); });
    const face = cubeFace(el)!;
    context.mockRestore();
    expect(face.querySelector('img.fit')?.getAttribute('src')).toBe(new URL('/poster.jpg', location.href).href);
  });

  it('turns both faces and takes the old one away when it lands', () => {
    const { parent, el, animate } = page();
    const face = document.createElement('div');
    const turnAway = vi.fn();
    face.animate = turnAway as unknown as typeof face.animate;
    turnCube(el, face, 1);
    expect(face.nextSibling).toBe(el);
    expect((animate.mock.calls as unknown[][])[0][0]).toMatchObject([{ rotate: 'y 90deg' }, { rotate: 'y 0deg' }]);
    expect(turnAway.mock.calls[0][0]).toMatchObject([{ rotate: 'y 0deg' }, { rotate: 'y -90deg' }]);
    expect(parent.style.perspective).not.toBe('');
    animate.mock.results[0].value.onfinish!();
    expect(face.isConnected).toBe(false);
    expect(parent.style.perspective).toBe('');
  });

  it('tidies up when the turn is cut short', () => {
    const { parent, el } = page();
    const face = document.createElement('div');
    face.animate = vi.fn() as unknown as typeof face.animate;
    turnCube(el, face, -1)();
    expect(face.isConnected).toBe(false);
    expect(parent.style.perspective).toBe('');
  });

  it('stays under the finger and goes back when let go early', () => {
    const { el, animate } = page();
    const face = document.createElement('div');
    face.animate = vi.fn() as unknown as typeof face.animate;
    const cube = holdCube(el, face, 1);
    cube.pose(0.25);
    expect(animate).not.toHaveBeenCalled();
    const back = vi.fn();
    cube.land(false, back);
    expect((animate.mock.calls as unknown[][])[0][0]).toMatchObject([{ rotate: 'y 67.5deg' }, { rotate: 'y 90deg' }]);
    animate.mock.results[0].value.onfinish!();
    expect(back).toHaveBeenCalledOnce();
    // The still copy covers the page until it is drawn again.
    expect(face.isConnected).toBe(true);
    cube.cancel();
    expect(face.isConnected).toBe(false);
  });
});
