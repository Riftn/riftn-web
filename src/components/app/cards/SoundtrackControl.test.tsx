import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SoundtrackControl } from './SoundtrackControl';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('keeps five bars in the same corner button through play and pause', () => {
  const toggle = vi.fn();
  const control = (playing: boolean) => <SoundtrackControl layout="corner" title="Song"
    playing={playing} loading={false} error={false} toggle={toggle} />;
  const view = render(control(false));
  const button = screen.getByRole('button');
  expect(button.querySelectorAll('.photo-bars b')).toHaveLength(5);
  fireEvent.click(button);
  expect(toggle).toHaveBeenCalledOnce();
  view.rerender(control(true));
  expect(button.querySelector('[data-active="true"]')).toBeTruthy();
  view.rerender(control(false));
  expect(button.querySelector('[data-active="false"]')).toBeTruthy();
});

beforeEach(() => { vi.stubGlobal('PointerEvent', MouseEvent); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** A playing 40 s song in the docked bar, its seek line laid out 200 px wide from x = 100. */
function renderPlaying(url?: string, at = 4) {
  const el = document.createElement('audio');
  Object.defineProperty(el, 'duration', { configurable: true, value: 40 });
  el.currentTime = at;
  const photo = { click: vi.fn(), pointerDown: vi.fn() };
  render(
    <div onClick={photo.click} onPointerDown={photo.pointerDown}>
      <SoundtrackControl title="Song" url={url} playing loading={false} error={false} toggle={vi.fn()} audioRef={{ current: el }} layout="bar" />
    </div>,
  );
  const wave = screen.getByRole('slider');
  wave.getBoundingClientRect = () => ({ left: 100, width: 200, right: 300, top: 0, bottom: 30, height: 30, x: 100, y: 0, toJSON: () => ({}) });
  return { el, wave, photo };
}

it('seeks the song when the wave is dragged, without the photo seeing it', () => {
  const { el, wave, photo } = renderPlaying();
  fireEvent.pointerDown(wave, { clientX: 150, pointerId: 1 });
  fireEvent.pointerMove(wave, { clientX: 250, pointerId: 1 });
  expect(el.currentTime).toBe(4);
  fireEvent.pointerUp(wave, { clientX: 250, pointerId: 1 });
  fireEvent.click(wave);
  expect(el.currentTime).toBe(30);
  expect(photo.pointerDown).not.toHaveBeenCalled();
  expect(photo.click).not.toHaveBeenCalled();
});

it('seeks from the keyboard', () => {
  const { el, wave } = renderPlaying();
  fireEvent.keyDown(wave, { key: 'ArrowRight' });
  expect(el.currentTime).toBe(9);
  fireEvent.keyDown(wave, { key: 'Home' });
  expect(el.currentTime).toBe(0);
});

it("shows and seeks the post's part of the song, not the whole song", () => {
  const { el, wave } = renderPlaying('https://x/a.wav#t=10&end=30', 15);
  expect(wave.getAttribute('aria-valuemax')).toBe('20');
  expect(wave.getAttribute('aria-valuenow')).toBe('5');
  fireEvent.pointerDown(wave, { clientX: 200, pointerId: 1 });
  fireEvent.pointerUp(wave, { clientX: 200, pointerId: 1 });
  expect(el.currentTime).toBe(20);
});
