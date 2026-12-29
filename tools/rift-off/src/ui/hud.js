import { el, setText, setStyle, setClass, clamp01, damp, ease, Pool } from './util.js';

/** Everything on screen while you play, except the crosshair and world markers. */
export class Hud {
  constructor(layer, hurtLayer) {
    this.root = layer;

    // Hurt and movement washes, under everything.
    this.speed = el('div', 'speed', hurtLayer);
    this.hurtEl = el('div', 'hurt', hurtLayer);
    this.flashEl = el('div', 'flash', hurtLayer);
    this.grassEl = el('div', 'grass', hurtLayer);
    this._hurt = 0;
    this._hit = 0;
    this._speed = 0;
    this._flash = 0;
    this._flashK = 0;

    // Top centre.
    const top = (this.top = el('div', 'top', layer));
    this.topL = el('div', 'l', top);
    this.topV = el('div', 'v hv', top);
    this.duel = el('div', 'duel', top);
    this.duelA = el('b', 'hv', this.duel);
    this.duelAi = el('i', null, el('div', null, this.duel));
    this.duelBi = el('i', null, el('div', null, this.duel));
    this.duelB = el('b', 'hv', this.duel);
    this.topS = el('div', 's', top);
    this.topT = el('div', 'track', top);
    this.topTi = el('i', null, this.topT);
    this.boss = el('div', 'boss', layer);
    el('b', 'hv', this.boss, 'The Old King');
    this.bossI = el('i', null, el('div', null, this.boss));

    // Score.
    const sc = (this.score = el('div', 'score', layer));
    this.scoreN = el('div', 'n hv', sc, '0');
    this.combo = el('div', 'c hv', sc);
    this.comboT = el('div', 't', sc);
    this.comboI = el('i', null, this.comboT);
    this._shown = 0;
    this._pop = 0;
    this._comboWas = 0;

    this.feed = el('div', 'feed', layer);

    // You.
    const you = (this.you = el('div', 'you', layer));
    const hp = el('div', 'hp', you);
    this.hpN = el('b', 'hv', hp, '100');
    this.hpS = el('span', null, hp);
    this.hpI = el('i', null, el('div', 'bar', you));
    this.pipBox = el('div', 'pips', you);
    this.pips = [];
    this._hp = 1;

    // Gun.
    const gun = (this.gun = el('div', 'gun', layer));
    this.gunN = el('div', 'nm', gun);
    const am = el('div', 'am hv', gun);
    this.amN = el('span', null, am);
    this.amR = el('i', null, am);
    this.rl = el('div', 'rl', gun);
    this.rlI = el('i', null, this.rl);
    const tl = el('div', 'tl', gun);
    this.orbBox = el('div', 'orbs', tl);
    this.orbs = [];
    this.od = el('div', 'od', tl);
    this.odI = el('i', null, this.od);
    this.odT = el('span', 'hv', this.od, '');

    // What the machines know.
    this.watchEl = el('div', 'watch', layer);
    this.watchH = el('i', null, this.watchEl);
    this.watchT = el('b', null, this.watchEl);
    this._known = 0;

    // Words in the middle.
    this.pops = new Pool(5, () => {
      const n = el('div');
      n._b = el('b', null, n);
      n._s = el('span', null, n);
      return n;
    }, el('div', 'pops', layer));
    this.chainEl = el('div', 'chain', layer);
    this.chainB = el('b', 'hv', this.chainEl);
    this._chain = 1;
    this.toastEl = el('div', 'toast', layer);
    this.toastS = el('span', null, this.toastEl);
    this._toast = 1;
    this.bannerEl = el('div', 'banner', layer);
    this.bannerT = el('b', 'hv', this.bannerEl);
    this.bannerS = el('span', null, this.bannerEl);
    this._banner = 1;
    this._bannerLife = 2;
    this.countEl = el('div', 'count hv', layer);
    this._count = 1;
    for (const n of [this.chainEl, this.toastEl, this.bannerEl, this.countEl]) n.style.opacity = '0';
  }

