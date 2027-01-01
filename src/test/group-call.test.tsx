import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const GROUP = '11111111-2222-3333-4444-555555555555';
const ME = '0xabcdef0123456789abcdef0123456789abcdef01';

const mocks = vi.hoisted(() => ({
  session: vi.fn(async () => ({ token: 'signed' })), apiCall: vi.fn(async () => undefined),
  camera: vi.fn(), sync: () => {},
  token: vi.fn(), join: vi.fn(), leave: vi.fn(), publish: vi.fn(), subscribe: vi.fn(),
  insert: vi.fn(), update: vi.fn(), track: vi.fn(), untrack: vi.fn(), presence: {} as Record<string, unknown[]>,
  handlers: {} as Record<string, (...args: any[]) => any>,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: ME }) }));
vi.mock('@/lib/api/dehub/core', () => ({ apiCall: mocks.apiCall, getAuthToken: () => 'fixture' }));
vi.mock('@/lib/wallet-session', () => ({ ensureWalletSession: mocks.session }));
vi.mock('@/utils/simple-call-check', () => ({ simpleCallCheck: () => Promise.resolve(null), debugAllCalls: vi.fn() }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock('@/lib/supabase-wallet-client', async () => {
  const { supabase } = await import('@/integrations/supabase/client');
  return { walletScopedClient: () => supabase };
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  functions: { invoke: mocks.token },
  from: () => ({
    insert: (rows: unknown) => ({ select: () => mocks.insert(rows) }),
    update: (data: unknown) => {
      const chain: any = { eq: () => chain, in: (_f: string, ids: string[]) => { mocks.update(data, ids); return chain; }, then: (r: any) => Promise.resolve({ error: null }).then(r) };
      return chain;
    },
  }),
  channel: () => {
    const channel: any = {
      on: (type: string, _filter: unknown, handler: () => void) => {
        if (type === 'presence') mocks.sync = handler;
        return channel;
      },
      subscribe: (cb?: (status: string) => void) => { cb?.('SUBSCRIBED'); return channel; },
      presenceState: () => mocks.presence,
      track: mocks.track,
      untrack: mocks.untrack,
    };
    return channel;
  },
  removeChannel: vi.fn(),
} }));
vi.mock('agora-rtc-sdk-ng', () => ({ default: {
  setLogLevel: vi.fn(),
  createClient: () => ({
    on: (name: string, handler: (...args: any[]) => any) => { mocks.handlers[name] = handler; },
    join: mocks.join, leave: mocks.leave, publish: mocks.publish, subscribe: mocks.subscribe,
    removeAllListeners: vi.fn(), enableAudioVolumeIndicator: vi.fn(),
  }),
  createMicrophoneAudioTrack: () => Promise.resolve({ play: vi.fn(), stop: vi.fn(), close: vi.fn(), setMuted: vi.fn() }),
  createCameraVideoTrack: mocks.camera,
} }));
import { useCall } from '@/hooks/use-call';
import { __resetChannelLeases } from '@/lib/realtime-channel-lease';
import { PUBLIC_CHAT_CALL_ID, groupCallUid, GROUP_CALL_MAX_PEOPLE, GROUP_CALL_MAX_CAMERAS } from '@/lib/group-call';
import { toast } from 'sonner';
import { visualActivity } from '@/lib/visual-activity';
import { callScreenUid } from '@/lib/calls/screen-share';

/** A wallet of its own for each person, and so a uid of its own. */
const person = (i: number) => `0x${(2 * (i + 10)).toString(16).padStart(8, '0')}${'0'.repeat(32)}`;
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); mocks.handlers = {}; mocks.presence = {};
  __resetChannelLeases();
  mocks.camera.mockResolvedValue({ play: vi.fn(), stop: vi.fn(), close: vi.fn(), setMuted: vi.fn() });
  mocks.token.mockResolvedValue({ data: { appId: 'app', token: 'token' }, error: null });
  mocks.join.mockResolvedValue(undefined); mocks.leave.mockResolvedValue(undefined);
  mocks.publish.mockResolvedValue(undefined); mocks.subscribe.mockResolvedValue(undefined);
  mocks.insert.mockResolvedValue({ data: [{ id: 'ring-1' }, { id: 'ring-2' }], error: null });
});
afterEach(() => { cleanup(); visualActivity.setCall(false, false); vi.clearAllTimers(); vi.useRealTimers(); });

