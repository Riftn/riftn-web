import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberVisitorMute, useVisitorLiveSound } from './use-visitor-live-sound';

const allow = (state: 'running' | 'suspended') => {
  vi.stubGlobal('AudioContext', class {
    state = state;
    resume = () => Promise.resolve();
    close = () => Promise.resolve();
  });
};
const mount = (on = vi.fn()) => ({ on, ...renderHook(({ enabled, muted }) => useVisitorLiveSound(enabled, muted, on), { initialProps: { enabled: true, muted: true } }) });
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 5)); });

describe('sound on a shared live, without an account', () => {
  beforeEach(() => rememberVisitorMute(false));
  afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

  it('starts with sound where the browser allows it', async () => {
    allow('running');
    const { on, result } = mount();
    await settle();
    expect(on).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it('waits for the first touch where it does not, and only that one', async () => {
    allow('suspended');
    const { on, result } = mount();
    await settle();
    expect(on).not.toHaveBeenCalled();
    expect(result.current).toBe(true);
    act(() => document.body.click());
    act(() => document.body.click());
    expect(on).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it('leaves the speaker button to do its own job', async () => {
    allow('suspended');
    document.body.innerHTML = '<button data-live-sound><i></i></button>';
    const { on } = mount();
    await settle();
    act(() => document.querySelector('i')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(on).not.toHaveBeenCalled();
  });

  it('does not let that touch pause the picture, but a button still works', async () => {
    allow('suspended');
    document.body.innerHTML = '<div data-media-full><video></video><button></button></div>';
    const under = vi.fn();
    document.querySelector('[data-media-full]')!.addEventListener('click', under);
    const first = mount();
    await settle();
    act(() => document.querySelector('video')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(first.on).toHaveBeenCalledTimes(1);
    expect(under).not.toHaveBeenCalled();
    first.unmount();
    const second = mount();
    await settle();
    act(() => document.querySelector('button')!.click());
    expect(second.on).toHaveBeenCalledTimes(1);
    expect(under).toHaveBeenCalledTimes(1);
  });

  it('stays quiet for someone who muted by hand, and for everyone else', async () => {
    allow('running');
    rememberVisitorMute(true);
    const muted = mount();
    await settle();
    expect(muted.on).not.toHaveBeenCalled();
    rememberVisitorMute(false);
    const on = vi.fn();
    renderHook(() => useVisitorLiveSound(false, true, on));
    await settle();
    expect(on).not.toHaveBeenCalled();
  });
});
