// A run owns its grid. Resizing changes only the projection. A quarter turn
// rotates the whole route, including the buffered turns and the next gift.
export type Point = [number, number];
export interface Flight {
  cols: number;
  rows: number;
  dir: Point;
  queue: Point[];
  body: Point[];
  previous: Point[];
  gift: Point | null;
  score: number;
  shield: boolean;
  interval: number;
}

export const directions: Record<'right' | 'left' | 'up' | 'down', Point> = {
  right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1],
};
const wrap = (x: number, size: number) => (x + size) % size;
const move = (g: Flight, [x, y]: Point, [dx, dy]: Point, steps = 1): Point => [
  wrap(x + steps * dx, g.cols), wrap(y + steps * dy, g.rows),
];
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

export function takeOff(wide: boolean, direction = directions.right): Flight {
  const g: Flight = {
    body: [], previous: [], gift: null,
    cols: wide ? 23 : 13, rows: wide ? 13 : 23,
    dir: direction, queue: [], score: 0, shield: false, interval: 190,
  };
  const center: Point = [Math.floor(g.cols / 2), Math.floor(g.rows / 2)];
  g.body = [center, move(g, center, direction, -1), move(g, center, direction, -2)];
  g.previous = g.body;
  g.gift = move(g, center, direction, 4);
  return g;
}

export function orient(g: Flight, wide: boolean) {
  if ((g.cols > g.rows) === wide) return false;
  const point = ([x, y]: Point): Point => wide ? [g.rows - 1 - y, x] : [y, g.cols - 1 - x];
  const vector = ([x, y]: Point): Point => wide ? [-y, x] : [y, -x];
  g.body = g.body.map(point);
  g.previous = g.previous.map(point);
  if (g.gift) g.gift = point(g.gift);
  g.dir = vector(g.dir);
  g.queue = g.queue.map(vector);
  [g.cols, g.rows] = [g.rows, g.cols];
  return true;
}

// Ignore repeats and reversals relative to the last *queued* turn.
export function steer(g: Flight, dir: Point) {
  const last = g.queue[g.queue.length - 1] || g.dir;
  if (g.queue.length < 2 && last[0] * dir[0] + last[1] * dir[1] === 0) {
    g.queue.push(dir);
  }
}

export function swipe(dx: number, dy: number) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 15) return null;
  return Math.abs(dx) > Math.abs(dy)
    ? dx > 0 ? directions.right : directions.left
    : dy > 0 ? directions.down : directions.up;
}

export function placeGift(g: Flight, random = Math.random) {
  const occupied = new Set(g.body.map(([x, y]) => y * g.cols + x));
  const [hx, hy] = g.body[0];
  const near: Point[] = [], far: Point[] = [];
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      if (occupied.has(y * g.cols + x)) continue;
      const dx = Math.abs(hx - x), dy = Math.abs(hy - y);
      const distance = Math.min(dx, g.cols - dx) + Math.min(dy, g.rows - dy);
      (distance >= 4 ? far : near).push([x, y]);
    }
  }
  const free = far.length ? far : near;
  return free.length ? free[Math.floor(random() * free.length)] : null;
}

export function nextStep(g: Flight) {
  const dir = g.queue[0] ?? g.dir;
  const head = move(g, g.body[0], dir);
  const hit = g.body.findIndex(cell => same(head, cell));
  // The end of the train vacates its square on this step.
  const tangled = hit !== -1 && hit < g.body.length - 1;
  return { dir, head, hit, tangled };
}

export function advance(g: Flight) {
  if (!g.gift) return 'win';
  const { dir, head, hit, tangled } = nextStep(g);
  g.queue.shift();
  g.dir = dir;
  const pickup = same(head, g.gift);
  if (tangled && !g.shield) return 'crash';

  g.previous = g.body;
  if (tangled) {
    // Spend one star to release the crossed part of the train. Everything
    // behind the crossing drops away, so the new head is never duplicated.
    g.shield = false;
    g.body = [head, ...g.body.slice(0, hit)];
    return 'save';
  }
  g.body = [head, ...g.body];
  if (!pickup) {
    g.body.pop();
    return 'move';
  }
  g.score++;
  g.interval = Math.max(105, 190 - 3 * g.score);
  g.gift = placeGift(g);
  if (!g.gift) return 'win';
  if (g.score % 5 === 0) {
    g.shield = true;
    return 'star';
  }
  return 'gift';
}
