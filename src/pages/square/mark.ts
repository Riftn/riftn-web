import { DEHUB_MARK_PATH } from '@/components/app/halloween/dehub-mark-path';

/** The mark as it is drawn: where it starts, how wide and high it is, and how wide its strokes are. */
export const MARK = { x: 507, y: 238, w: 900, h: 1175, stroke: 160 };
type Spot = [x: number, y: number];

/**
 * Lamps along a closed outline, one row inside the other, so that its edges stay
 * straight, its round corners round and its sharp ones sharp, however few there are.
 * `edge` goes round it in small, even steps.
 */
export function rows(edge: Spot[], gap: number, deep: number): Spot[] {
  const count = edge.length, lamps: Spot[] = [], area = edge.reduce((sum, [x, y], i) => { const [a, b] = edge[(i + 1) % count]; return sum + x * b - a * y; }, 0), side = Math.sign(area);
  const free = ([x, y]: Spot, room: number) => lamps.every(([a, b]) => (a - x) ** 2 + (b - y) ** 2 > room * room);
  for (let row = 0; (row + 0.5) * gap <= deep + 1e-6; row++) {
    const inset = (row + 0.5) * gap, line: Spot[] = [], before = lamps.length;
    for (let i = 0; i < count; i++) {
      const [ax, ay] = edge[(i + count - 1) % count], [bx, by] = edge[(i + 1) % count], long = Math.hypot(bx - ax, by - ay) || 1, at: Spot = [edge[i][0] - (by - ay) / long * inset * side, edge[i][1] + (bx - ax) / long * inset * side];
      if (edge.every(([x, y]) => (x - at[0]) ** 2 + (y - at[1]) ** 2 > (inset * 0.985) ** 2)) line.push(at);
    }
    const all = line.length; if (all < 3) break;
    // The sharp corners get a lamp of their own, and the rest share what is in between.
    const near = Math.max(2, Math.round(gap * 0.4 / Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]))), bend = line.map((_, i) => { const [x, y] = line[i], [a, b] = line[(i + all - near) % all], [c, d] = line[(i + near) % all]; return Math.abs(Math.atan2((x - a) * (d - y) - (y - b) * (c - x), (x - a) * (c - x) + (y - b) * (d - y))); });
    const sharp = bend.flatMap((turn, i) => turn > 0.75 && Array.from({ length: near * 2 + 1 }, (_, k) => bend[(i + k - near + all) % all]).every((other, k) => k < near ? other < turn : other <= turn) ? [i] : []);
    const stops = sharp.length ? sharp : [0];
    stops.forEach((from, s) => {
      const to = stops[(s + 1) % stops.length] + (s === stops.length - 1 ? all : 0), far = [0]; for (let i = from; i < to; i++) { const [x, y] = line[i % all], [a, b] = line[(i + 1) % all]; far.push(far[far.length - 1] + Math.hypot(a - x, b - y)); }
      const long = far[far.length - 1], parts = Math.max(1, Math.round(long / gap)); let i = 0;
      for (let part = 0; part < parts; part++) { while (far[i + 1] < long * part / parts) i++; const spot = line[(from + i) % all]; if (!before || free(spot, gap * 0.7)) lamps.push(spot); }
    });
  }
  return lamps;
}

let edges: Spot[][] | null = null; const marks = new Map<number, Spot[]>();
/** The lamps of the mark, one high with its middle at nought and up above, so far apart at most. */
export function mark(apart: number): Spot[] {
  edges ??= DEHUB_MARK_PATH.split(/(?=M)/).map(part => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', part);
    const long = path.getTotalLength(), steps = Math.round(long / 5); return Array.from({ length: steps }, (_, i): Spot => { const { x, y } = path.getPointAtLength(i * long / steps); return [x, y]; });
  });
  // As many rows as fit across a stroke, so that both its edges are drawn. Each number of them is worked out once.
  const across = Math.max(2, Math.ceil(MARK.stroke / (apart * MARK.h))), known = marks.get(across); if (known) return known;
  const lamps = edges.flatMap(edge => rows(edge, MARK.stroke / across, MARK.stroke / 2)).map(([x, y]): Spot => [(x - MARK.x - MARK.w / 2) / MARK.h, (MARK.y + MARK.h / 2 - y) / MARK.h]);
  marks.set(across, lamps); return lamps;
}
