import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  session: vi.fn(async () => ({ token: 'signed' })), apiCall: vi.fn(async () => undefined),
  status: vi.fn(), insert: vi.fn(), token: vi.fn(), update: vi.fn(), check: vi.fn(),
  join: vi.fn(), leave: vi.fn(), publish: vi.fn(), subscribe: vi.fn(), remove: vi.fn(),
  microphone: vi.fn(), camera: vi.fn(), handlers: {} as Record<string, (...args: any[]) => any>,
  ring: vi.fn(), silence: vi.fn(),
  callPing: vi.fn(), callSubscription: vi.fn(), wallet: 'alice',
}));
vi.mock('@/lib/wallet-session', () => ({ ensureWalletSession: async () => ({ token: 'session' }) }));
vi.mock('@/lib/call-ringtone', () => ({
  primeCallAudio: vi.fn(), startCallRingtone: mocks.ring, stopCallRingtone: mocks.silence,
}));
vi.mock('@/lib/studio/background', () => ({ startBackgroundStage: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: mocks.wallet }) }));
vi.mock('@/lib/api/dehub/core', () => ({ apiCall: mocks.apiCall, getAuthToken: () => null }));
vi.mock('@/lib/wallet-session', () => ({ ensureWalletSession: mocks.session }));
vi.mock('@/utils/simple-call-check', () => ({ simpleCallCheck: mocks.check, debugAllCalls: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/lib/supabase-wallet-client', async () => {
  const { supabase } = await import('@/integrations/supabase/client');
  return { walletScopedClient: () => supabase };
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  functions: { invoke: mocks.token },
  from: () => ({
    insert: () => ({ select: () => ({ single: mocks.insert }) }),
    update: (data: unknown) => ({ eq: (field: string, id: string) => Object.assign(mocks.update(data, field, id), {
        eq: (column: string, status: string) => ({
          select: () => ({ maybeSingle: () => mocks.update(data, field, id, column, status) }),
        }),
      }) }),
    select: () => ({ eq: () => ({ single: mocks.status }) }),
  }),
  channel: () => { const channel = {
    on: (_type: string, _filter: unknown, handler: (...args: any[]) => any) => { mocks.callPing.mockImplementation(handler); return channel; },
    subscribe: (handler: (...args: any[]) => any) => { mocks.callSubscription.mockImplementation(handler); return channel; },
  }; return channel; },
  removeChannel: vi.fn(),
} }));
vi.mock('agora-rtc-sdk-ng', () => ({ default: {
  setLogLevel: vi.fn(),
  createClient: () => ({
    on: (name: string, handler: (...args: any[]) => any) => { mocks.handlers[name] = handler; },
    join: mocks.join, leave: mocks.leave, publish: mocks.publish,
    subscribe: mocks.subscribe, removeAllListeners: mocks.remove,
  }),
  createMicrophoneAudioTrack: mocks.microphone, createCameraVideoTrack: mocks.camera,
} }));
import { startBackgroundStage } from '@/lib/studio/background';
import * as backgrounds from '@/lib/calls/call-background';
import { useCall } from '@/hooks/use-call';
import { visualActivity, createVisualActivity } from '@/lib/visual-activity';

const session = { id: 'call-1', caller_address: 'alice', recipient_address: 'bob', status: 'ringing', call_type: 'video', created_at: new Date().toISOString() };
const track = () => ({ play: vi.fn(), stop: vi.fn(), close: vi.fn(), setMuted: vi.fn() });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }

beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); mocks.handlers = {};
  mocks.wallet = 'alice';
  mocks.status.mockResolvedValue({ data: { status: 'ringing' } });
  mocks.insert.mockResolvedValue({ data: session, error: null });
  mocks.token.mockResolvedValue({ data: { appId: 'app', token: 'token', uid: 1 }, error: null });
  mocks.update.mockResolvedValue({ error: null }); mocks.check.mockResolvedValue(null);
  mocks.join.mockResolvedValue(undefined); mocks.leave.mockResolvedValue(undefined);
  mocks.publish.mockResolvedValue(undefined); mocks.subscribe.mockResolvedValue(undefined);
  mocks.microphone.mockResolvedValue(track()); mocks.camera.mockResolvedValue(track());
});
afterEach(() => { cleanup(); visualActivity.setCall(false, false); vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('restores a saved background before publishing the camera in a voice call', async () => {
  vi.spyOn(backgrounds, 'loadCallBackground').mockReturnValue('blur');
  mocks.insert.mockResolvedValueOnce({ data: { ...session, call_type: 'audio' }, error: null });
  const raw = {} as MediaStreamTrack;
  const processed = { id: 'blurred' } as MediaStreamTrack;
  const camera = { ...track(), getMediaStreamTrack: () => raw, replaceTrack: vi.fn() };
  mocks.camera.mockResolvedValueOnce(camera);
  vi.mocked(startBackgroundStage).mockResolvedValueOnce({ track: processed, stop: vi.fn(), setMode: vi.fn() });
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob'); });
  expect(startBackgroundStage).not.toHaveBeenCalled();
  await act(async () => { await result.current.toggleCamera(); });
  expect(mocks.publish).toHaveBeenCalledWith([camera]);
  expect(camera.replaceTrack).toHaveBeenCalledWith(processed, false);
  expect(camera.replaceTrack.mock.invocationCallOrder[0]).toBeLessThan(mocks.publish.mock.invocationCallOrder.at(-1)!);
});

describe('incoming call query recovery', () => {
  it('shares concurrent startup, subscription and fallback checks, then recovers a ring arriving during the query', async () => {
    const initial = deferred<null>();
    mocks.check.mockReturnValueOnce(initial.promise).mockResolvedValueOnce({
      ...session, caller_address: 'bob', recipient_address: 'alice', created_at: new Date().toISOString(),
    });
    const { result } = renderHook(useCall);
    act(() => { mocks.callSubscription('SUBSCRIBED'); vi.advanceTimersByTime(15_000); });
    expect(mocks.check).toHaveBeenCalledTimes(1);
    act(() => { mocks.callPing({ payload: { id: 'call-1', status: 'ringing' } }); });
    await act(async () => { initial.resolve(null); for (let i = 0; i < 5; i++) await Promise.resolve(); });
    expect(mocks.check).toHaveBeenCalledTimes(2);
    expect(result.current.isIncoming).toBe(true);
  });

  it('skips hidden checks and recovers once on visibility and network recovery', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderHook(useCall);
    act(() => { mocks.callSubscription('SUBSCRIBED'); mocks.callPing({ payload: { status: 'ringing' } }); vi.advanceTimersByTime(30_000); });
    expect(mocks.check).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
    expect(mocks.check).toHaveBeenCalledTimes(1);
  });

  it('discards a previous wallet response without blocking the current wallet query', async () => {
    const alice = deferred<typeof session | null>(); const bob = deferred<typeof session | null>();
    mocks.check.mockReturnValueOnce(alice.promise).mockReturnValueOnce(bob.promise);
    const { result, rerender } = renderHook(useCall);
    mocks.wallet = 'bob'; rerender();
    expect(mocks.check).toHaveBeenCalledTimes(2);
    await act(async () => { alice.resolve({ ...session, recipient_address: 'alice', created_at: new Date().toISOString() }); });
    expect(result.current.currentCall).toBeNull();
    await act(async () => { bob.resolve({ ...session, recipient_address: 'bob', created_at: new Date().toISOString() }); });
    expect(result.current.isIncoming).toBe(true);
  });
});

describe('call media lifecycle', () => {
  it('prepares voice audio during join and publishes only after joining with the latest mute choice', async () => {
    const joining = deferred<void>();
    const microphone = track();
    mocks.insert.mockResolvedValueOnce({ data: { ...session, call_type: 'audio' }, error: null });
    mocks.join.mockReturnValueOnce(joining.promise);
    mocks.microphone.mockResolvedValue(microphone);
    const { result } = renderHook(useCall);
    let starting!: Promise<void>;
    await act(async () => { starting = result.current.startCall('bob'); });
    expect(mocks.join).toHaveBeenCalledTimes(1);
    expect(mocks.microphone).toHaveBeenCalledTimes(1);
    expect(mocks.publish).not.toHaveBeenCalled();
    act(() => { result.current.toggleMute(); });
    await act(async () => { joining.resolve(); await starting; });
    expect(microphone.setMuted).toHaveBeenCalledWith(true);
    expect(mocks.publish).toHaveBeenCalledWith([microphone]);
    expect(microphone.setMuted.mock.invocationCallOrder[0]).toBeLessThan(mocks.publish.mock.invocationCallOrder[0]);
  });

  it('closes the voice microphone if the caller hangs up before join finishes', async () => {
    const joining = deferred<void>();
    const microphone = track();
    mocks.insert.mockResolvedValueOnce({ data: { ...session, call_type: 'audio' }, error: null });
    mocks.join.mockReturnValueOnce(joining.promise);
    mocks.microphone.mockResolvedValue(microphone);
    const { result } = renderHook(useCall);
    let starting!: Promise<void>;
    await act(async () => { starting = result.current.startCall('bob'); });
    expect(mocks.join).toHaveBeenCalledTimes(1);
    await act(async () => { await result.current.endCall(); });
    expect(microphone.close).toHaveBeenCalledTimes(1);
    await act(async () => { joining.resolve(); await starting; });
    expect(mocks.publish).not.toHaveBeenCalled();
    expect(microphone.close).toHaveBeenCalledTimes(1);
  });

  it('discards a late microphone when the voice channel rejects the join', async () => {
    const microphone = deferred<ReturnType<typeof track>>();
    mocks.insert.mockResolvedValueOnce({ data: { ...session, call_type: 'audio' }, error: null });
    mocks.join.mockRejectedValueOnce(new Error('Join rejected'));
    mocks.microphone.mockReturnValueOnce(microphone.promise);
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob'); });
    const lateTrack = track();
    await act(async () => { microphone.resolve(lateTrack); });
    expect(lateTrack.close).toHaveBeenCalledTimes(1);
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it.each(['resolve', 'reject'])('ignores stale speaker selection on voice track replacement (%s)', async outcome => {
    mocks.insert.mockResolvedValueOnce({ data: { ...session, call_type: 'audio' }, error: null });
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob'); });
    await act(async () => { await result.current.setPlaybackDevice('headset'); });
    const routing = deferred<void>();
    const old = { ...track(), setPlaybackDevice: vi.fn(async () => {
      await routing.promise;
      if (outcome === 'reject') throw new Error('Old track detached');
    }) };
    const next = { ...track(), setPlaybackDevice: vi.fn().mockResolvedValue(undefined) };
    let pending!: Promise<void>;
    await act(async () => { pending = mocks.handlers['user-published']({ uid: 42, audioTrack: old }, 'audio'); });
    expect(old.setPlaybackDevice).toHaveBeenCalledWith('headset');
    act(() => { mocks.handlers['user-unpublished']({ uid: 42 }, 'audio'); });
    await act(async () => { await mocks.handlers['user-published']({ uid: 42, audioTrack: next }, 'audio'); });
    expect(next.setPlaybackDevice).toHaveBeenCalledWith('headset');
    expect(next.play).toHaveBeenCalledTimes(1);
    await advance(2000);
    await act(async () => { routing.resolve(); await pending; });
    expect(old.play).not.toHaveBeenCalled();
    expect(next.stop).not.toHaveBeenCalled();
    expect(result.current.playbackDevice).toBe('headset');
  });

  it.each(['resolve', 'reject'])('ignores a delayed subscription after a voice peer reconnects (%s)', async outcome => {
    mocks.insert.mockResolvedValueOnce({ data: { ...session, call_type: 'audio' }, error: null });
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob'); });
    act(() => { mocks.handlers['user-joined']({ uid: 42 }); });
    const subscription = deferred<void>();
    const old = track();
    const next = track();
    mocks.subscribe.mockImplementationOnce(async () => {
      await subscription.promise;
      if (outcome === 'reject') throw new Error('Stale subscription');
    });
    const pending = mocks.handlers['user-published']({ uid: 42, audioTrack: old }, 'audio');
    act(() => { mocks.handlers['user-left']({ uid: 42 }, 'ServerTimeOut'); });
    await advance(1000);
    act(() => { mocks.handlers['user-joined']({ uid: 42 }); });
    await act(async () => { await mocks.handlers['user-published']({ uid: 42, audioTrack: next }, 'audio'); });
    expect(next.play).toHaveBeenCalledTimes(1);
    await act(async () => { subscription.resolve(); await pending; });
    expect(old.play).not.toHaveBeenCalled();
    expect(result.current.isCallActive).toBe(true);
    await act(async () => { await result.current.endCall(); });
    expect(next.stop).toHaveBeenCalledTimes(1);
  });

  it('stops the previous voice track before starting its replacement', async () => {
    mocks.insert.mockResolvedValueOnce({ data: { ...session, call_type: 'audio' }, error: null });
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob'); });
    const old = track();
    const next = track();
    await act(async () => { await mocks.handlers['user-published']({ uid: 42, audioTrack: old }, 'audio'); });
    await act(async () => { await mocks.handlers['user-published']({ uid: 42, audioTrack: next }, 'audio'); });
    expect(old.stop).toHaveBeenCalledTimes(1);
    expect(old.stop.mock.invocationCallOrder[0]).toBeLessThan(next.play.mock.invocationCallOrder[0]);
    expect(next.play).toHaveBeenCalledTimes(1);
  });

  it('keeps audio selections made before answering and connects to a silent peer', async () => {
    mocks.check.mockResolvedValueOnce({
      ...session, call_type: 'audio', caller_address: 'bob', recipient_address: 'alice', created_at: new Date().toISOString(),
    });
    mocks.update.mockResolvedValue({ data: { id: session.id }, error: null });
    const microphone = track();
    mocks.microphone.mockResolvedValue(microphone);
    const { result } = renderHook(useCall);
    await act(async () => { await Promise.resolve(); });
    expect(result.current.isIncoming).toBe(true);
    expect(mocks.ring).toHaveBeenCalledTimes(1);
    expect(mocks.ring.mock.invocationCallOrder[0]).toBeLessThan(mocks.update.mock.invocationCallOrder[0]);
    await act(async () => {
      result.current.toggleMute();
      expect(await result.current.setPlaybackDevice('speaker-device')).toBe(true);
    });
    expect(mocks.microphone).not.toHaveBeenCalled();

    await act(async () => { await result.current.acceptCall(); });
    expect(mocks.silence).toHaveBeenCalledTimes(1);
    expect(microphone.setMuted).toHaveBeenCalledWith(true);
    expect(microphone.setMuted.mock.invocationCallOrder[0]).toBeLessThan(mocks.publish.mock.invocationCallOrder[0]);
    act(() => { mocks.handlers['user-joined']({ uid: 2 }); });
    expect(result.current.isCallActive).toBe(true);
    const remote = { audioTrack: { ...track(), setPlaybackDevice: vi.fn().mockResolvedValue(undefined) } };
    await act(async () => { await mocks.handlers['user-published'](remote, 'audio'); });
    expect(remote.audioTrack.setPlaybackDevice).toHaveBeenCalledWith('speaker-device');
    expect(remote.audioTrack.setPlaybackDevice.mock.invocationCallOrder[0]).toBeLessThan(remote.audioTrack.play.mock.invocationCallOrder[0]);

    await act(async () => { await result.current.endCall(); });
    expect(result.current.isMuted).toBe(false);
    expect(result.current.playbackDevice).toBe('');
  });

  it('ends a session created after the user hangs up, without starting media', async () => {
    const insertion = deferred<{ data: typeof session; error: null }>();
    mocks.insert.mockReturnValue(insertion.promise);
    const { result } = renderHook(useCall);
    let starting!: Promise<void>;
    act(() => { starting = result.current.startCall('bob', 'video'); });
    await act(async () => { await result.current.endCall(); });
    await act(async () => { insertion.resolve({ data: session, error: null }); await starting; });
    expect(result.current.currentCall).toBeNull();
    expect(mocks.token).not.toHaveBeenCalled();
    expect(mocks.apiCall).not.toHaveBeenCalledWith('/api/push/call-ring', expect.anything());
    expect(mocks.update).toHaveBeenCalledWith({ status: 'ended' }, 'id', session.id);
  });

  it('previews the camera while ringing and closes both tracks when cancelled during microphone setup', async () => {
    const microphone = deferred<ReturnType<typeof track>>();
    const camera = track();
    mocks.microphone.mockReturnValue(microphone.promise);
    mocks.camera.mockResolvedValue(camera);
    const { result } = renderHook(useCall);
    const preview = document.createElement('div');
    act(() => result.current.attachLocalVideo(preview));
    let starting!: Promise<void>;
    await act(async () => { starting = result.current.startCall('bob', 'video'); for (let i = 0; i < 10; i++) await Promise.resolve(); });
    expect(mocks.session).toHaveBeenCalledWith('alice', { preferCached: true });
    expect(mocks.apiCall).toHaveBeenCalledWith('/api/push/call-ring', {
      method: 'POST', body: { sessionId: session.id, walletSession: 'signed' }, requiresAuth: true,
    });
    expect(mocks.microphone).toHaveBeenCalledTimes(1);
    expect(mocks.camera.mock.invocationCallOrder[0]).toBeLessThan(mocks.join.mock.invocationCallOrder[0]);
    expect(result.current.isRinging).toBe(true);
    expect(camera.play).toHaveBeenCalledWith(preview);
    await act(async () => { await result.current.endCall(); });
    const lateTrack = track();
    await act(async () => { microphone.resolve(lateTrack); await starting; });
    expect(camera.close).toHaveBeenCalledTimes(1);
    expect(lateTrack.close).toHaveBeenCalledTimes(1);
    expect(mocks.publish).not.toHaveBeenCalled();
    expect(mocks.leave).toHaveBeenCalled();
  });

  it('keeps the warning until connected and preserves the call clock', async () => {
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob', 'audio'); });
    act(() => { mocks.handlers['user-joined']({ uid: 42 }); });
    const startedAt = result.current.callStartedAt;
    const change = mocks.handlers['connection-state-change'];
    act(() => { change('RECONNECTING'); });
    expect(result.current.isReconnecting).toBe(true);
    act(() => { change('CONNECTING'); });
    expect(result.current.isReconnecting).toBe(true);
    act(() => { change('CONNECTED'); });
    expect(result.current.isReconnecting).toBe(false);
    expect(result.current.callStartedAt).toBe(startedAt);
  });

  it('keeps one start time across audio/video publications and does not render on each second', async () => {
    let renders = 0;
    const { result } = renderHook(() => { renders++; return useCall(); });
    await act(async () => { await result.current.startCall('bob', 'video'); });
    const remote = { audioTrack: track(), videoTrack: track() };
    await act(async () => { await mocks.handlers['user-published'](remote, 'audio'); });
    const startedAt = result.current.callStartedAt;
    await act(async () => { vi.advanceTimersByTime(2000); await Promise.resolve(); });
    await act(async () => { await mocks.handlers['user-published'](remote, 'video'); });
    expect(result.current.callStartedAt).toBe(startedAt);
    const settledRenders = renders;
    await act(async () => { vi.advanceTimersByTime(10_000); await Promise.resolve(); });
    expect(renders).toBe(settledRenders);
    await act(async () => { mocks.handlers['user-left'](); await Promise.resolve(); });
    expect(result.current.currentCall).toBeNull();
    expect(remote.audioTrack.stop).toHaveBeenCalled();
    expect(remote.videoTrack.stop).toHaveBeenCalled();
    expect(mocks.remove).toHaveBeenCalled();
  });

  it('resumes only interrupted call video when the tab becomes visible again', async () => {
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob', 'video'); });
    await act(async () => { await mocks.handlers['user-published']({ videoTrack: track() }, 'video'); });
    const self = document.createElement('div');
    const peer = document.createElement('div');
    result.current.attachLocalVideo(self);
    result.current.attachRemoteVideo(peer);
    const local = self.appendChild(document.createElement('video'));
    const remote = peer.appendChild(document.createElement('video'));
    vi.spyOn(local, 'paused', 'get').mockReturnValue(false);
    const paused = vi.spyOn(remote, 'paused', 'get').mockReturnValue(false);
    const localPlay = vi.spyOn(local, 'play').mockResolvedValue(undefined);
    const remotePlay = vi.spyOn(remote, 'play').mockResolvedValue(undefined);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    paused.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(remotePlay).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(remotePlay).toHaveBeenCalledTimes(1);
    expect(localPlay).not.toHaveBeenCalled();
    expect(mocks.join).toHaveBeenCalledTimes(1);
    expect(mocks.leave).not.toHaveBeenCalled();
  });

  it('reattaches video to the restored call screen after minimizing', async () => {
    const local = track(); const remote = track();
    mocks.camera.mockResolvedValue(local);
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob', 'video'); });
    const first = document.createElement('div');
    Object.assign(result.current.remoteVideoRef, { current: first });
    await act(async () => { await mocks.handlers['user-published']({ videoTrack: remote }, 'video'); });
    expect(remote.play).toHaveBeenLastCalledWith(first);
    act(() => { result.current.minimizeCall(); });
    const restored = document.createElement('div');
    Object.assign(result.current.remoteVideoRef, { current: restored });
    Object.assign(result.current.localVideoRef, { current: restored });
    act(() => { result.current.maximizeCall(); });
    expect(remote.play).toHaveBeenLastCalledWith(restored);
    expect(local.play).toHaveBeenLastCalledWith(restored);
  });

  it('attaches a call video surface that mounts after the remote publication', async () => {
    const remote = track();
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.startCall('bob', 'video'); });
    await act(async () => { await mocks.handlers['user-published']({ videoTrack: remote }, 'video'); });
    const lateSurface = document.createElement('div');
    result.current.attachRemoteVideo(lateSurface);
    expect(remote.play).toHaveBeenLastCalledWith(lateSurface);
  });
});

it('suspends immediately and resumes only after focus settles, keeping feed paused for minimized calls', () => {
  const activity = createVisualActivity();
  activity.setCall(true, true);
  expect(activity.isVisualActive()).toBe(false);
  activity.setCall(true, false);
  vi.advanceTimersByTime(250);
  expect(activity.isVisualActive()).toBe(true);
  expect(activity.isFeedPlaybackAllowed()).toBe(false);
  activity.setCall(false, false);
  activity.setFocused(false); activity.setFocused(true);
  vi.advanceTimersByTime(249);
  expect(activity.isFeedPlaybackAllowed()).toBe(false);
  vi.advanceTimersByTime(1);
  expect(activity.isFeedPlaybackAllowed()).toBe(true);
  activity.dispose();
});

async function renderIncomingDirectCall() {
  const incoming = { ...session, caller_address: 'bob', recipient_address: 'alice', created_at: new Date().toISOString() };
  mocks.check.mockResolvedValueOnce(incoming);
  const view = renderHook(useCall);
  await act(async () => { await Promise.resolve(); });
  expect(view.result.current.isIncoming).toBe(true);
  return view;
}

it('does not join or end a ring that is already closed or answered elsewhere', async () => {
  const { result } = await renderIncomingDirectCall();
  mocks.update.mockResolvedValue({ data: null, error: null });
  await act(async () => { await result.current.acceptCall(); });
  expect(mocks.update).toHaveBeenCalledWith({ status: 'connected' }, 'id', session.id, 'status', 'ringing');
  expect(mocks.update).not.toHaveBeenCalledWith({ status: 'ended' }, 'id', session.id);
  expect(mocks.join).not.toHaveBeenCalled();
  expect(result.current.currentCall).toBeNull();
});

it('cleans up an answered direct call when the peer never joins', async () => {
  const { result } = await renderIncomingDirectCall();
  mocks.update.mockResolvedValue({ data: { id: session.id }, error: null });
  await act(async () => { await result.current.acceptCall(); });
  expect(result.current.isConnecting).toBe(true);
  await act(async () => { vi.advanceTimersByTime(30_000); await Promise.resolve(); });
  expect(result.current.currentCall).toBeNull();
  expect(mocks.leave).toHaveBeenCalled();
});

describe('incoming phone ring', () => {
  it('keeps the tab alert when Web Audio is unavailable', async () => {
    const ring = await vi.importActual<typeof import('@/lib/call-ringtone')>('@/lib/call-ringtone');
    const original = document.title;
    vi.stubGlobal('AudioContext', undefined);
    try {
      ring.startCallRingtone('Incoming call');
      vi.advanceTimersByTime(1000);
      expect(document.title).toBe('Incoming call');
    } finally {
      ring.stopCallRingtone();
      vi.unstubAllGlobals();
    }
    expect(document.title).toBe(original);
  });

  it('schedules one double ring immediately and disconnects it on stop', async () => {
    const ring = await vi.importActual<typeof import('@/lib/call-ringtone')>('@/lib/call-ringtone');
    const start = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('AudioContext', class {
      currentTime = 0;
      state = 'running';
      resume = async () => {};
      createGain = () => ({
        connect: vi.fn(), disconnect, gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      });
      createOscillator = () => ({ frequency: { value: 0 }, start, stop: vi.fn(), connect: vi.fn() });
    });
    try {
      ring.startCallRingtone('Incoming call');
      ring.startCallRingtone('Incoming call');
      expect(start.mock.calls).toEqual([[0], [0], [0.6], [0.6]]);
    } finally {
      ring.stopCallRingtone();
      vi.unstubAllGlobals();
    }
    expect(disconnect).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3000);
    expect(start).toHaveBeenCalledTimes(4);
  });
});

