import { el, svg, setStyle, damp } from './util.js';

const SHOWN = 5;
const R = 138;
const HALF = 9; // degrees either side
const pt = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
};
const ARC = `M ${pt(-HALF, R)} A ${R} ${R} 0 0 1 ${pt(HALF, R)}`;
const LENGTH = (R * HALF * 2 * Math.PI) / 180;

/**
 * Who is about to notice you, and where. A short arc round the crosshair points
 * at every machine that has caught something. It fills while the machine makes
 * up its mind; full means it has you.
 */
export class Sight {
  constructor(parent) {
    this.items = Array.from({ length: SHOWN }, () => {
      const node = el('div', 'ow-eye', parent);
      const s = svg('svg', { viewBox: '-170 -170 340 340' }, node);
      svg('path', { d: ARC, fill: 'none', stroke: 'rgba(8,10,5,.6)', 'stroke-width': 7 }, s);
      const fill = svg('path', { d: ARC, fill: 'none', stroke: '#f1ead8', 'stroke-width': 4 }, s);
      node.style.display = 'none';
      return { node, fill, agent: null, a: 0 };
    });
  }

  /** Returns how much they know: 0 nothing, 1 something, 2 all of it. */
  update(dt, agents, eye, rx, rz, fx, fz, on) {
    let known = 0;
    for (const it of this.items) if (it.agent && (!on || !it.agent.alive || !agents?.includes(it.agent))) it.agent = null;
    if (on && agents) for (const a of agents) {
      if (!a.alive || a.puppet) continue;
      if (a.hasTarget) known = 2;
      else if (a.awareness > 0.12) known = Math.max(known, 1);
      const want = !a.hasTarget && a.awareness > 0.08;
      const has = this.items.find((it) => it.agent === a);
      if (want && !has) {
        const free = this.items.find((it) => !it.agent);
        if (free) free.agent = a;
      } else if (has && !want && !a.hasTarget) has.agent = null;
    }
    for (const it of this.items) {
      const a = it.agent;
      it.a = damp(it.a, a ? (a.hasTarget ? 0 : 1) : 0, a?.hasTarget ? 2.2 : 10, dt);
      if (a?.hasTarget && it.a < 0.03) it.agent = null;
      setStyle(it.node, 'display', it.a > 0.02 ? '' : 'none');
      if (it.a <= 0.02) continue;
      setStyle(it.node, 'opacity', it.a.toFixed(2));
      if (!a) continue;
      const dx = a.position.x - eye.x;
      const dz = a.position.z - eye.z;
      const deg = (Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * 180) / Math.PI;
      setStyle(it.node, 'transform', `rotate(${deg.toFixed(1)}deg)`);
      const k = a.hasTarget ? 1 : a.awareness;
      const len = LENGTH * k;
      setStyle(it.fill, 'stroke-dasharray', `0 ${((LENGTH - len) / 2).toFixed(1)} ${len.toFixed(1)} 400`);
      setStyle(it.fill, 'stroke', a.hasTarget ? '#d2402a' : k > 0.5 ? '#e8b04a' : '#f1ead8');
    }
    return known;
  }
}