  /* -- one-shot messages -- */
  hurt(k) {
    this._hit = Math.min(1, this._hit + 0.35 + k * 0.6);
  }
  dash() {
    this._speed = 1;
  }
  flash(color, k) {
    this.flashEl.style.background = `radial-gradient(ellipse at 50% 50%,transparent 20%,${color} 130%)`;
    this._flash = k;
  }
  pop(label, points) {
    const it = this.pops.acquire();
    it.life = 1.15;
    for (const o of this.pops.items) if (o.alive && o !== it) o.a = (o.a ?? 0) + 1;
    it.a = 0;
    it.b = 0;
    setText(it.node._b, points ? `+${points}` : '');
    setText(it.node._s, label ?? '');
    this._pop = 1;
  }
  chain(word, n) {
    setText(this.chainB, n > 6 ? `${word} x${n}` : word);
    this._chain = 0;
  }
  toast(text, key) {
    this.toastS.textContent = text;
    if (key) el('kbd', null, this.toastS, key);
    this._toast = 0;
  }
  banner(title, sub, life = 2.1) {
    setText(this.bannerT, title ?? '');
    setText(this.bannerS, sub ?? '');
    this._bannerLife = life;
    this._banner = 0;
  }
  count(v) {
    setText(this.countEl, v);
    this._count = 0;
  }
  kill(e) {
    const n = el('div', e.mine ? 'mine' : null);
    el('span', 'a', n, e.attacker);
    el('em', null, n, e.headshot ? 'shot the head off' : 'dropped');
    el('span', 'v', n, e.victim);
    this.feed.prepend(n);
    n._t = 5;
    while (this.feed.children.length > 5) this.feed.lastChild.remove();
  }

  /* -- every frame -- */
  update(dt, s, g) {
    // hurt: a constant ring when low, a kick on every hit
    const hp = clamp01(s.health / (s.maxHealth || 100));
    this._hit = damp(this._hit, 0, 5, dt);
    this._hurt = damp(this._hurt, clamp01((0.45 - hp) / 0.45), 6, dt);
    const beat = this._hurt > 0.05 ? 0.12 * Math.max(0, Math.sin(s.time * 7)) * this._hurt : 0;
    setStyle(this.hurtEl, 'opacity', clamp01(this._hurt * 0.8 + this._hit * 0.75 + beat).toFixed(2));
    this._speed = damp(this._speed, 0, 6, dt);
    setStyle(this.speed, 'opacity', this._speed.toFixed(2));
    this._flash = damp(this._flash, 0, 5, dt);
    setStyle(this.flashEl, 'opacity', this._flash.toFixed(2));

    // vitals
    this._hp = damp(this._hp, hp, 14, dt);
    setText(this.hpN, Math.ceil(s.health));
    setText(this.hpS, s.maxHealth > 100 ? `of ${s.maxHealth}` : '');
    setStyle(this.hpI, 'transform', `scaleX(${this._hp.toFixed(3)})`);
    setClass(this.you, 'low', hp < 0.36);
    if (g) {
      while (this.pips.length < g.maxDashes) this.pips.push(el('i', null, el('div', null, this.pipBox)));
      for (let i = 0; i < this.pips.length; i++) {
        setStyle(this.pips[i].parentNode, 'display', i < g.maxDashes ? '' : 'none');
        const v = i < g.dashes ? 1 : i === g.dashes ? g.dashRefill : 0;
        setStyle(this.pips[i], 'transform', `scaleX(${v.toFixed(2)})`);
        setStyle(this.pips[i], 'opacity', i < g.dashes ? '1' : '.45');
      }
    }

    // gun
    setText(this.gunN, s.weaponName);
    setText(this.amN, s.reloading ? '' : s.ammo);
    setText(this.amR, s.reloading ? 'Reloading' : s.reserve);
    setClass(this.amR, 'w', s.reloading);
    setClass(this.gun, 'dry', !s.reloading && s.ammo <= Math.max(1, s.magSize * 0.2));
    const f = s.reloading ? s.reloadProgress : s.magSize ? s.ammo / s.magSize : 0;
    setStyle(this.rlI, 'transform', `scaleX(${clamp01(f).toFixed(3)})`);
    if (g) {
      while (this.orbs.length < g.maxGrenades) this.orbs.push(el('i', null, this.orbBox));
      for (let i = 0; i < this.orbs.length; i++) {
        setStyle(this.orbs[i], 'display', i < g.maxGrenades ? '' : 'none');
        setClass(this.orbs[i], 'on', i < g.grenades);
      }
      setStyle(this.od, 'display', g.charge < 0 ? 'none' : '');
      if (g.charge >= 0) {
        setStyle(this.odI, 'transform', `scaleX(${g.charge.toFixed(3)})`);
        setClass(this.od, 'full', g.charge >= 1 || g.adrenaline);
        setText(this.odT, g.adrenaline ? 'Adrenaline' : g.charge >= 1 ? 'Press F' : '');
      }
    }

    // mode
    const t = g?.top ?? s.match;
    setStyle(this.top, 'display', t ? '' : 'none');
    if (t) {
      setText(this.topL, t.label);
      setText(this.topS, t.unit ?? '');
      setClass(this.top, 'warn', !!t.warn);
      setStyle(this.topV, 'display', t.duel ? 'none' : '');
      setStyle(this.duel, 'display', t.duel ? '' : 'none');
      if (t.duel) {
        const max = t.max ?? 100;
        setText(this.duelA, Math.floor(t.duel[0]));
        setText(this.duelB, Math.floor(t.duel[1]));
        setStyle(this.duelAi, 'transform', `scaleX(${clamp01(t.duel[0] / max).toFixed(3)})`);
        setStyle(this.duelBi, 'transform', `scaleX(${clamp01(t.duel[1] / max).toFixed(3)})`);
      } else setText(this.topV, t.value);
      setStyle(this.topT, 'display', t.bar === undefined ? 'none' : '');
      if (t.bar !== undefined) setStyle(this.topTi, 'transform', `scaleX(${clamp01(t.bar).toFixed(3)})`);
    }
    const boss = g?.boss ?? -1;
    setStyle(this.boss, 'display', boss >= 0 ? '' : 'none');
    if (boss >= 0) setStyle(this.bossI, 'transform', `scaleX(${boss.toFixed(3)})`);

    // score
    const solo = !!g?.top;
    setStyle(this.score, 'display', solo ? '' : 'none');
    if (solo) {
      this._shown = Math.abs(g.score - this._shown) < 2 ? g.score : damp(this._shown, g.score, 12, dt);
      if (this._shown > g.score) this._shown = g.score;
      setText(this.scoreN, Math.round(this._shown).toLocaleString('en-US'));
      const on = g.combo >= 2;
      setStyle(this.combo, 'visibility', on ? '' : 'hidden');
      setStyle(this.comboT, 'visibility', on ? '' : 'hidden');
      if (on) {
        if (g.combo !== this._comboWas) this._pop = 1;
        setText(this.combo, `x${(1 + Math.min(4, (g.combo - 1) * 0.25)).toFixed(2).replace(/0$/, '')}`);
        setStyle(this.comboI, 'transform', `scaleX(${clamp01(g.comboLeft).toFixed(2)})`);
      }
      this._comboWas = g.combo;
      this._pop = damp(this._pop, 0, 10, dt);
      setStyle(this.combo, 'transform', `scale(${(1 + this._pop * 0.35).toFixed(3)})`);
    }
    for (const n of [...this.feed.children]) {
      n._t -= dt;
      if (n._t <= 0) n.remove();
      else setStyle(n, 'opacity', clamp01(n._t * 2).toFixed(2));
    }

    // words
    for (const it of this.pops.items) {
      if (!it.alive) continue;
      it.t += dt;
      const u = it.t / it.life;
      if (u >= 1) {
        this.pops.release(it);
        continue;
      }
      it.b = damp(it.b, it.a, 18, dt);
      const x = (1 - ease.outQuint(clamp01(u / 0.14))) * 34;
      setStyle(it.node, 'transform', `translate(${x.toFixed(1)}px,${(it.b * 1.35).toFixed(2)}em)`);
      setStyle(it.node, 'opacity', (Math.min(1, u * 12) * clamp01((1 - u) * 4)).toFixed(2));
    }
    this._chain = this._word(this.chainEl, this._chain, 1.1, dt, 1.5);
    this._toast = this._word(this.toastEl, this._toast, 1.9, dt, 1);
    this._banner = this._word(this.bannerEl, this._banner, this._bannerLife, dt, 1.22);
    this._count = this._word(this.countEl, this._count, 0.85, dt, 1.7);
  }

