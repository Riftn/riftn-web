/** The right stick of a controller, for the 3D places. -1 to 1 each way, and 0, 0 when it is let go. */
export const PAD_LOOK = 'riftn:pad-look';
export type PadLook = CustomEvent<{ x: number; y: number }>;
