import { nextStep, type Flight, type Point } from './flight';

const circle = 2 * Math.PI;

export function createPainter(canvas: HTMLCanvasElement, redraw: () => void) {
  const ctx = canvas.getContext('2d')!;
  const load = (name: string) => {
    const image = new Image();
    image.onload = redraw;
    image.src = `/santa-${name}.png`;
    return image;
  };
  const sleigh = load('sleigh'), sack = load('sack'), gift = load('gift');
  const flakes = Array.from({ length: 72 }, () => ({
    x: Math.random(), y: Math.random(), z: .3 + Math.random() * .7,
  }));
  let width = 0, height = 0;
  let burst: { at: number; cell: Point; color: string } | null = null;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    burst = null;
    return width > height;
  }

  function dot(x: number, y: number, radius: number, color: string | CanvasGradient) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, circle);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function star(x: number, y: number, radius: number, color: string) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2;
      const size = i % 2 ? radius * .48 : radius;
      ctx.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function paint(g: Flight, alpha: number, time: number, still: boolean) {
    if (!width || !height) return;
    const dx = width / g.cols, dy = height / g.rows;
    const cell = Math.min(dx, dy);
    const t = still ? 0 : time / 1000;
    ctx.clearRect(0, 0, width, height);
    // The same faint lights mark every turn and every possible landing.
    ctx.fillStyle = 'rgba(210,244,255,.25)';
    for (let x = dx / 2; x < width; x += dx) {
      for (let y = dy / 2; y < height; y += dy) ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    for (const f of flakes) {
      dot(f.x * width + 8 * Math.sin(f.y * 100 + t), (f.y * height + t * 38 * f.z) % height,
        f.z * 1.6, 'rgba(225,247,255,.48)');
    }

    if (g.gift) {
      const [col, row] = g.gift;
      const x = (col + .5) * dx, y = (row + .5) * dy;
      const special = g.score % 5 === 4;
      const color = special ? '#ffdc68' : '#fff4cf';
      const size = cell * (.90 + .045 * Math.sin(t * 5));
      const glow = ctx.createRadialGradient(x, y, 0, x, y, cell * 1.45);
      glow.addColorStop(0, special ? '#ffbf34ec' : '#ffae4bb0');
      glow.addColorStop(1, '#ffa41b00');
      dot(x, y, cell * 1.45, glow);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 3) * .08);
      if (gift.naturalWidth) ctx.drawImage(gift, -size * .57, -size * .67, size * 1.1, size * 1.1);
      else star(0, 0, size * .52, color);
      ctx.restore();
      for (let i = 0; i < 4; i++) {
        const a = t * 1.8 + i * Math.PI / 2;
        star(x + Math.cos(a) * size * .69, y + Math.sin(a) * size * .69, size * (special ? .17 : .08), color);
      }
      if (special) star(x, y, size * .32, '#ffef86');
    }

    // Interpolate across the near board seam instead of flying the long way around.
    const interpolate = (from: number, to: number, n: number) => {
      const delta = to - from;
      const step = Math.abs(delta) > 1 ? -Math.sign(delta) : delta;
      return (from + .5 + step * alpha + n) % n;
    };
    const points = g.body.map(([x, y], i) => {
      const [u, v] = g.previous[i] ?? [x, y];
      return [interpolate(u, x, g.cols) * dx, interpolate(v, y, g.rows) * dy];
    });
    // Paint a second copy only where the sprite crosses an edge.
    const wrap = (x: number, y: number, draw: (x: number, y: number) => void) => {
      const mx = x < cell * 1.5 ? width : x > width - cell * 1.5 ? -width : 0;
      const my = y < cell * 1.5 ? height : y > height - cell * 1.5 ? -height : 0;
      draw(x, y);
      if (mx) draw(x + mx, y);
      if (my) draw(x, y + my);
      if (mx && my) draw(x + mx, y + my);
    };
    ctx.strokeStyle = g.shield ? '#ffe39a' : '#aceaffaa';
    ctx.lineWidth = Math.max(1.5, cell * .064);
    ctx.beginPath();
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i], [u, v] = points[i - 1];
      if (Math.abs(x - u) > width / 2 || Math.abs(y - v) > height / 2) continue;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo((x + u) / 2, (y + v) / 2 + cell * .18, u, v);
    }
    ctx.stroke();
    for (let i = points.length - 1; i > 0; i--) {
      const size = cell * (1.10 - .16 * i / points.length);
      wrap(points[i][0], points[i][1], (x, y) => {
        const bob = still ? 0 : Math.sin(t * 6 - i * .7) * cell * .045;
        dot(x, y, size * .36, '#05142999');
        if (sack.naturalWidth) ctx.drawImage(sack, x - size * .54, y - size * .57 + bob, size, size);
        else dot(x, y, size * .32, '#efbe7d');
      });
    }

    const [vx, vy] = g.dir;
    const next = nextStep(g);
    if (next.tangled && !g.shield) {
      const [col, row] = next.head;
      ctx.save();
      ctx.strokeStyle = '#ff685c';
      ctx.lineWidth = Math.max(2, cell * .09);
      ctx.beginPath();
      ctx.arc((col + .5) * dx, (row + .5) * dy, cell * .46, 0, circle);
      ctx.stroke();
      ctx.restore();
    }
    wrap(points[0][0], points[0][1], (x, y) => {
      ctx.save();
      ctx.translate(x, y);
      if (g.shield) {
        dot(0, 0, cell * .70, '#fdd0542b');
        ctx.strokeStyle = '#ffe89f';
        ctx.lineWidth = 2;
        ctx.stroke();
        star(Math.cos(t * 3) * cell * .7, Math.sin(t * 3) * cell * .7, cell * .19, '#ffdf70');
      }
      ctx.save();
      // Keep the nose inside the leading square, including on vertical runs.
      if (vx < 0) ctx.scale(-1, 1);
      else if (vy) ctx.rotate(vy * Math.PI / 2);
      if (sleigh.naturalWidth) {
        ctx.drawImage(sleigh, -cell * .96, -cell * .39, cell * 1.46, cell * .78);
        dot(cell * .36, 0, cell * .12, '#ff55385e');
        dot(cell * .36, 0, cell * .045, '#ffdfc1');
      } else dot(0, 0, cell * .44, '#ef4144');
      ctx.restore();
      // Preview the buffered turn before the next step commits.
      ctx.rotate(Math.atan2(next.dir[1], next.dir[0]));
      ctx.strokeStyle = next.tangled && !g.shield ? '#ff685c' : '#eaffff';
      ctx.lineWidth = Math.max(1.6, cell * .065);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cell * .54, -cell * .13);
      ctx.lineTo(cell * .67, 0);
      ctx.lineTo(cell * .54, cell * .13);
      ctx.stroke();
      ctx.restore();
    });

    if (burst && !still) {
      const p = Math.min(1, (time - burst.at) / 600);
      const [x, y] = burst.cell;
      ctx.globalAlpha = 1 - p;
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4;
        const r = (.35 + (1 - (1 - p) ** 2) * (1 + i % 4 * .35)) * cell;
        star((x + .5) * dx + r * Math.cos(a), (y + .5) * dy + r * Math.sin(a) - p * cell * .5,
          cell * (.085 + .025 * (i % 3)), burst.color);
      }
      ctx.globalAlpha = 1;
      if (p === 1) burst = null;
    }
  }

  return {
    resize, paint,
    burst(cell: Point, at: number, color: string) { burst = { cell, at, color }; },
    dispose() { sleigh.onload = sack.onload = gift.onload = null; },
  };
}