describe('group calls', () => {
  it('rings every other member, joins the group room under the wallet uid and announces itself', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.startGroupCall({ id: GROUP, name: 'Friends' }, [ME, '0xB', '0xc', '0xb'], 'audio');
      await flush();
    });
    expect(mocks.session).toHaveBeenCalledWith(ME, { preferCached: true });
    for (const sessionId of ['ring-1', 'ring-2']) {
      expect(mocks.apiCall).toHaveBeenCalledWith('/api/push/call-ring', {
        method: 'POST', body: { sessionId, walletSession: 'signed' }, requiresAuth: true,
      });
    }
    const rows = mocks.insert.mock.calls[0][0] as Array<Record<string, string>>;
    expect(rows.map(row => row.recipient_address)).toEqual(['0xb', '0xc']);
    expect(rows.every(row => row.group_id === GROUP && row.group_name === 'Friends' && row.status === 'ringing')).toBe(true);
    const uid = groupCallUid(ME);
    expect(mocks.token.mock.calls[0][1].body).toMatchObject({ channelName: `group-call-${GROUP}`, uid });
    expect(mocks.join).toHaveBeenCalledWith('app', `group-call-${GROUP}`, 'token', uid);
    expect(mocks.track).toHaveBeenLastCalledWith({ uid, wallet: ME, type: 'audio', cam: false });
    expect(result.current.isGroupCall).toBe(true);
    expect(result.current.isRinging).toBe(true);
  });

  it('stays up while others remain, ends when the last one leaves, and never cancels answered rings', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.startGroupCall({ id: GROUP, name: 'Friends' }, [ME, '0xb', '0xc'], 'audio');
      await flush();
    });
    act(() => { mocks.handlers['user-joined']({ uid: 7 }); mocks.handlers['user-joined']({ uid: 9 }); });
    expect(result.current.isCallActive).toBe(true);
    expect(result.current.groupParticipants.map(p => p.uid)).toEqual([7, 9]);
    act(() => { mocks.handlers['user-left']({ uid: 7 }); });
    expect(result.current.currentCall).not.toBeNull();
    await act(async () => { mocks.handlers['user-left']({ uid: 9 }); await flush(); });
    expect(result.current.currentCall).toBeNull();
    expect(result.current.callSummary).toMatchObject({ outcome: 'ended', groupName: 'Friends' });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('shows a screen shared into the room on its own, never as a person, and drops it when sharing stops', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.startGroupCall({ id: GROUP, name: 'Friends' }, [ME, '0xb'], 'video');
      await flush();
    });
    act(() => { mocks.handlers['user-joined']({ uid: 7 }); });
    const screenUid = callScreenUid('0x00000000000000000000000000000000000000b7');
    const screenTrack = { play: vi.fn(), stop: vi.fn() };
    await act(async () => {
      mocks.handlers['user-joined']({ uid: screenUid });
      await mocks.handlers['user-published']({ uid: screenUid, videoTrack: screenTrack }, 'video');
      await flush();
    });
    expect(result.current.groupParticipants.map(p => p.uid)).toEqual([7]);
    expect(result.current.groupScreen).toEqual({ uid: screenUid, wallet: null });
    const stage = document.createElement('div');
    result.current.attachGroupScreen(stage);
    const video = stage.appendChild(document.createElement('video'));
    const play = vi.spyOn(video, 'play').mockResolvedValue(undefined);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(play).toHaveBeenCalledTimes(1);
    // Your own screen coming back into the room is never shown to you.
    await act(async () => {
      await mocks.handlers['user-published']({ uid: callScreenUid(ME), videoTrack: { play: vi.fn(), stop: vi.fn() } }, 'video');
      await flush();
    });
    expect(result.current.groupScreen?.uid).toBe(screenUid);
    act(() => { mocks.handlers['user-unpublished']({ uid: screenUid }, 'video'); });
    expect(result.current.groupScreen).toBeNull();
    expect(screenTrack.stop).toHaveBeenCalled();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(play).toHaveBeenCalledTimes(1);
    // The screen leaving is not the last person leaving.
    act(() => { mocks.handlers['user-left']({ uid: screenUid }); });
    expect(result.current.currentCall).not.toBeNull();
  });

  it('stops the phones when nobody answers and leaves the room open', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.startGroupCall({ id: GROUP, name: 'Friends' }, [ME, '0xb', '0xc'], 'video');
      await flush();
    });
    await act(async () => { vi.advanceTimersByTime(45_000); await flush(); });
    expect(result.current.currentCall?.status).toBe('connected');
    expect(result.current.isCallActive).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith({ status: 'ended' }, ['ring-1', 'ring-2']);
  });

  it('shows the host in a named drop-in video room before another person arrives', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.joinGroupCall({ id: GROUP, name: 'Town Hall' }, 'video');
      await flush();
    });
    const uid = groupCallUid(ME);
    expect(mocks.token).toHaveBeenCalledWith('agora-token', {
      body: { channelName: `group-call-${GROUP}`, role: 'publisher', uid },
      headers: { 'x-dehub-token': 'fixture', 'x-wallet-address': ME },
    });
    expect(mocks.join).toHaveBeenCalledWith('app', `group-call-${GROUP}`, 'token', uid);
    expect(mocks.publish.mock.calls[0][0]).toHaveLength(2);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(result.current.isCallActive).toBe(true);
    expect(result.current.isRinging).toBe(false);
    expect(result.current.currentCall?.status).toBe('connected');
  });

  it('keeps an opened video room up when its guest leaves, and takes you off the list when you hang up', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.joinGroupCall({ id: GROUP, name: 'Town Hall' }, 'video');
      await flush();
    });
    act(() => { mocks.handlers['user-joined']({ uid: 7 }); });
    await act(async () => { mocks.handlers['user-left']({ uid: 7 }, 'Quit'); await flush(); });
    expect(result.current.currentCall).not.toBeNull();
    expect(mocks.untrack).not.toHaveBeenCalled();
    await act(async () => { void result.current.endCall(); await flush(); });
    expect(mocks.untrack).toHaveBeenCalledTimes(1);
  });

  it('waits for a guest who only lost their connection', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.startGroupCall({ id: GROUP, name: 'Friends' }, [ME, '0xb'], 'audio');
      await flush();
    });
    act(() => { mocks.handlers['user-joined']({ uid: 7 }); });
    await act(async () => { mocks.handlers['user-left']({ uid: 7 }, 'ServerTimeOut'); await flush(); });
    expect(result.current.currentCall).not.toBeNull();
  });

  it('opens the Public Chat room without ringing anyone and keeps it up while you wait', async () => {
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.joinGroupCall({ id: PUBLIC_CHAT_CALL_ID, name: 'Public Chat' }, 'video');
      await flush();
    });
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.join).toHaveBeenCalledWith('app', `group-call-${PUBLIC_CHAT_CALL_ID}`, 'token', groupCallUid(ME));
    expect(mocks.track).toHaveBeenLastCalledWith({ uid: groupCallUid(ME), wallet: ME, type: 'video', cam: true });
    await act(async () => { vi.advanceTimersByTime(120_000); await flush(); });
    expect(result.current.currentCall).not.toBeNull();
  });

  it.each(['token', 'join'])('ends the room before capture on %s rejection', async failure => {
    if (failure === 'token') mocks.token.mockResolvedValueOnce({ data: null, error: 'Access denied' });
    else mocks.join.mockRejectedValueOnce(new Error('Join failed'));
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.joinGroupCall({ id: GROUP, name: 'Town Hall' }, 'video'); });
    expect(mocks.join).toHaveBeenCalledTimes(failure === 'token' ? 0 : 1);
    if (failure === 'join') expect(mocks.leave).toHaveBeenCalled();
    expect(mocks.camera).not.toHaveBeenCalled();
    expect(mocks.publish).not.toHaveBeenCalled();
    expect(result.current.currentCall).toBeNull();
  });

  it('joins a video room with the camera off when the camera is blocked, and turns it on later', async () => {
    mocks.camera.mockRejectedValueOnce(new Error('NotAllowedError'));
    const { result } = renderHook(useCall);
    await act(async () => { void result.current.joinGroupCall({ id: GROUP, name: 'Friends' }, 'video'); await flush(); await flush(); });
    expect(result.current.currentCall).not.toBeNull();
    expect(result.current.isCameraOff).toBe(true);
    expect(mocks.publish).toHaveBeenCalledTimes(1);
    expect(mocks.publish.mock.calls[0][0]).toHaveLength(1);
    expect(mocks.track).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'video', cam: false }));
    expect(toast).toHaveBeenCalledWith("Couldn't use your camera");
    const video = { play: vi.fn(), stop: vi.fn(), close: vi.fn(), setMuted: vi.fn() };
    mocks.camera.mockResolvedValue(video);
    await act(async () => { await result.current.toggleCamera(); await flush(); });
    expect(result.current.isCameraOff).toBe(false);
    expect(mocks.publish).toHaveBeenLastCalledWith([video]);
  });

  it('keeps a reconnecting room and leaves on terminal failure', async () => {
    const { result } = renderHook(useCall);
    await act(async () => { await result.current.joinGroupCall({ id: GROUP, name: 'Town Hall' }, 'video'); });
    const state = mocks.handlers['connection-state-change'];
    act(() => state('RECONNECTING', 'CONNECTED'));
    expect(result.current.isReconnecting).toBe(true);
    act(() => state('CONNECTED', 'RECONNECTING'));
    expect(result.current.isReconnecting).toBe(false);
    await act(async () => { state('DISCONNECTED', 'RECONNECTING', 'NETWORK_ERROR'); await flush(); });
    expect(mocks.leave).toHaveBeenCalled();
    expect(result.current.currentCall).toBeNull();
  });

  it('refuses a full room before any call screen opens', async () => {
    mocks.presence = Object.fromEntries(Array.from({ length: GROUP_CALL_MAX_PEOPLE }, (_, i) =>
      [`k${i}`, [{ uid: groupCallUid(person(i)), wallet: person(i), type: 'audio' }]]));
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.startGroupCall({ id: GROUP, name: 'Friends' }, [ME, '0xb'], 'audio');
      await flush();
    });
    expect(result.current.currentCall).toBeNull();
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.join).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('This call is full', expect.anything());
  });

  it('joins without capture until a camera slot opens and the member taps Camera', async () => {
    mocks.presence = Object.fromEntries(Array.from({ length: GROUP_CALL_MAX_CAMERAS }, (_, i) =>
      [`k${i}`, [{ uid: groupCallUid(person(i)), wallet: person(i), type: 'video', cam: true }]]));
    mocks.camera.mockRejectedValue(new Error('Camera unavailable'));
    const { result } = renderHook(useCall);
    await act(async () => {
      void result.current.joinGroupCall({ id: GROUP, name: 'Friends' }, 'video');
      await flush();
    });
    expect(mocks.camera).not.toHaveBeenCalled();
    expect(result.current.isCallActive).toBe(true);
    expect(mocks.publish.mock.calls[0][0]).toHaveLength(1);
    expect(result.current.isCameraOff).toBe(true);
    expect(result.current.groupCamerasFull).toBe(true);
    expect(mocks.track).toHaveBeenLastCalledWith({ uid: groupCallUid(ME), wallet: ME, type: 'video', cam: false });
    act(() => { result.current.toggleCamera(); });
    expect(result.current.isCameraOff).toBe(true);
    expect(toast).toHaveBeenCalledWith('Cameras full', expect.anything());
    mocks.presence = {};
    act(() => mocks.sync());
    expect(mocks.camera).not.toHaveBeenCalled();
    const rejected = { close: vi.fn() };
    mocks.camera.mockResolvedValueOnce(rejected);
    mocks.publish.mockRejectedValueOnce(new Error('Publication failed'));
    await act(async () => { await result.current.toggleCamera(); });
    expect(rejected.close).toHaveBeenCalled();
    expect(result.current.isCallActive).toBe(true);
    expect(result.current.isCameraOff).toBe(true);
    expect(mocks.track).toHaveBeenLastCalledWith(expect.objectContaining({ cam: false }));
    const video = { stop: vi.fn(), close: vi.fn() };
    mocks.camera.mockResolvedValue(video);
    await act(async () => { await result.current.toggleCamera(); });
    expect(mocks.publish).toHaveBeenLastCalledWith([video]);
    expect(result.current.isCameraOff).toBe(false);
    expect(mocks.track).toHaveBeenLastCalledWith(expect.objectContaining({ cam: true }));
  });
});
