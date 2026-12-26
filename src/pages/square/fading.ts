/** Turns something in a shader on or off over half a second, because a jump in the light is the one thing everybody sees. full = its value when on. */
export function fading(uniform: { value: number }, full: number) {
  let want = full, last = -1; uniform.value = full;
  return {
    set(yes: boolean) { want = yes ? full : 0; },
    /** Call it for every picture, with the time in seconds. Tells whether it is meant to be on. */
    step(time: number) {
      const most = full * Math.min(Math.max(time - last, 0), 0.1) / 0.5; last = time;
      uniform.value += Math.min(Math.max(want - uniform.value, -most), most);
      return want > 0;
    },
  };
}
