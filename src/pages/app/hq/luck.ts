/** The same surprises for everyone: chance that always runs the same way from the same words. */
export function luck(from: string) {
  let seed = 2166136261;
  for (let i = 0; i < from.length; i++) seed = Math.imul(seed ^ from.charCodeAt(i), 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** One celebration, by who started it and roughly when, so every screen dances the same dances. */
export const occasion = (who: string, now = Date.now()) => who + ':' + Math.floor(now / 30000);
