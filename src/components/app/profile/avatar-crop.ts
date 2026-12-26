type Frame = { x: number; y: number; zoom: number };

// Keep the centre in source pixels so changing zoom preserves the focal point.
export function avatarCrop({ width, height }: { width: number; height: number }, frame: Frame) {
  const side = Math.min(width, height) / frame.zoom;
  const left = Math.max(0, Math.min(width - side, frame.x - side / 2));
  const top = Math.max(0, Math.min(height - side, frame.y - side / 2));
  return { left, top, side };
}
