import type { LiveDevices } from '../types';

/** The broadcast shows one picture, so the camera and the screen take each other's place. */
export function withDevice(devices: LiveDevices, key: 'camera' | 'mic' | 'screen', on: boolean): LiveDevices {
  const next = { ...devices, [key]: on };
  if (on && key === 'camera') next.screen = false;
  if (on && key === 'screen') next.camera = false;
  return next;
}