  /** One quiet line: does anything know you are here? 0 no, 1 something heard, 2 found. */
  watch(dt, known, hidden, off) {
    setStyle(this.watchEl, 'display', off ? 'none' : '');
    this._grass = damp(this._grass ?? 0, off ? 0 : hidden, 6, dt);
    setStyle(this.grassEl, 'opacity', this._grass.toFixed(2));
    if (off) return;
    setClass(this.watchEl, 'wary', known === 1);
    setClass(this.watchEl, 'hunt', known === 2);
    setText(this.watchT, known === 2 ? (hidden > 0.5 ? 'They are searching the grass' : 'They see you') : known === 1 ? 'Something is looking your way' : 'Nothing has seen you yet');
    setText(this.watchH, hidden > 0.5 ? 'Hidden' : '');
  }

  /** Slams in from `big`, holds, fades. */
  _word(node, t, life, dt, big) {
    if (t >= 1) return 1;
    t = Math.min(1, t + dt / life);
    const a = ease.outQuint(clamp01((t * life) / 0.2));
    setStyle(node, 'transform', `scale(${(big + (1 - big) * a).toFixed(3)})`);
    setStyle(node, 'opacity', t >= 1 ? '0' : (Math.min(1, a * 1.4) * clamp01((1 - t) * life * 4)).toFixed(2));
    return t;
  }

  clear() {
    this._chain = this._toast = this._banner = this._count = 1;
    for (const n of [this.chainEl, this.toastEl, this.bannerEl, this.countEl]) setStyle(n, 'opacity', '0');
    this.pops.releaseAll();
    this.feed.replaceChildren();
    this._hit = this._flash = this._hurt = 0;
    this._shown = 0;
  }
}
