import { describe, expect, it, vi } from 'vitest';
import { createLocalPublisher, type LocalKind } from './local-publisher';

type FakeTrack = { name: string; close: () => void };
const source = (id: string) => ({ id, readyState: 'live' }) as unknown as MediaStreamTrack;

function setup() {
  const log: string[] = [];
  const onLink = new Set<string>();
  const wait = () => new Promise((r) => setTimeout(r, 1));
  const link = {
    create: (kind: LocalKind, s: MediaStreamTrack): FakeTrack => ({ name: `${kind}:${s.id}`, close: vi.fn() }),
    publish: vi.fn(async (t: FakeTrack) => {
      if ([...onLink].some((n) => n.split(':')[0] === t.name.split(':')[0])) throw new Error('second track of a kind');
      await wait(); onLink.add(t.name); log.push(`+${t.name}`);
    }),
    unpublish: vi.fn(async (t: FakeTrack) => { await wait(); onLink.delete(t.name); log.push(`-${t.name}`); }),
  };
  return { log, onLink, link, publisher: createLocalPublisher<FakeTrack>(link) };
}

describe('createLocalPublisher', () => {
  it('leaves the camera alone when only the microphone changes', async () => {
    const { log, publisher } = setup();
    const cam = source('cam');
    const mic = source('mic');
    await publisher.set({ video: cam, audio: mic });
    await publisher.set({ video: cam, audio: null });
    await publisher.set({ video: cam, audio: mic });
    expect(log).toEqual(['+video:cam', '+audio:mic', '-audio:mic', '+audio:mic']);
  });

  it('ends where the last of several quick taps left it', async () => {
    const { onLink, publisher } = setup();
    const cam = source('cam');
    const mic = source('mic');
    await Promise.all([
      publisher.set({ video: cam, audio: mic }),
      publisher.set({ video: null, audio: mic }),
      publisher.set({ video: cam, audio: null }),
      publisher.set({ video: null, audio: mic }),
    ]);
    expect([...onLink]).toEqual(['audio:mic']);
  });

  it('says when a send fails, and can try again', async () => {
    const { onLink, link, publisher } = setup();
    const cam = source('cam');
    link.publish.mockRejectedValueOnce(new Error('no'));
    await expect(publisher.set({ video: cam, audio: null })).rejects.toThrow('no');
    await publisher.set({ video: cam, audio: null });
    expect([...onLink]).toEqual(['video:cam']);
  });

  it('takes everything off the link when closed', async () => {
    const { onLink, publisher } = setup();
    void publisher.set({ video: source('cam'), audio: source('mic') });
    await publisher.close();
    expect(onLink.size).toBe(0);
  });
});
