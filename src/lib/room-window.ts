/**
 * How big the video room window is on a computer. Unset, it takes the largest
 * 16:9 stage the screen fits (styles/call-stage.css). Dragging a corner sets a
 * size of your own, kept on this device; the stylesheet still caps it to the
 * screen, so a size picked on a big monitor is safe on a laptop.
 */
const KEY = 'riftn.room.window';
export const ROOM_MIN = { width: 640, height: 440 };

export interface RoomSize { width: number; height: number }

export function readRoomSize(): RoomSize | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<RoomSize> | null;
    const width = Number(saved?.width);
    const height = Number(saved?.height);
    return width >= ROOM_MIN.width && height >= ROOM_MIN.height ? { width, height } : null;
  } catch {
    return null;
  }
}

export function saveRoomSize(size: RoomSize | null) {
  try {
    if (size) window.localStorage.setItem(KEY, JSON.stringify(size));
    else window.localStorage.removeItem(KEY);
  } catch { /* storage blocked */ }
}

/**
 * The window sits in the middle of the screen, so it grows on both sides: a
 * corner follows the pointer when the size changes by twice the distance.
 * `x` and `y` say which corner (1 = right / bottom, -1 = left / top).
 */
export function dragRoomSize(start: RoomSize, dx: number, dy: number, x: 1 | -1, y: 1 | -1, max: RoomSize): RoomSize {
  const fit = (value: number, low: number, high: number) => Math.round(Math.max(Math.min(low, high), Math.min(high, value)));
  return {
    width: fit(start.width + dx * x * 2, ROOM_MIN.width, max.width),
    height: fit(start.height + dy * y * 2, ROOM_MIN.height, max.height),
  };
}
