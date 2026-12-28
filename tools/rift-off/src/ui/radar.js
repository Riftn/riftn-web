import { el } from './util.js';

const RANGE = 30; // metres from you to the rim

/**
 * Round radar, top left. The floor plan is painted once from the walkable grid
 * (bright where you can walk, brighter the higher it is) and then just turned
 * under you. Redrawn 20 times a second, which is as fast as a radar needs.
 */
export class Radar {
  constructor(parent) {
    this.canvas = el('canvas', 'radar', parent);
    this.g = this.canvas.getContext('2d');
    this.plan = null;
    this._wait = 0;
    this.size = 168;
  }

  resize(k) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.size = Math.max(64, Math.round(168 * k * dpr));
    this.canvas.width = this.size;
    this.canvas.height = this.size;
  }

  _paint(grid) {
    const { nx, nz } = grid;
    const c = document.createElement('canvas');
    c.width = nx;
    c.height = nz;
    const g = c.getContext('2d');
    const img = g.createImageData(nx, nz);
    for (let i = 0; i < nx * nz; i++) {
      const h = grid.floor[i];
      if (!grid.flags[i]) continue;
      const t = Math.min(1, Math.max(0, h / 5));
      img.data[i * 4] = 150 + t * 80;
      img.data[i * 4 + 1] = 154 + t * 76;
      img.data[i * 4 + 2] = 112 + t * 90;
      img.data[i * 4 + 3] = 120 + t * 90;
    }
    g.putImageData(img, 0, 0);
    this.plan = c;
    this.grid = grid;
  }

  draw(dt, grid, x, z, yaw, blips, n, objectives) {
    this._wait -= dt;
    if (this._wait > 0) return;
    this._wait = 0.05;
    if (!this.plan && grid?.flags) this._paint(grid);
    const g = this.g;
    const s = this.size;
    const r = s / 2;
    const ppm = (r * 0.94) / RANGE;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s, s);
    g.save();
    g.beginPath();
    g.arc(r, r, r * 0.94, 0, 7);
    g.fillStyle = 'rgba(18,21,14,.6)';
    g.fill();
    g.clip();
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    if (this.plan) {
      const c = this.grid.cell;
      g.setTransform(cos * ppm, sin * ppm, -sin * ppm, cos * ppm, r, r);
      g.drawImage(this.plan, this.grid.minX - x - c / 2, this.grid.minZ - z - c / 2, this.grid.nx * c, this.grid.nz * c);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    const dot = (wx, wz, size, color, clamp) => {
      const dx = wx - x;
      const dz = wz - z;
      let px = (dx * cos - dz * sin) * ppm;
      let py = (dx * sin + dz * cos) * ppm;
      const l = Math.hypot(px, py);
      const m = r * 0.86;
      if (l > m) {
        if (!clamp) return;
        px *= m / l;
        py *= m / l;
      }
      g.fillStyle = color;
      g.beginPath();
      g.arc(r + px, r + py, size, 0, 7);
      g.fill();
    };
    for (const o of objectives) if (o.position) dot(o.position.x, o.position.z, r * 0.11, o.color ?? '#e8b04a', true);
    for (let i = 0; i < n; i++) dot(blips[i].x, blips[i].z, blips[i].big ? r * 0.1 : r * 0.058, blips[i].color, true);
    g.restore();
    g.fillStyle = '#f1ead8';
    g.beginPath();
    g.moveTo(r, r - r * 0.12);
    g.lineTo(r + r * 0.08, r + r * 0.09);
    g.lineTo(r, r + r * 0.04);
    g.lineTo(r - r * 0.08, r + r * 0.09);
    g.fill();
  }

  dispose() {
    this.canvas.remove();
  }
}
