/**
 * Draws a frame of the fight.
 *
 * The delivered stage art is baked once into one long canvas, with its own
 * neon reflected into the wet pavement. On top of that, every frame: a bloom
 * of the street's lights, rain, floor reflections of everyone on it, shadows,
 * the fighters, hit light, particles, a grade and a vignette, then the HUD.
 */
import { ART, drawFrame, drawFrameBox } from './assets.js';
import { frameAt } from './anim.js';
import { FIGHTERS, PLAYER, STREET } from './tuning.js';
import { SLOT_COLOURS } from './fx.js';

const FLOOR_Y = 288;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.viewW = STREET.view;
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    this.bg = null;
    this.glow = null;
    this.rain = [];
    this.hpSeen = {};
    this.enemyBars = new Map();
    this.time = 0;
    this.lowPower = false;
  }

  resize() {
    const c = this.canvas;
    const cssW = c.clientWidth || innerWidth;
    const cssH = c.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    // The backing store is capped: pixel art gains nothing past ~2x, and a
    // phone at 3x would push four times the pixels for the same picture.
    const pxH = Math.max(480, Math.min(cssH * dpr, this.lowPower ? 600 : 900));
    const k = pxH / cssH;
    c.width = Math.round(cssW * k);
    c.height = Math.round(pxH);
    this.cssW = cssW;
    this.cssH = cssH;
    this.cssToPx = k;
    // Fit 480 tall; widen up to maxView, pillarbox past it, letterbox if narrower than the design width.
    let scale = c.height / 480;
    let viewW = c.width / scale;
    if (viewW < STREET.view) {
      scale = c.width / STREET.view;
      viewW = STREET.view;
    }
    viewW = Math.min(viewW, STREET.maxView);
    this.scale = scale;
    this.viewW = viewW;
    this.offX = (c.width - viewW * scale) / 2;
    this.offY = (c.height - 480 * scale) / 2;
    if (!this.rain.length) this.makeRain();
  }

  makeRain() {
    this.rain = [];
    for (let i = 0; i < 150; i++) {
      this.rain.push({ x: Math.random() * STREET.maxView, y: Math.random() * 480, s: 0.6 + Math.random() * 0.7, l: 10 + Math.random() * 16 });
    }
  }

  // ------------------------------------------------------------ bake

  bake() {
    const atlas = ART.atlas;
    const W = atlas.stage.width;
    const H = 480;
    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    const g = bg.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#0b0f2a';
    g.fillRect(0, 0, W, H);
    for (const s of atlas.scenery) {
      const a = atlas.anims[s.role]?.[s.anim];
      const f = a?.f[Math.min(s.frame, a.f.length - 1)];
      const img = f && ART.sheets[f[0]];
      if (!img || Math.abs(s.w) < 1) continue;
      g.save();
      g.globalAlpha = s.o;
      g.translate(s.x, s.y);
      if (s.w < 0) g.scale(-1, 1);
      const w = Math.abs(s.w);
      g.drawImage(img, f[1], f[2], f[3], f[4], -s.hx * w, -s.hy * s.h, w, s.h);
      g.restore();
    }

    // Wet street: the walls and their neon, mirrored into the pavement and smeared.
    const band = 150;
    const refl = document.createElement('canvas');
    refl.width = Math.ceil(W / 4);
    refl.height = Math.ceil(band / 4);
    const r = refl.getContext('2d');
    r.imageSmoothingEnabled = true;
    r.save();
    r.translate(0, refl.height);
    r.scale(1, -1);
    r.drawImage(bg, 0, FLOOR_Y - band, W, band, 0, 0, refl.width, refl.height);
    r.restore();
    g.save();
    g.imageSmoothingEnabled = true;
    g.globalAlpha = 0.2;
    g.globalCompositeOperation = 'lighter';
    g.drawImage(refl, 0, FLOOR_Y, W, band * 1.25);
    g.restore();
    // Puddle sheen fading toward the camera.
    const sheen = g.createLinearGradient(0, FLOOR_Y, 0, H);
    sheen.addColorStop(0, 'rgba(120,160,255,0.10)');
    sheen.addColorStop(0.5, 'rgba(40,40,90,0.05)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = sheen;
    g.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    this.bg = bg;

    // Bloom: keep only the bright pixels at quarter size, then soften by scaling.
    const q = document.createElement('canvas');
    q.width = Math.ceil(W / 4);
    q.height = Math.ceil(H / 4);
    const qg = q.getContext('2d');
    qg.drawImage(bg, 0, 0, q.width, q.height);
    try {
      const data = qg.getImageData(0, 0, q.width, q.height);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15;
        const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
        const keep = lum > 150 || (sat > 120 && lum > 90);
        if (!keep) {
          d[i] = d[i + 1] = d[i + 2] = 0;
        }
      }
      qg.putImageData(data, 0, 0);
    } catch {
      /* a tainted canvas (no CORS) just loses the bloom */
    }
    const blur = (src, f) => {
      const t = document.createElement('canvas');
      t.width = Math.max(1, Math.ceil(src.width / f));
      t.height = Math.max(1, Math.ceil(src.height / f));
      const tg = t.getContext('2d');
      tg.imageSmoothingEnabled = true;
      tg.drawImage(src, 0, 0, t.width, t.height);
      return t;
    };
    this.glow = blur(blur(q, 2), 2);
    this.glowMid = blur(q, 1.5);
  }

  // ------------------------------------------------------------ frame

  /**
   * view: { camX, players, enemies, shots, pickups, time }
   * hud:  { mySlot, online, waiting, code, names }
   */
  draw(view, fx, hud, dt) {
    this.time += dt;
    const { ctx, scale } = this;
    const W = this.viewW;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.bg) return;

    // Camera: the sim's 854 window, widened around its centre for wide screens.
    const center = view.camX + STREET.view / 2;
    let cam = center - W / 2;
    cam = Math.max(0, Math.min(STREET.width - W, cam));
    this.cam = cam;
    const sh = fx.shakeA;
    const shx = sh ? (Math.random() - 0.5) * sh : 0;
    const shy = sh ? (Math.random() - 0.5) * sh * 0.6 : 0;
    const zoom = 1 + fx.zoom;

    ctx.save();
    ctx.translate(this.offX, this.offY);
    ctx.beginPath();
    ctx.rect(0, 0, W * scale, 480 * scale);
    ctx.clip();
    ctx.scale(scale, scale);
    ctx.translate(W / 2, 240);
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2 + shx, -240 + shy);
    ctx.imageSmoothingEnabled = false;

    // Street.
    ctx.drawImage(this.bg, cam, 0, W, 480, 0, 0, W, 480);
    ctx.translate(-cam, 0);

    // Neon bloom, breathing a little.
    const flick = 0.42 + Math.sin(this.time * 2.3) * 0.04 + (Math.random() < 0.02 ? -0.12 : 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = flick;
    ctx.drawImage(this.glow, (cam / STREET.width) * this.glow.width, 0, (W / STREET.width) * this.glow.width, this.glow.height, cam, 0, W, 480);
    ctx.globalAlpha = flick * 0.5;
    ctx.drawImage(this.glowMid, (cam / STREET.width) * this.glowMid.width, 0, (W / STREET.width) * this.glowMid.width, this.glowMid.height, cam, 0, W, 480);
    ctx.restore();

    // Special: the street darkens around the move.
    if (fx.specialT > 0) {
      ctx.fillStyle = `rgba(0,0,12,${0.45 * fx.specialT})`;
      ctx.fillRect(cam, 0, W, 480);
    }

    const ents = [];
    for (const p of view.players) ents.push({ kind: 'p', e: p, y: p.y });
    for (const e of view.enemies) ents.push({ kind: 'e', e, y: e.y });
    for (const s of view.shots) ents.push({ kind: 's', e: s, y: s.y });
    for (const k of view.pickups) ents.push({ kind: 'k', e: k, y: k.y });
    ents.sort((a, b) => a.y - b.y);

    // Reflections in the wet street, then shadows.
    ctx.save();
    ctx.beginPath();
    ctx.rect(cam, FLOOR_Y, W, 480 - FLOOR_Y);
    ctx.clip();
    for (const it of ents) this.drawEnt(ctx, it, fx, hud, true);
    ctx.restore();
    for (const it of ents) this.shadow(ctx, it.e, it.kind);

    // Ground rings for players so each knows which one is theirs.
    for (const p of view.players) {
      if (p.st === 'out') continue;
      const c = SLOT_COLOURS[p.slot];
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(this.time * 6) * 0.15;
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, 26, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const it of ents) this.drawEnt(ctx, it, fx, hud, false);

    // Effect sprites (impacts, blood, rubble).
    for (const s of fx.sprites) {
      const fr = frameAt(s.role, s.name, s.t);
      ctx.save();
      if (s.add) ctx.globalCompositeOperation = 'lighter';
      drawFrame(ctx, s.role, s.name, fr, s.x, s.y, false, { scale: s.scale || 1, tint: s.tint ? '#ff3030' : null, tintAlpha: 0.6 });
      ctx.restore();
    }
    this.particles(ctx, fx);

    // Hit light on everything around it.
    if (fx.lights.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const l of fx.lights) {
        const k = 1 - l.t / l.life;
        const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
        g.addColorStop(0, `${l.color}${0.55 * k})`);
        g.addColorStop(1, `${l.color}0)`);
        ctx.fillStyle = g;
        ctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      }
      ctx.restore();
    }

    // Damage numbers.
    for (const t of fx.texts) {
      const k = t.t / t.life;
      const pop = 1 + Math.max(0, (t.pop - 1) * (1 - k * 5));
      ctx.save();
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      this.textOutlined(ctx, t.str, 0, 0, t.size, t.color, 'center');
      ctx.restore();
    }

    this.rainDraw(ctx, cam, W, dt);
    ctx.restore();

    // Screen-space: grade, vignette, flash, then HUD.
    ctx.save();
    ctx.translate(this.offX, this.offY);
    ctx.scale(scale, scale);
    this.grade(ctx, W);
    if (fx.flashA > 0.01) {
      ctx.globalAlpha = fx.flashA;
      ctx.fillStyle = fx.flashColor;
      ctx.globalCompositeOperation = fx.flashColor === '#ffffff' ? 'lighter' : 'source-over';
      ctx.fillRect(0, 0, W, 480);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.hud(ctx, view, fx, hud, W);
    ctx.restore();
  }

  shadow(ctx, e, kind) {
    if (kind === 's' || kind === 'k') return;
    const big = e.boss ? 1.5 : 1;
    const z = Math.max(0, e.z || 0);
    const k = 1 / (1 + z / 120);
    ctx.save();
    ctx.fillStyle = `rgba(0,0,10,${0.45 * k})`;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 1, 24 * big * k, 6.5 * big * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawEnt(ctx, it, fx, hud, mirror) {
    const e = it.e;
    if (it.kind === 'k') {
      const bob = Math.sin(this.time * 5 + e.id) * 3;
      if (mirror) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(e.x, e.y - 22, 0, e.x, e.y - 22, 34);
      g.addColorStop(0, 'rgba(90,255,160,0.45)');
      g.addColorStop(1, 'rgba(90,255,160,0)');
      ctx.fillStyle = g;
      ctx.fillRect(e.x - 34, e.y - 56, 68, 68);
      ctx.restore();
      drawFrame(ctx, 'pickup', 'life_adrenaline_injection', Math.floor(this.time * 12) % 5, e.x, e.y - 24 + bob, false, { scale: 0.14 });
      return;
    }
    if (it.kind === 's') {
      if (e.kind === 'wave') {
        const fr = Math.floor((e.t || 0) * 12) % 3;
        drawFrame(ctx, 'wave', 'onda_do_tubarao', fr, e.x, mirror ? e.y + 20 : e.y - 50, e.vx < 0, {
          scale: 0.24, alpha: mirror ? 0.25 : 0.95, sy: mirror ? -1 : 1,
        });
      } else {
        const fr = Math.floor((e.t || 0) * 10) % 3;
        drawFrame(ctx, 'shot', 'tubaraos', fr, e.x, mirror ? e.y + e.z : e.y - e.z, e.vx < 0, {
          scale: 0.75, alpha: mirror ? 0.22 : 1, sy: mirror ? -1 : 1,
        });
      }
      return;
    }
    const isP = it.kind === 'p';
    const role = isP || e.boss ? 'fighter' : 'enemy';
    const scale = e.boss ? 1.38 : 1;
    let alpha = 1;
    if (e.st === 'dying') alpha = Math.max(0, 1 - (e.t || 0) / 0.9) * (Math.floor(this.time * 20) % 2 ? 0.35 : 1);
    if (isP && e.inv > 0 && !['special', 'fall'].includes(e.st)) alpha *= Math.floor(this.time * 18) % 2 ? 0.45 : 1;
    if (isP && e.st === 'out') alpha *= 0.6;
    const flash = e.flash > 0 ? 1 : 0;
    const tell = !isP && fx.tells.get(e.id);
    const opts = {
      scale,
      alpha: mirror ? alpha * 0.22 : alpha,
      flash: mirror ? 0 : flash,
      sy: mirror ? -1 : 1,
      tint: !mirror && tell ? '#ff2a2a' : null,
      tintAlpha: tell ? 0.55 * (1 - tell.t / 0.5) : 0,
    };
    const y = mirror ? e.y + (e.z || 0) : e.y - (e.z || 0);
    drawFrame(ctx, role, e.anim, e.frame, e.x, y, e.face < 0, opts);
    if (mirror) return;

    // Special aura.
    if (isP && e.st === 'special') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const c = FIGHTERS[e.c].color;
      const g = ctx.createRadialGradient(e.x, e.y - 50, 0, e.x, e.y - 50, 90);
      g.addColorStop(0, `${c}aa`);
      g.addColorStop(1, `${c}00`);
      ctx.fillStyle = g;
      ctx.fillRect(e.x - 90, e.y - 140, 180, 180);
      ctx.restore();
    }

    if (isP) this.playerTag(ctx, e, hud);
    else if (!e.boss) this.enemyBar(ctx, e);
    if (tell && !mirror) {
      ctx.save();
      const k = 1 - tell.t / 0.5;
      ctx.globalAlpha = k;
      this.textOutlined(ctx, '!', e.x, e.y - (e.boss ? 160 : 112) - (e.z || 0), tell.big ? 30 : 22, '#ff3b3b', 'center');
      ctx.restore();
    }
  }

  playerTag(ctx, p, hud) {
    const online = hud.players > 1;
    const top = p.y - (p.z || 0) - 118;
    if (p.st === 'out') {
      const k = Math.min(1, (p.reviveT || 0) / PLAYER.reviveSec);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 40, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#62ffb0';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 40, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
      ctx.restore();
      this.textOutlined(ctx, hud.mySlot === p.slot ? 'WAIT FOR HELP' : 'STAND HERE TO REVIVE', p.x, p.y - 66, 11, '#ffffff', 'center');
      return;
    }
    if (!online) return;
    const c = SLOT_COLOURS[p.slot];
    const label = p.slot === hud.mySlot ? 'YOU' : (p.name || `P${p.slot + 1}`).toUpperCase().slice(0, 12);
    ctx.save();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(p.x - 5, top + 6);
    ctx.lineTo(p.x + 5, top + 6);
    ctx.lineTo(p.x, top + 12);
    ctx.fill();
    ctx.restore();
    this.textOutlined(ctx, label, p.x, top, 11, c, 'center');
  }

  enemyBar(ctx, e) {
    if (!e.max || e.st === 'dying' || e.life >= e.max) return;
    const top = e.y - (e.z || 0) - 104;
    const w = 40;
    const k = Math.max(0, e.life / e.max);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(e.x - w / 2 - 1, top - 1, w + 2, 5);
    ctx.fillStyle = k > 0.5 ? '#ffd23f' : k > 0.25 ? '#ff8a3d' : '#ff3b3b';
    ctx.fillRect(e.x - w / 2, top, w * k, 3);
    ctx.restore();
  }

  particles(ctx, fx) {
    ctx.save();
    for (const p of fx.parts) {
      const k = 1 - p.t / p.life;
      if (p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = k;
        ctx.lineWidth = p.w;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.kind === 'dust') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = k * 0.4;
        ctx.fillStyle = '#9aa4c8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1.6 - k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'drop') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.r, p.r);
      } else if (p.kind === 'ring') {
        ctx.globalCompositeOperation = 'lighter';
        const r = p.max * (1 - k * k);
        ctx.strokeStyle = `${p.color}${0.8 * k})`;
        ctx.lineWidth = 3 + 6 * k;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'confetti') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, k * 3);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillRect(-3, -1.5, 6, 3);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  rainDraw(ctx, cam, W, dt) {
    if (this.lowPower) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(160,190,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const r of this.rain) {
      r.y += 820 * r.s * dt;
      r.x -= 140 * r.s * dt;
      if (r.y > 480) {
        r.y = -20;
        r.x = Math.random() * (W + 80);
      }
      if (r.x < -20) r.x += W + 40;
      const x = cam + r.x;
      ctx.moveTo(x, r.y);
      ctx.lineTo(x + r.l * 0.17, r.y - r.l);
    }
    ctx.stroke();
    // Splashes on the pavement.
    ctx.fillStyle = 'rgba(170,200,255,0.25)';
    for (let i = 0; i < 6; i++) {
      const x = cam + Math.random() * W;
      const y = FLOOR_Y + 20 + Math.random() * (480 - FLOOR_Y - 20);
      ctx.fillRect(x, y, 2 + Math.random() * 3, 1);
    }
    ctx.restore();
  }

  grade(ctx, W) {
    if (!this.vig || this.vigW !== W) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(W / 2);
      c.height = 240;
      const g = c.getContext('2d');
      const r = g.createRadialGradient(c.width / 2, 120, 60, c.width / 2, 120, c.width * 0.62);
      r.addColorStop(0, 'rgba(0,0,0,0)');
      r.addColorStop(1, 'rgba(2,0,18,0.62)');
      g.fillStyle = r;
      g.fillRect(0, 0, c.width, 240);
      const top = g.createLinearGradient(0, 0, 0, 240);
      top.addColorStop(0, 'rgba(40,0,80,0.28)');
      top.addColorStop(0.35, 'rgba(0,0,0,0)');
      top.addColorStop(0.8, 'rgba(0,30,60,0)');
      top.addColorStop(1, 'rgba(0,10,30,0.3)');
      g.fillStyle = top;
      g.fillRect(0, 0, c.width, 240);
      this.vig = c;
      this.vigW = W;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.vig, 0, 0, W, 480);
    ctx.restore();
  }

  // ------------------------------------------------------------ text

  textOutlined(ctx, str, x, y, size, color, align = 'left', weight = 900) {
    ctx.save();
    ctx.font = `italic ${weight} ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size / 5);
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  // ------------------------------------------------------------ HUD

  hud(ctx, view, fx, hud, W) {
    const ps = [...view.players].sort((a, b) => a.slot - b.slot);
    ps.forEach((p, i) => this.panel(ctx, p, i === 0 ? 'left' : 'right', W, fx, hud));

    // Combo counters, under each panel.
    for (const p of ps) {
      const c = fx.combo[p.slot];
      if (!c || c.n < 2) continue;
      const right = ps.indexOf(p) === 1;
      const x = right ? W - 26 : 26;
      const pop = 1 + c.pop * 0.35;
      ctx.save();
      ctx.translate(x, 104);
      ctx.scale(pop, pop);
      ctx.globalAlpha = c.t > 1.5 ? Math.max(0, 1 - (c.t - 1.5) / 0.4) : 1;
      this.textOutlined(ctx, String(c.n), 0, 0, 34, SLOT_COLOURS[p.slot], right ? 'right' : 'left');
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = c.t > 1.5 ? Math.max(0, 1 - (c.t - 1.5) / 0.4) : 1;
      const numW = 22 * String(c.n).length + 6;
      this.textOutlined(ctx, 'HITS', right ? x - numW : x + numW, 108, 13, '#ffffff', right ? 'right' : 'left');
      if (c.word) this.textOutlined(ctx, c.word, x, 132, 15, '#ffe066', right ? 'right' : 'left');
      ctx.restore();
    }

    // Boss bar.
    const bb = fx.bossBar;
    if (bb && view.enemies.some((e) => e.boss)) {
      const w = Math.min(520, W - 80);
      const x = (W - w) / 2;
      const y = 448;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(x - 3, y - 3, w + 6, 16);
      ctx.fillStyle = '#5a0f1a';
      ctx.fillRect(x, y, w, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, w * Math.max(0, bb.shown / bb.max), 10);
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#3aa0ff');
      grad.addColorStop(1, '#a74dff');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w * Math.max(0, bb.life / bb.max), 10);
      ctx.restore();
      this.textOutlined(ctx, bb.name, x, y - 12, 15, '#9fd8ff');
    }

    // Boss entrance card.
    if (fx.bossIntro > 0) {
      const t = 3.2 - fx.bossIntro;
      const bar = Math.min(1, t * 3) * Math.min(1, fx.bossIntro * 2) * 46;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, bar);
      ctx.fillRect(0, 480 - bar, W, bar);
      const slide = Math.min(1, Math.max(0, (t - 0.4) * 3));
      ctx.save();
      ctx.globalAlpha = Math.min(1, fx.bossIntro * 1.5);
      this.textOutlined(ctx, 'BOSS', W / 2 - 160 + 160 * slide, 200, 18, '#ff5d5d', 'center');
      this.textOutlined(ctx, bb?.name || 'TUBARAO', W / 2 + 120 - 120 * slide, 236, 54, '#9fd8ff', 'center');
      ctx.restore();
    }

    // Banner.
    const b = fx.banner;
    if (b) {
      const k = b.t / b.life;
      const ink = Math.min(1, b.t * 6);
      const out = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
      const size = b.big ? 56 : 34;
      const s = 1 + Math.max(0, 0.6 - b.t * 3);
      ctx.save();
      ctx.globalAlpha = ink * out;
      ctx.translate(W / 2, 190);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-W, -size * 0.75, W * 2, size * 1.5);
      this.textOutlined(ctx, b.text, 0, 0, size, b.color, 'center');
      ctx.restore();
    }

    // GO arrow.
    if (fx.goT > 0 && Math.floor(fx.goT * 3) % 2 === 0) {
      drawFrame(ctx, 'arrow', 'seta_pra_frente', Math.floor(this.time * 8) % 4, W - 170, 150, false, { scale: 1 });
    }

    // Notes (joined, left, waiting).
    let ny = 150;
    if (hud.waiting) {
      this.chip(ctx, W / 2, 58, hud.waiting, '#ffffff');
    }
    for (const n of fx.notes) {
      const a = Math.min(1, n.t * 5) * Math.min(1, (n.life - n.t) * 3);
      ctx.save();
      ctx.globalAlpha = a;
      this.chip(ctx, W / 2, ny, n.text, '#ffffff');
      ctx.restore();
      ny += 26;
    }
  }

  chip(ctx, x, y, text, color) {
    ctx.save();
    ctx.font = '700 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    const w = ctx.measureText(text).width + 24;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - w / 2, y - 11, w, 22, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  panel(ctx, p, side, W, fx, hud) {
    const right = side === 'right';
    const x0 = right ? W - 14 : 14;
    const dir = right ? -1 : 1;
    const barW = Math.min(230, W * 0.24);
    const faceS = 44;
    const fx0 = right ? x0 - faceS : x0;
    const out = p.st === 'out';
    const c = SLOT_COLOURS[p.slot];
    // Portrait in a frame.
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, fx0 - 3, 11, faceS + 6, faceS + 6, 8);
    ctx.fill();
    ctx.strokeStyle = c;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    drawFrameBox(ctx, 'face', 'face_of_the_character', out && p.c === 3 ? 4 : p.c, fx0, 14, faceS, faceS, out ? 0.45 : 1);

    const bx = right ? fx0 - 10 - barW : fx0 + faceS + 10;
    const name = (hud.players > 1 && p.slot !== hud.mySlot ? p.name : FIGHTERS[p.c].name) || FIGHTERS[p.c].name;
    this.textOutlined(ctx, name.toUpperCase().slice(0, 14), right ? bx + barW : bx, 20, 14, '#ffffff', right ? 'right' : 'left');
    this.textOutlined(ctx, String(p.score || 0).padStart(6, '0'), right ? bx : bx + barW, 20, 12, c, right ? 'left' : 'right');

    // Life with a trailing damage bar.
    const key = p.slot;
    const k = Math.max(0, p.life / PLAYER.life);
    const seen = this.hpSeen[key] ?? k;
    this.hpSeen[key] = seen > k ? Math.max(k, seen - 0.006) : k;
    const by = 32;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(bx - 2, by - 2, barW + 4, 14);
    ctx.fillStyle = '#3a0b14';
    ctx.fillRect(bx, by, barW, 10);
    ctx.fillStyle = '#ffffff';
    const tr = this.hpSeen[key];
    ctx.fillRect(right ? bx + barW * (1 - tr) : bx, by, barW * tr, 10);
    const lg = ctx.createLinearGradient(0, by, 0, by + 10);
    lg.addColorStop(0, k > 0.3 ? '#fff27a' : '#ff8a8a');
    lg.addColorStop(1, k > 0.3 ? '#f5b400' : '#e01e37');
    ctx.fillStyle = lg;
    ctx.fillRect(right ? bx + barW * (1 - k) : bx, by, barW * k, 10);
    ctx.restore();

    // Special meter, two charges.
    const my = 48;
    const mw = barW * 0.72;
    const mx = right ? bx + barW - mw : bx;
    const m = Math.min(1, p.meter / 100);
    const ready = p.meter >= PLAYER.specialCost;
    const nudge = p.slot === hud.mySlot && fx.meterNudge > 0;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(mx - 2, my - 2, mw + 4, 9);
    ctx.fillStyle = nudge ? '#5a1010' : '#0e1630';
    ctx.fillRect(mx, my, mw, 5);
    const mg = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    mg.addColorStop(0, '#2fd7ff');
    mg.addColorStop(1, '#b45cff');
    ctx.fillStyle = mg;
    ctx.fillRect(right ? mx + mw * (1 - m) : mx, my, mw * m, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(mx + mw / 2 - 1, my, 2, 5);
    if (ready) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 + Math.sin(this.time * 8) * 0.25;
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(mx, my - 1, mw, 7);
    }
    ctx.restore();
    if (ready && p.slot === hud.mySlot && !hud.touch) {
      this.textOutlined(ctx, 'SPECIAL READY', right ? mx : mx + mw + 6, my + 3, 9, '#7fe8ff', right ? 'right' : 'left');
    }
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
