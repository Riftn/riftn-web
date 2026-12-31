// The first run. As each move is needed for the first time the night slows to a stop round her, the move is shown, and it all starts again the moment it is made.
import { clamp, damp } from './gfx.js';
import { known, keepKnown } from './arcade.js';
const key = (k, c = '') => `<kbd class="${c}">${k}</kbd>`, L = '<svg viewBox="0 0 24 24"><path d="M14.500 5l-7 7 7 7"/></svg>', R = '<svg viewBox="0 0 24 24"><path d="M9.500 5l7 7-7 7"/></svg>', D = '<svg viewBox="0 0 24 24"><path d="M5 9.500l7 7 7-7"/></svg>', U = '<svg viewBox="0 0 24 24"><path d="M5 14.500l7-7 7 7"/></svg>';
const finger = c => `<i class="fing ${c}"><b></b></i>`;
// what is shown for a move: keys for a keyboard, a finger for a phone
const SHOW = { side: p => p ? finger('side') : key(L, 'a') + key(R, 'b'), left: p => p ? finger('left') : key(L, 'a'), right: p => p ? finger('right') : key(R, 'a'), jump: p => p ? finger('up') : key('Space', 'a wide'), hold: p => p ? finger('hold') : key('Space', 'h wide'), duck: p => p ? finger('down') : key(D, 'a') };
const TIPS = ['Every 100 acorns is an extra heart', 'Lose a baby? Steer under them before they land', 'Hold jump to glide across the wide gaps', 'Near misses and catches multiply your acorns', 'Presents hold powers. Run right through them', 'The red glow shows where the owl will strike. Get off it', 'A snow globe takes one knock for you', 'Duck in mid-air to drop back down fast', 'Lose all three babies and the run is over', 'Losing a baby does not cost a heart'];
let at = Math.floor(Math.random() * TIPS.length);
export const tip = () => `<p class="hinted"><b>Tip</b>${TIPS[at = (at + 1) % TIPS.length]}</p>`;
const side = I => clamp(I.l - I.r + I.ax, -1, 1);
export class Teach {
  constructor(G) {
    this.G = G; this.k = 1; this.on = null; this.done = new Set(); this.t = 0; this.held = 0; this.said = new Set(); this.el = document.createElement('div'); this.el.className = 'teach'; this.el.hidden = true; document.getElementById('ui').append(this.el);
    const G_ = G, near = (s, d) => G_.level === 0 && G_.pl.s > s - d && G_.pl.s < s && G_.pl.on && !G_.scr, first = (kind, s) => G_.S.ob.find(o => o.kind === kind && o.s >= s);
    const want = d => { const I = G_.inp, p = G_.pl; return d > 0 ? side(I) > .3 || (I.abs !== null && I.abs > p.x + .5) : side(I) < -.3 || (I.abs !== null && I.abs < p.x - .5); };
    this.list = [
      { id: 'side', word: 'Steer', when: () => G_.level === 0 && G_.pl.s > 40 && G_.pl.s < 120 && G_.pl.on, ok: () => want(1) || want(-1), hold: .10 },
      { id: 'jump', word: 'Jump', when: () => near(first('log', 100)?.s ?? -99, 9.6), ok: () => G_.inp.buf > 0, use: 'jump' },
      { id: 'hold', word: 'Jump and hold to glide', when: () => near(G_.S.gaps[0]?.[0] ?? -99, 5.4), ok: () => G_.inp.buf > 0, use: 'jump', stay: 1.1, after: () => { this.wing = 1; } },
      { id: 'duck', word: 'Duck', when: () => near(first('over', 300)?.s ?? -99, 9.4), ok: () => G_.inp.dk > 0, use: 'duck' },
      { id: 'catch', word: 'Catch your baby', when: () => { const k = G_.kids.find(k => k.st === 'loose'); return !!k && !G_.S.air && Math.abs(k.x - G_.pl.x) > .8 && k.t > .22 && k.t < k.T - .35 && !G_.scr; }, face: () => { const k = G_.kids.find(k => k.st === 'loose'); return k ? Math.sign(k.x - G_.pl.x) || 1 : 1; }, ok: () => { const k = G_.kids.find(k => k.st === 'loose'); return !k || want(this.dir); }, after: () => { const k = G_.kids.find(k => k.st === 'loose'); if (k) k.T = Math.max(k.T, k.t + .95); } },
      { id: 'owl', word: 'Get away from the owl', when: () => { const j = G_.hunt.j; if (!j || !j.lock || j.hit || G_.S.sky || G_.scr) return false; const td = j.a + j.b + j.l + j.d; return j.t > td - .40 && j.t < td - .12 && !this.clear(j); }, face: () => { const c = G_.hunt.j?.c; return c === 'l' ? 1 : c === 'r' ? -1 : 0; }, ok: () => this.dir ? want(this.dir) : G_.inp.dk > 0, use: 'duckif' },
    ];
  }
  clear(j) { const p = this.G.pl; return j.c === 'd' ? p.duck > .3 : p.x < j.x0 - .15 || p.x > j.x1 - .05; }
  // anyone who has not been shown yet
  get first() { this.novice ??= !known(); return this.novice && !this.passed && ['side', 'jump', 'hold', 'duck'].some(id => !this.done.has(id)); }
  // the first run is a slower one, and every run finds its feet before it is at full speed
  get pace() { const G = this.G, d = G.dist; if (G.night > 1) return 1; return this.fresh ? .80 + .20 * clamp((d - 250) / 900) : .90 + .10 * clamp(d / 350); }
  begin() { this.fresh = this.first; this.stop(); this.said.clear(); this.calm(this.G.S); }
  // nothing hunts her and nothing falls until she has the moves
  calm(S) { const on = this.fresh && this.G.level === 0 && this.G.night === 1; for (const o of S.ob) if (o.kind === 'spear') o.mute = on && o.s < 330 ? 1 : 0; if (on) for (const e of S.ev) if (e.s < 330) e.done = 1; }
  stop() { this.on = null; this.wing = 0; this.k = 1; this.el.hidden = true; this.el.className = 'teach'; this.out = 0; }
  skip() { this.passed = 1; this.fresh = false; this.save(); this.go(); }
  save() { keepKnown(this.G.best); }
  card(l) {
    const G = this.G, d = this.dir = l.face ? l.face() : 0, w = l.id === 'owl' ? d ? 'Owl! Dodge' : 'Owl! Duck' : l.word, s = l.id === 'owl' || l.id === 'catch' ? d > 0 ? 'left' : d < 0 ? 'right' : 'duck' : l.id; this.el.innerHTML = `<div class="move">${SHOW[s](G.phone)}</div><h2>${w}</h2>${this.done.size || l.id !== 'side' ? '' : '<button class="skip">I know how to play</button>'}`; const b = this.el.querySelector('.skip'); if (b) b.onclick = e => { e.stopPropagation(); this.skip(); }; this.el.className = 'teach ' + (G.phone ? 'ph' : 'kb'); this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('in');
  }
  go() { const l = this.on; this.on = null; this.out = l?.stay || .42; this.el.classList.add('yes'); this.G.snd.slow(0); this.G.sfx('combo', .7); this.G.sfx('whoosh', .5); this.G.punch = 1; }
  step(rdt) {
    const G = this.G, I = G.inp, l = this.on; if (this.out > 0 && (this.out -= rdt) <= 0) { this.el.classList.remove('in'); this.G.after(.25, () => { if (!this.on) this.el.hidden = true; }); }
    if (G.mode !== 'play') { if (l) this.stop(); this.k = 1; return; } if (!this.fresh) { this.k = damp(this.k, 1, 9, rdt); return; }
    if (this.wing) { if (!G.pl.on) { G.pl.help = 1; this.wing = 2; } else if (this.wing > 1) this.wing = 0; }
    if (l) {
      this.t += rdt; const ok = l.ok(); this.held = ok ? this.held + rdt : 0; if (l.use !== 'jump') I.buf = 0; if (!(l.use === 'duck' || (l.use === 'duckif' && !this.dir))) I.dk = 0;
      if (ok && this.t > .22 && this.held >= (l.hold || 0)) { this.done.add(l.id); l.after?.(); if (l.use === 'jump') I.buf = .16; if (I.dk > 0) I.dk = .2; this.go(); if (!this.first) this.save(); }
      else if (l.use === 'jump' && ok) I.buf = .16; else if (I.dk > 0) I.dk = .2;
      // while she hangs there the picture drifts round her
      const e = Math.min(1, this.t * .5); if (l.id !== 'owl') G.view({ az: (l.id === 'side' ? .42 : .55) * e * (this.t < 0 ? 0 : 1), db: -.5 * e, k: 2.2, t: .12 });
    } else for (const q of this.list) if (!this.done.has(q.id) && q.when()) { this.on = q; this.t = this.held = 0; this.out = 0; this.card(q); G.hud.tip.classList.remove('in'); G.hud.tt = 0; G.snd.slow(1); G.sfx('whoosh', .55, .6); break; }
    this.k = this.on ? damp(this.k, 0, 15, rdt) : damp(this.k, 1, 9, rdt); if (this.k < .012 && this.on) this.k = 0;
    // a word in passing, once each, never while something is being shown
    if (!this.on && this.out <= 0 && G.lvT > 1) { const say = (id, t) => { if (this.said.has(id) || this.quiet > 0) return; this.said.add(id); this.quiet = 7; G.hud.hint(t, 3.4); }; this.quiet = (this.quiet || 0) - rdt; if (G.acorns >= 12) say('nut', '100 acorns is an extra heart'); if (G.kids.some(k => k.gone)) say('gone', 'Two babies left. Keep them close'); if (G.gift.globe || Object.values(G.gift.t).some(v => v > 0)) say('gift', 'Presents hold powers'); if (G.mul > 1) say('mul', 'Catches and near misses multiply acorns'); }
  }
}