async function advance(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

it('lets a late answer finish joining after the ringing deadline', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob', 'video'); });
  expect(result.current.peerReached).toBe(false);
  mocks.status.mockResolvedValue({ data: { status: 'ringing', signaling_data: { delivered_at: 'received' } } });
  await advance(37_500);
  expect(result.current.peerReached).toBe(true);
  mocks.status.mockResolvedValue({ data: { status: 'connected' } });
  await advance(1500);
  await advance(2000);
  expect(result.current.currentCall?.status).toBe('connected');
  expect(result.current.isCallActive).toBe(false);
  act(() => { mocks.handlers['user-joined']({ uid: 42 }); });
  await advance(30_000);
  expect(result.current.isCallActive).toBe(true);
});

it('keeps an answer received between the last poll and the ringing deadline', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob'); });
  await advance(39_500);
  mocks.status.mockResolvedValue({ data: { status: 'connected' } });
  await advance(500);
  expect(result.current.currentCall?.status).toBe('connected');
  act(() => { mocks.handlers['user-joined']({ uid: 42 }); });
  await advance(30_000);
  expect(result.current.isCallActive).toBe(true);
});

it('checks for an answer when local setup consumes the whole ring window', async () => {
  const token = deferred<{ data: { appId: string; token: string; uid: number }; error: null }>();
  mocks.token.mockReturnValueOnce(token.promise);
  const { result } = renderHook(useCall);
  let starting!: Promise<void>;
  await act(async () => { starting = result.current.startCall('bob'); });
  await advance(40_000);
  mocks.status.mockResolvedValue({ data: { status: 'connected' } });
  await act(async () => { token.resolve({ data: { appId: 'app', token: 'token', uid: 1 }, error: null }); await starting; });
  await advance(1);
  expect(result.current.currentCall?.status).toBe('connected');
});

