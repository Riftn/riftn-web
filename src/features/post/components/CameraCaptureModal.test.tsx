import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CameraCaptureModal } from './CameraCaptureModal';
import { silentCameraVideo } from '../lib/camera-audio';
import { toast } from 'sonner';

vi.mock('../lib/camera-audio', () => ({ silentCameraVideo: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('react-i18next', () => {
  const t = (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key;
  return { useTranslation: () => ({ t }) };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function record() {
  vi.stubGlobal('navigator', { mediaDevices: {
    getUserMedia: async () => ({ getTracks: () => [] }),
    enumerateDevices: async () => [],
  } });
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:recording'; }
    static revokeObjectURL() {}
  });
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported() { return true; }
    state = 'inactive';
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => void;
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['original']) });
      this.onstop?.();
    }
  });
  const accept = vi.fn();
  render(<CameraCaptureModal isOpen onClose={vi.fn()} onVideoRecorded={accept} />);
  const buttons = screen.getAllByRole('button');
  const recordButton = buttons[buttons.length - 1];
  await waitFor(() => expect(recordButton).toBeEnabled());
  fireEvent.pointerDown(recordButton, { button: 0, isPrimary: true });
  await waitFor(() => expect(screen.getByLabelText('assistant.stopRecording')).toBeEnabled());
  fireEvent.pointerUp(recordButton);
  fireEvent.click(recordButton);
  expect(screen.getByLabelText('assistant.stopRecording')).toBeEnabled();
  fireEvent.click(recordButton);
  return accept;
}

it('hands only the silent copy to the composer when muted', async () => {
  const silent = new Blob(['silent']);
  vi.mocked(silentCameraVideo).mockResolvedValueOnce(silent);
  const accept = await record();
  fireEvent.click(screen.getByText('common.mute'));
  expect(document.querySelector('video')?.muted).toBe(true);
  fireEvent.click(screen.getByText('Use video'));
  await waitFor(() => expect(accept).toHaveBeenCalledWith(silent));
  expect(accept.mock.calls[0][0]).toBe(silent);
});

it('keeps the original when mute is undone', async () => {
  const accept = await record();
  fireEvent.click(screen.getByText('common.mute'));
  fireEvent.click(screen.getByText('common.unmute'));
  fireEvent.click(screen.getByText('Use video'));
  expect(silentCameraVideo).not.toHaveBeenCalled();
  expect(accept.mock.calls[0][0].size).toBe(8);
});

it('keeps the muted preview open on export failure', async () => {
  vi.mocked(silentCameraVideo).mockRejectedValueOnce(new Error('Invalid recording'));
  const accept = await record();
  fireEvent.click(screen.getByText('common.mute'));
  fireEvent.click(screen.getByText('Use video'));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(accept).not.toHaveBeenCalled();
  expect(screen.getByText('common.unmute')).toBeEnabled();
});

it('ignores a pending export after closing the camera', async () => {
  let finish: (blob: Blob) => void;
  const exportResult = new Promise<Blob>(resolve => { finish = resolve; });
  vi.mocked(silentCameraVideo).mockReturnValueOnce(exportResult);
  const accept = await record();
  fireEvent.click(screen.getByText('common.mute'));
  fireEvent.click(screen.getByText('Use video'));
  await waitFor(() => expect(silentCameraVideo).toHaveBeenCalled());
  fireEvent.click(screen.getAllByRole('button')[0]);
  finish!(new Blob(['silent']));
  await exportResult;
  expect(accept).not.toHaveBeenCalled();
});
