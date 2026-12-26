/** React's own scheduler ships without types; this is the one part we use. */
declare module 'scheduler' {
  /** Slices of 1000 / fps ms, up to 125; 0 brings back the usual 5 ms. */
  export function unstable_forceFrameRate(fps: number): void;
}