it('ignores a stale deadline response once the peer has joined', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob'); });
  await advance(39_500);
  const last = deferred<{ data: { status: string } }>();
  mocks.status.mockReturnValue(last.promise);
  await advance(500);
  act(() => { mocks.handlers['user-joined']({ uid: 42 }); });
  await act(async () => { last.resolve({ data: { status: 'ended' } }); });
  await advance(1500);
  expect(result.current.isCallActive).toBe(true);
});

it('bounds the final status check and ignores its result after timeout', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob'); });
  await advance(39_500);
  const last = deferred<{ data: { status: string } }>();
  mocks.status.mockReturnValue(last.promise);
  await advance(500);
  expect(result.current.currentCall?.status).toBe('ringing');
  await advance(1500);
  expect(result.current.callSummary?.outcome).toBe('no_answer');
  await act(async () => { last.resolve({ data: { status: 'connected' } }); });
  expect(result.current.currentCall).toBeNull();
});

it('bounds media setup even when every poll returns connected', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob', 'video'); });
  mocks.status.mockResolvedValue({ data: { status: 'connected' } });
  await advance(1500);
  await advance(29_999);
  expect(result.current.currentCall).toBeTruthy();
  await advance(1);
  expect(result.current.currentCall).toBeNull();
});

it('catches a missed hangup during media setup', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob', 'video'); });
  mocks.status.mockResolvedValue({ data: { status: 'connected' } });
  await advance(1500);
  mocks.status.mockResolvedValue({ data: { status: 'ended' } });
  await advance(1500);
  expect(result.current.currentCall).toBeNull();
});

