import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { YearWorld } from './year-world';

/** A graphics chip that answers when it is told to. */
function chip() {
  const state = { done: false, links: 0, compiled: false, copies: 0 };
  const known: Record<string, unknown> = {
    LINK_STATUS: 'link', SYNC_STATUS: 'sync', SIGNALED: 'yes',
    getExtension: (name: string) => (name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 'compiled' } : null),
    getProgramParameter: (_: unknown, what: string) => (what === 'compiled' ? state.compiled : (state.links++, true)),
    getSyncParameter: () => (state.done ? 'yes' : 'no'),
    fenceSync: () => ({}),
  };
  const gl = new Proxy({}, { get: (_, key: string) => known[key] ?? (/^[A-Z]/.test(key) ? key : () => ({})) });
  const paper = new Proxy({} as Record<string, unknown>, {
    get: (own, key: string) => own[key] ?? (key === 'getImageData' ? (state.copies++, () => ({ data: new Uint8ClampedArray(4e6) })) : () => ({ width: 1, actualBoundingBoxAscent: 1 })),
    set: (own, key: string, value) => { own[key] = value; return true; },
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    if (kind === 'webgl2') return gl as never;
    return Object.assign(Object.create(paper), { canvas: this }) as never;
  });
  return state;
}

describe('the moving picture behind a page of the year', () => {
  let state: ReturnType<typeof chip>;
  let world: YearWorld;
  beforeEach(() => { vi.useFakeTimers({ toFake: ['performance', 'setTimeout'] }); state = chip(); world = YearWorld.make()!; });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('asks for no other picture until the last one is finished', () => {
    expect(world.busy).toBe(false);
    world.follow();
    vi.advanceTimersByTime(40);
    expect(world.busy).toBe(true);
    state.done = true;
    expect(world.busy).toBe(false);
    expect(world.took).toBeGreaterThan(0);
  });

  it('goes on when the chip never says that it is finished', () => {
    world.follow();
    vi.advanceTimersByTime(600);
    expect(world.busy).toBe(false);
  });

  it('asks once whether a scene came out right', () => {
    world.setup('cover', 400, 800, 4, 2);
    const asked = state.links;
    world.setup('cover', 400, 800, 4, 2);
    expect(state.links).toBe(asked);
  });

  it('leaves a scene alone while it is still being prepared', () => {
    world.warm('hours');
    expect(world.check()).toBe(true);
    expect(state.links).toBe(0);
    state.compiled = true;
    while (world.check());
    expect(state.links).toBeGreaterThan(0);
  });

  it('paints a page again, roughly, to see what it covers', () => {
    const paint = vi.fn();
    world.setup('cover', 400, 800, 4, 2);
    world.mark({ paint });
    world.leave();
    expect(paint).toHaveBeenLastCalledWith(expect.anything(), true);
  });
});
