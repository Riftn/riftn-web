/** The clock's geometry, for the page's SVG and the shared picture's canvas alike. */
export interface Ray { d: string; peak: boolean }

const on = (h: number, r: number) => {
  const a = (h / 24) * Math.PI * 2;
  return [Math.sin(a) * r, -Math.cos(a) * r] as const;
};

/** Twenty-four rays round a disc of radius 140, midnight at the top, as long as the hour was busy. */
export function dialRays(hours: number[], peak: number): Ray[] {
  const max = Math.max(1, ...hours);
  const at = (h: number, r: number) => on(h, r).map(n => n.toFixed(1)).join(' ');
  return hours.map((v, h) => ({ d: `M${at(h, 140)}L${at(h, 144 + (v / max) * 48)}`, peak: h === peak }));
}

export const DIAL_HOURS = [0, 6, 12, 18].map(hour => ({ hour, x: on(hour, 112)[0], y: on(hour, 112)[1] + 4 }));
