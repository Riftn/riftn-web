import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AgeCheckStatus } from '@/lib/api/dehub/age-check';
import { AgeCheckSteps } from '@/components/app/age-check/AgeCheckSteps';

const api = vi.hoisted(() => ({ get: vi.fn(), start: vi.fn(), face: vi.fn(), id: vi.fn(), withdraw: vi.fn() }));
type CameraProps = Parameters<typeof import('@/components/app/age-check/FaceCamera').FaceCamera>[0];
const camera = vi.hoisted(() => ({ props: null as unknown as CameraProps }));
vi.mock('@/lib/api/dehub/age-check', () => ({ getAgeCheck: api.get, startAgeFace: api.start, sendAgeFace: api.face, sendAgeId: api.id, withdrawAgeId: api.withdraw }));
vi.mock('@/components/app/age-check/FaceCamera', () => ({
  FaceCamera: (props: CameraProps) => { camera.props = props; return <p>camera</p>; },
  FaceRing: () => null,
}));

const open = (left = 5): AgeCheckStatus => ({ status: 'none', reason: null, submittedAt: null, face: { open: left > 0, left } });
const photos = { front: new Blob(['a']), first: new Blob(['b']), second: new Blob(['c']) };
const passed = vi.fn();
const refused = (code: string) => Object.assign(new Error('no'), { status: 400, code });

/** Up to the moment the photos are handed over. */
async function shoot() {
  render(<AgeCheckSteps initial={open()} onPassed={passed} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /Agree and start/ }));
  await act(() => camera.props.begin());
  await act(async () => { camera.props.onDone(photos); });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  api.start.mockResolvedValue({ id: 'try-1', moves: ['smile', 'look_up'], seconds: 300 });
});
afterEach(() => vi.useRealTimers());

it('helps with a blocked camera before it asks for an ID', () => {
  render(<AgeCheckSteps initial={open()} onPassed={passed} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /Agree and start/ }));
  act(() => camera.props.onTrouble('blocked'));
  expect(screen.getByText('Turn on your camera')).toBeInTheDocument();
  expect(api.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
  expect(screen.getByText('camera')).toBeInTheDocument();
});

it('sends the same try again when the connection drops', async () => {
  api.face.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ result: 'passed' });
  await shoot();
  await act(() => vi.advanceTimersByTimeAsync(2_000));
  expect(api.face.mock.calls.map(call => call[0])).toEqual(['try-1', 'try-1']);
  expect(passed).toHaveBeenCalledTimes(1);
});

it('finds out it passed when only the answer was lost', async () => {
  api.face.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(refused('AGE_CHECK_EXPIRED'));
  api.get.mockResolvedValueOnce(open(4)).mockResolvedValue({ ...open(), status: 'passed' });
  await shoot();
  await act(() => vi.advanceTimersByTimeAsync(7_000));
  expect(passed).toHaveBeenCalledTimes(1);
});

it('does not send a refused try twice', async () => {
  api.face.mockRejectedValueOnce(refused('AGE_CHECK_EXPIRED'));
  api.get.mockResolvedValue(open());
  await shoot();
  await act(() => vi.advanceTimersByTimeAsync(2_000));
  expect(api.face).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('status')).toHaveTextContent('too long');
});

it('says what to fix and how many tries are left', async () => {
  api.face.mockResolvedValueOnce({ result: 'retry', hint: 'face' });
  api.get.mockResolvedValue(open(4));
  await shoot();
  expect(screen.getByRole('status')).toHaveTextContent('better light');
  expect(screen.getByText(/Tries left today/)).toBeInTheDocument();
});

it('asks for an ID when the last try is used', async () => {
  api.face.mockResolvedValueOnce({ result: 'retry', hint: 'moves' });
  api.get.mockResolvedValue(open(0));
  await shoot();
  expect(screen.getByText('Show a photo ID')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /face check instead/ })).toBeNull();
});