it('still times out an unanswered call at the ringing deadline', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob', 'video'); });
  await advance(39_999);
  expect(result.current.currentCall?.status).toBe('ringing');
  await advance(1);
  expect(result.current.callSummary?.outcome).toBe('no_answer');
});

it('keeps the original call clock when a timed-out peer rejoins', async () => {
  const { result, rerender } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob', 'video'); });
  const peer = { uid: 42 };
  act(() => { mocks.handlers['user-joined'](peer); });
  const started = result.current.callStartedAt;
  act(() => { mocks.handlers['user-left'](peer, 'ServerTimeOut'); });
  rerender();
  expect(result.current.isReconnecting).toBe(true);
  await advance(5000);
  act(() => { mocks.handlers['user-joined'](peer); });
  await advance(30_000);
  expect(result.current.isReconnecting).toBe(false);
  expect(result.current.callStartedAt).toBe(started);
  expect(result.current.isCallActive).toBe(true);
  act(() => { mocks.handlers['user-left'](peer, 'Quit'); });
  expect(result.current.currentCall).toBeNull();
});

it('ends the call when a timed-out peer never returns', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob', 'video'); });
  const peer = { uid: 42 };
  act(() => { mocks.handlers['user-joined'](peer); });
  act(() => { mocks.handlers['user-left'](peer, 'ServerTimeOut'); });
  await advance(29_999);
  expect(result.current.isCallActive).toBe(true);
  await advance(1);
  expect(result.current.currentCall).toBeNull();
});

it('still treats a remote end before acceptance as a decline', async () => {
  const { result } = renderHook(useCall);
  await act(async () => { await result.current.startCall('bob', 'video'); });
  mocks.status.mockResolvedValue({ data: { status: 'ended' } });
  await advance(1500);
  expect(result.current.currentCall).toBeNull();
  expect(result.current.callSummary?.outcome).toBe('declined');
});
