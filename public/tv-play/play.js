/*
 * Playing an Arcade game from the sofa.
 *
 * Every game loads this first. It turns three things into one controller: the
 * TV remote, a real gamepad, and a phone (public/tv-play/pad.html). Games that
 * read gamepads get that controller through navigator.getGamepads. The others
 * get the keys, clicks and drags they already understand.
 *
 * On a computer or a phone it does nothing until a gamepad is connected. The
 * TV page opens games with ?tv=1, which adds the remote, the phone and a menu
 * on Back. How each game is played is in GAMES, at the bottom.
 *
 * A classic script: the games run in a sandboxed frame, where a module without
 * the right header is dropped without a word.
 */
(function () {
  'use strict';

  var me = document.currentScript;
  var slug = (me && me.getAttribute('data-game')) || '';
  var home = me && me.src ? me.src.replace(/[^/]*$/, '') : '/tv-play/';
  var TV = /[?&]tv=1\b/.test(location.search) || !!(me && me.hasAttribute('data-tv'));
  var framed = window.parent !== window;

  /* The games may open inside our own pages and our TV app, not inside
     somebody else's website. (The page headers cannot say this: a Samsung app
     has no web address to name.) The page right around this one is always
     ours, in the TV app too; further out a TV package may have no address.
     A browser that keeps no list of the pages around us still says which one
     opened this. No answer counts as not ours. */
  if (framed) {
    var OURS = /^https?:\/\/(([\w-]+\.)*(riftn\.com|dehub\.io)|localhost|127\.0\.0\.1)(:\d+)?$/;
    var above = location.ancestorOrigins || [(/^https?:\/\/[^/]+/.exec(document.referrer) || [''])[0]];
    var welcome = above.length > 0 && OURS.test(above[0]);
    for (var o = 1; o < above.length; o++) if (/^https?:/.test(above[o]) && !OURS.test(above[o])) welcome = false;
    if (!welcome) {
      location.replace('about:blank');
      return;
    }
  }

  var A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, SELECT = 8, START = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
  var BUTTONS = 16;

  /* ------------------------------------------------ older TV browsers ---- */

  if (TV) {
    [Array, String].forEach(function (T) {
      if (!T.prototype.at) Object.defineProperty(T.prototype, 'at', { configurable: true, writable: true, value: function (i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; } });
    });
    if (!window.structuredClone) window.structuredClone = function (v) { return JSON.parse(JSON.stringify(v)); };
    var C2 = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (C2 && !C2.roundRect) C2.roundRect = function (x, y, w, h, r) {
      r = Math.min(+(r && r.length ? r[0] : r) || 0, w / 2, h / 2);
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r);
      this.closePath();
    };
    /* Many TVs call themselves a touch screen, and the games would then draw
       thumb controls nobody can reach. */
    var realMedia = window.matchMedia;
    window.matchMedia = function (q) {
      return realMedia.call(window, /coarse|hover:\s*none/.test(q) ? 'not all' : q);
    };
    try { Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: function () { return 0; } }); } catch (e) { /* read only here */ }
  }

  /* ------------------------------------------------------ controllers ---- */

  function blank(id) {
    var b = [];
    for (var i = 0; i < 17; i++) b.push({ pressed: false, touched: false, value: 0 });
    return { id: id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: b, timestamp: 0 };
  }
  function setButton(p, i, on) {
    p.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 };
    p.timestamp = performance.now();
  }
  function clear(p) {
    for (var i = 0; i < 17; i++) setButton(p, i, false);
    p.axes = [0, 0, 0, 0];
  }

  var remote = blank('Riftn TV remote (STANDARD GAMEPAD)');
  var remoteUsed = false;
  var phones = [];
  var consolePads = null;
  var realPads = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : function () { return []; };
  /* What a game reads while a menu is open, or until the button that closed
     the menu is let go. */
  var nothing = blank('Riftn controller (STANDARD GAMEPAD)');
  var hush = false;

  function plugged() {
    if (consolePads !== null) return consolePads.slice();
    var list = [], real = [];
    try { real = realPads() || []; } catch (e) { /* switched off in this frame */ }
    for (var i = 0; i < real.length; i++) if (real[i] && real[i].connected) list.push(real[i]);
    return list;
  }
  function everyone() {
    var list = plugged();
    for (var i = 0; i < phones.length; i++) if (phones[i]) list.push(phones[i]);
    return list;
  }

  /* The host sends standard button bits, both sticks and analog triggers.
     Once it takes over, ignore duplicate gamepads from the browser. */
  function setControllers(list) {
    if (!Array.isArray(list) || list.length > 4) return;
    var next = [], before = consolePads ? consolePads.length : 0;
    for (var i = 0; i < list.length; i++) {
      var row = list[i];
      if (!Array.isArray(row) || row.length !== 7) return;
      for (var j = 0; j < 7; j++) {
        if (!Number.isFinite(row[j])) return;
        if (j && (row[j] > 1 || row[j] < (j < 5 ? -1 : 0))) return;
      }
      if (!Number.isInteger(row[0]) || row[0] < 0 || row[0] > 65535) return;
      var pad = blank('Riftn controller ' + (i + 1) + ' (STANDARD GAMEPAD)');
      pad.index = i;
      pad.axes = row.slice(1, 5);
      pad.timestamp = performance.now();
      for (var b = 0; b < BUTTONS; b++) {
        var value = b === LT ? row[5] : b === RT ? row[6] : (row[0] >> b) & 1;
        pad.buttons[b] = { pressed: value >= 0.5, touched: value > 0, value: value };
      }
      next.push(pad);
    }
    consolePads = next;
    if (next.length > before) announce();
  }

  function phoneButton(pad, key, b, on) {
    if (!!(pad.wants >> b & 1) === on) return;
    pad.wants = on ? pad.wants | 1 << b : pad.wants & ~(1 << b);
    if (on) { pressedAt[key] = frames; setButton(pad, b, true); }
    else release(key, function () { if (!(pad.wants >> b & 1)) setButton(pad, b, false); });
  }
  function setPhones(list) {
    var before = phones.filter(Boolean).length;
    phones = (list || []).map(function (p, i) {
      if (!p) return null;
      var pad = phones[i] || blank('Riftn phone ' + (i + 1) + ' (STANDARD GAMEPAD)');
      pad.axes = p.a;
      for (var b = 0; b < BUTTONS; b++) phoneButton(pad, i + ':' + b, b, !!(p.b >> b & 1));
      return pad;
    });
    if (phones.filter(Boolean).length > before) announce();
  }

  /** All controllers as one, for menus and for the games that know only keys. */
  function together(list) {
    var axes = [0, 0, 0, 0], buttons = [], i, j, v;
    for (i = 0; i < BUTTONS; i++) buttons[i] = false;
    for (j = 0; j < list.length; j++) {
      for (i = 0; i < 4; i++) {
        v = list[j].axes[i] || 0;
        if (Math.abs(v) < 0.2) v = 0;
        if (Math.abs(v) > Math.abs(axes[i])) axes[i] = v;
      }
      for (i = 0; i < BUTTONS; i++) {
        var b = list[j].buttons[i];
        if (b && (b.pressed || b.value > 0.4)) buttons[i] = true;
      }
    }
    return { axes: axes, buttons: buttons };
  }

  /* -------------------------------------------------- keys and clicks ---- */

  var KEYS = {
    Space: [' ', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38],
    ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], ShiftLeft: ['Shift', 16],
  };
  var held = {};
  function sendKey(type, code, repeat) {
    var k = KEYS[code] || [code.replace(/^Key|^Digit/, '').toLowerCase(), code.charCodeAt(code.length - 1)];
    var e = new KeyboardEvent(type, { key: k[0], code: code, keyCode: k[1], which: k[1], bubbles: true, cancelable: true, repeat: !!repeat });
    (document.activeElement && document.activeElement !== document.body && !field(document.activeElement) ? document.activeElement : document.body || document).dispatchEvent(e);
  }
  function tapKey(code) { sendKey('keydown', code); setTimeout(function () { sendKey('keyup', code); }, 60); }
  function holdKeys(want, repeats) {
    var now = performance.now(), code;
    for (code in held) if (!want[code]) { delete held[code]; sendKey('keyup', code); }
    for (code in want) if (want[code]) {
      if (!held[code]) { held[code] = now + 260; sendKey('keydown', code); }
      else if (repeats && now > held[code]) { held[code] = now + 85; sendKey('keydown', code, true); }
    }
  }

  /* A pointer made here is not one the browser knows, so capturing it throws. */
  var POINTER = 77;
  var captured = null;
  ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'].forEach(function (name) {
    var real = Element.prototype[name];
    if (!real) return;
    Element.prototype[name] = function (id) {
      if (id !== POINTER) return real.call(this, id);
      if (name === 'hasPointerCapture') return captured === this;
      captured = name === 'setPointerCapture' ? this : null;
    };
  });
  function pointer(type, el, x, y, more) {
    var down = more && more.buttons ? 1 : 0;
    var o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: type === 'pointermove' ? -1 : 0, buttons: down, pointerId: POINTER, pointerType: 'mouse', isPrimary: true };
    for (var k in more) o[k] = more[k];
    el = captured || el;
    if (!el) return;
    el.dispatchEvent(new PointerEvent(type, o));
    var mouse = { pointerdown: 'mousedown', pointerup: 'mouseup', pointermove: 'mousemove' }[type];
    if (mouse) { o.button = Math.max(0, o.button); el.dispatchEvent(new MouseEvent(mouse, o)); }
    if (type === 'pointerup') captured = null;
  }
  function clickAt(el, x, y) {
    pointer('pointermove', el, x, y);
    pointer('pointerdown', el, x, y, { buttons: 1 });
    pointer('pointerup', el, x, y);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, detail: 1 }));
  }
  function wheelAt(x, y, by) {
    var el = document.elementFromPoint(x, y);
    if (el) el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaY: by, view: window }));
  }

  /* ---------------------------------------- moving through the buttons ---- */

  var CAN = 'button,a[href],input,select,textarea,summary,[role="button"],[role="slider"],[tabindex="0"],[data-tv-stop]';
  var here = null, hereBox = null, hereKey = '', editing = false, lastRoot = null, remembered = '';

  function field(el) { return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable; }
  function stepper(el) { return el.tagName === 'SELECT' || (el.tagName === 'INPUT' && /^(range|number)$/.test(el.type)); }
  function shown(el) {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[hidden],[inert]')) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    var s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.05) return false;
    for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) if (+getComputedStyle(p).opacity < 0.05) return false;
    return true;
  }
  function stops(root) {
    var more = game.stops ? ',' + game.stops : '', out = [], all = root.querySelectorAll(CAN + more);
    for (var i = 0; i < all.length; i++) if (shown(all[i]) && !(game.skip && all[i].matches(game.skip))) out.push(all[i]);
    return out;
  }
  function nameOf(el) { return el.id || el.getAttribute('data-i') || el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 40); }
  function land(el, quiet) {
    if (here && here !== el) here.classList.remove('tv-here');
    here = el;
    editing = false;
    if (!el) return;
    el.classList.add('tv-here');
    if (!field(el)) try { el.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    hereBox = el.getBoundingClientRect();
    hereKey = nameOf(el);
    if (!quiet) buzz(8);
  }
  /** Menus redraw themselves all the time: find the same button again. */
  function keepPlace(root) {
    if (root !== lastRoot) { lastRoot = root; if (here && !root.contains(here)) { here.classList.remove('tv-here'); here = null; hereBox = null; } }
    if (here && here.isConnected && root.contains(here) && shown(here)) {
      if (!here.classList.contains('tv-here')) here.classList.add('tv-here');
      return;
    }
    var all = stops(root), i, best = null, far = 1e9;
    if (!all.length) { here = null; return; }
    if (hereBox) {
      for (i = 0; i < all.length; i++) if (hereKey && nameOf(all[i]) === hereKey) { land(all[i], true); return; }
      best = typeof game.first === 'function' && root !== sheet ? game.first(root) : null;
      if (best && root.contains(best) && shown(best)) { land(best, true); return; }
      best = null;
      for (i = 0; i < all.length; i++) {
        var r = all[i].getBoundingClientRect(), d = Math.hypot(r.left - hereBox.left, r.top - hereBox.top);
        if (d < far) { far = d; best = all[i]; }
      }
      land(best, true);
      return;
    }
    var first = typeof game.first === 'function' ? game.first(root) : game.first && root.querySelector(game.first);
    land(first && root.contains(first) && shown(first) ? first : all[0], true);
  }
  /** The nearest button that way. Straight ahead beats close by. */
  function step(root, dx, dy) {
    if (!here) return;
    var a = here.getBoundingClientRect(), all = stops(root), best = null, low = 1e9;
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    for (var i = 0; i < all.length; i++) {
      if (all[i] === here || all[i].contains(here) || here.contains(all[i])) continue;
      var r = all[i].getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      var ahead = dx ? (x - ax) * dx : (y - ay) * dy;
      if (ahead < 3) continue;
      var gap = dx ? Math.max(0, r.top - a.bottom + 2, a.top - r.bottom + 2) : Math.max(0, r.left - a.right + 2, a.left - r.right + 2);
      var off = dx ? Math.abs(y - ay) : Math.abs(x - ax);
      var edge = Math.max(0, dx ? (dx > 0 ? r.left - a.right : a.left - r.right) : (dy > 0 ? r.top - a.bottom : a.top - r.bottom));
      var cost = edge + ahead * 0.35 + gap * 3 + off * (gap ? 0.6 : 0.3);
      if (cost < low) { low = cost; best = all[i]; }
    }
    if (best) land(best);
    else scrollOn(root, dx, dy);
  }
  /** Nothing further that way: let the words be read. */
  function scrollOn(root, dx, dy) {
    for (var p = here; p; p = p.parentElement) {
      var way = dy ? 'Y' : 'X', size = dy ? 'Height' : 'Width';
      if (p['scroll' + size] > p['client' + size] + 2 && /auto|scroll/.test(getComputedStyle(p)['overflow' + way])) { p.scrollBy(dx * 160, dy * 160); return; }
      if (p === root) return;
    }
  }
  function nudge(el, by) {
    if (el.tagName === 'SELECT') el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + by));
    else {
      var min = el.min === '' ? -1e9 : +el.min, max = el.max === '' ? 1e9 : +el.max;
      var size = +el.step || 1;
      if (el.type === 'range' && (max - min) / size > 24) size *= Math.round((max - min) / size / 20);
      el.value = Math.max(min, Math.min(max, (+el.value || 0) + by * size));
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function choose() {
    if (!here) return;
    var el = here;
    if (stepper(el) && el.type !== 'range') { editing = !editing; el.classList.toggle('tv-edit', editing); return; }
    if (field(el) && !/^(checkbox|radio|range|button|submit)$/.test(el.type)) { el.focus(); return; }
    var r = el.getBoundingClientRect();
    buzz(16);
    clickAt(el, r.left + r.width / 2, r.top + r.height / 2);
  }
  function go(root, dx, dy) {
    if (here && stepper(here) && (editing || (here.type === 'range' && dx))) { nudge(here, dx || -dy); return; }
    step(root, dx, dy);
  }

  /* ------------------------------------------------------- the pointer ---- */

  var cursor = null, cx = 0, cy = 0, dragging = null, arrowsMove = false;
  function showCursor(on) {
    if (!cursor && on) {
      cursor = document.createElement('div');
      cursor.id = 'tv-cursor';
      cursor.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M4 2l15 11-7 1.200L8.500 21z" fill="#fff" stroke="#0b0b0d" stroke-width="1.600" stroke-linejoin="round"/></svg>';
      document.body.appendChild(cursor);
      cx = innerWidth / 2; cy = innerHeight / 2;
    }
    if (cursor) cursor.style.display = on ? '' : 'none';
  }
  function under() {
    var el = document.elementFromPoint(cx, cy);
    return el && el.closest('#tv-sheet') ? null : el;
  }
  function driveCursor(s, dt) {
    var sp = innerWidth * 0.55, dx = s.axes[0] || 0, dy = s.axes[1] || 0;
    var pan = [s.axes[2], s.axes[3]];
    if (remoteUsed && arrowsMove) { pan = [dx, dy]; dx = dy = 0; }
    if (dx || dy) {
      var k = dx * dx + dy * dy, slow = remoteUsed ? Math.min(1, 0.25 + (performance.now() - (driveCursor.t || (driveCursor.t = performance.now()))) / 700) : Math.max(0.12, Math.min(1, k));
      cx += dx * sp * slow * dt; cy += dy * sp * slow * dt;
      /* Past the edge the view itself moves. */
      if (cx < 0 || cx > innerWidth) pan[0] = cx < 0 ? -0.8 : 0.8;
      if (cy < 0 || cy > innerHeight) pan[1] = cy < 0 ? -0.8 : 0.8;
      cx = Math.max(0, Math.min(innerWidth - 2, cx)); cy = Math.max(0, Math.min(innerHeight - 2, cy));
      if (!dragging) pointer('pointermove', under(), cx, cy, { movementX: dx, movementY: dy });
    } else driveCursor.t = 0;
    showCursor(true);
    cursor.style.transform = 'translate(' + (cx - 5) + 'px,' + (cy - 3) + 'px)';

    if (pan[0] || pan[1]) {
      var canvas = document.querySelector(game.cursor) || document.body;
      if (!dragging) { dragging = { el: canvas, x: innerWidth / 2, y: innerHeight / 2 }; pointer('pointerdown', canvas, dragging.x, dragging.y, { buttons: 1 }); }
      var mx = -pan[0] * innerWidth * 0.4 * dt, my = -pan[1] * innerWidth * 0.4 * dt;
      dragging.x += mx; dragging.y += my;
      pointer('pointermove', dragging.el, dragging.x, dragging.y, { buttons: 1, movementX: mx, movementY: my });
    } else if (dragging) { pointer('pointerup', dragging.el, dragging.x, dragging.y); dragging = null; }

    if (s.fresh[A]) { var el = under(); if (el) { if (field(el)) el.focus(); clickAt(el, cx, cy); if (el.click && el.closest('button,a,label,summary')) buzz(16); } }
    if (s.buttons[RT] || s.buttons[LT]) wheelAt(innerWidth / 2, innerHeight / 2, (s.buttons[RT] ? -1 : 1) * 900 * dt);
    if (s.fresh[Y] && remoteUsed) turnArrows();
  }
  function turnArrows() {
    arrowsMove = !arrowsMove;
    say(arrowsMove ? 'The arrows now move the view' : 'The arrows now move the pointer');
  }

  /* -------------------------------------------------------- the remote ---- */

  /* Arrows, OK and Back are on every remote. The rest are extras. Key numbers
     are used because TVs do not agree on key names. */
  var WAYS = { 37: LEFT, 38: UP, 39: RIGHT, 40: DOWN };
  var EXTRA = { 179: 'play', 10252: 'play', 415: 'play', 19: 'play', 85: 'play', 228: 'next', 417: 'next', 227: 'prev', 412: 'prev', 427: 'next', 33: 'next', 428: 'prev', 34: 'prev' };
  var okTimer = 0, okLong = false;
  var pressedNow = {}, pressedAt = {}, frames = 0, later = [];
  /** A tap can be over before a slow TV has drawn a frame. The game reads the
      controller once a frame, so every press lasts for at least two. */
  function release(key, run) {
    if (!running || frames - (pressedAt[key] || 0) >= 2) run();
    else later.push({ at: pressedAt[key] + 2, run: run });
  }
  function overdue() {
    if (!later.length) return;
    var due = later.filter(function (l) { return frames >= l.at; });
    later = later.filter(function (l) { return frames < l.at; });
    due.forEach(function (l) { l.run(); });
  }

  function remoteButton(name, on) {
    var map = game.remote || {}, to = map[name];
    if (to === undefined) to = { left: 'x-', right: 'x+', up: 'y-', down: 'y+', ok: A, play: Y, next: RB, prev: LB }[name];
    if (to === null || to === undefined) return;
    (Array.isArray(to) ? to : [to]).forEach(function (t) {
      if (typeof t === 'number') setButton(remote, t, on);
      else remote.axes[{ x: 0, y: 1, X: 2, Y: 3 }[t[0]]] = on ? (t[1] === '-' ? -1 : 1) * (+t.slice(2) || 1) : 0;
    });
  }
  function letGo() {
    for (var n in pressedNow) delete pressedNow[n];
    clearTimeout(okTimer);
    clear(remote);
  }
  function onRemote(e) {
    if (!e.isTrusted && !e.fromHost) return;
    if (game.asleep && game.asleep()) { if (game.forward && game.forward(e)) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    var c = e.keyCode, on = e.type === 'keydown', ways = c in WAYS;
    var ok = c === 13 || c === 23 || c === 66 || c === 195, back = c === 10009 || c === 27 || c === 461 || c === 8 || c === 4 || c === 166;
    var extra = EXTRA[c];
    var typing = document.activeElement && field(document.activeElement) && !stepper(document.activeElement);
    if (typing) {
      if (c === 65376 || c === 65385 || back && c !== 8 || c === 38 || c === 40) { document.activeElement.blur(); e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (!ways && !ok && !back && !extra) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (on) wake(true);
    if (back) { if (on && !e.repeat) goBack(); return; }
    if (e.repeat) return;
    var name = ways ? { 37: 'left', 38: 'up', 39: 'right', 40: 'down' }[c] : ok ? 'ok' : extra;
    if (on === !!pressedNow[name]) return;
    pressedNow[name] = on;
    if (on) { pressedAt[name] = frames; act(name, true); } else release(name, function () { if (!pressedNow[name]) act(name, false); });
  }
  function act(name, on) {
    var ok = name === 'ok', ways = { left: LEFT, up: UP, right: RIGHT, down: DOWN }[name];
    if (ways) menuPad[ways] = on;
    if (ok) menuPad[A] = on;
    if (menuOpen) return;
    if (ok && game.hold !== undefined) {
      if (on) { okLong = false; okTimer = setTimeout(function () { okLong = true; remoteButton('ok', false); setButton(remote, game.hold, true); }, 380); }
      else { clearTimeout(okTimer); if (okLong) setButton(remote, game.hold, false); }
    }
    if (game.press && game.press(name, on, remote)) return;
    remoteButton(name, on);
  }
  /* What the remote says to a menu, whatever its keys mean in the game. */
  var menuPad = {};

  /* -------------------------------------------------------- our menu ------ */

  var sheet = null, menuOpen = false, told = null, note = null, noteTimer = 0, hint = '';
  function css() {
    if (document.getElementById('tv-css')) return;
    var s = document.createElement('style');
    s.id = 'tv-css';
    s.textContent = '.tv-here{outline:4px solid #fff!important;outline-offset:3px!important;box-shadow:0 0 0 3px #0b0b0d,0 0 0 9px rgba(0,0,0,.45)!important}' +
      'g.tv-here{outline:0!important;box-shadow:none!important;filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 5px #fff) brightness(1.2)}' +
      'g.tv-here .hx{stroke:#fff!important;stroke-opacity:1!important;stroke-width:4px!important}' +
      '.tv-edit{outline-color:#ffd27a!important}' +
      '#tv-cursor{position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;filter:drop-shadow(0 2px 5px #000a)}' +
      '#tv-sheet{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483200;display:flex;align-items:center;justify-content:center;background:rgba(1,3,5,.82);color:#f4f4f5;font:500 max(15px,2.6vh)/1.4 Manrope,system-ui,sans-serif;text-align:left}' +
      '#tv-sheet .box{width:min(92vw,164vh);max-height:94vh;overflow:auto;background:#111114;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:3.2vh}' +
      '#tv-sheet h2{all:unset;display:block;font:700 1.4em/1.2 Manrope,system-ui,sans-serif;margin-bottom:2vh}' +
      '#tv-sheet dl{display:grid;grid-template-columns:repeat(var(--across,4),1fr);gap:1.8vh;margin:0 0 .8vh}#tv-sheet dl div{min-width:0}' +
      '#tv-sheet img,#tv-sheet canvas{display:block;width:100%;height:auto;max-height:var(--tall,30vh);aspect-ratio:3/2;object-fit:cover;border-radius:10px;background:#1d1d21}' +
      '#tv-sheet dt{margin-top:1.1vh;font-weight:700;color:#fff}#tv-sheet dd{margin:0;line-height:1.3;color:rgba(255,255,255,.85)}' +
      '#tv-sheet .row{display:flex;flex-wrap:wrap;margin-right:-1.6vh}' +
      '#tv-sheet button{all:unset;box-sizing:border-box;flex:1 1 auto;margin:1.6vh 1.6vh 0 0;padding:1.6vh 2.4vh;border-radius:10px;text-align:center;background:rgba(255,255,255,.08);font:600 1em/1.3 Manrope,system-ui,sans-serif;color:#fff;cursor:pointer}' +
      '#tv-sheet button.tv-here{background:#fff;color:#09090b}' +
      '#tv-note{position:fixed;left:50%;bottom:7vh;transform:translateX(-50%);z-index:2147483100;width:max-content;max-width:90vw;padding:1.4vh 2.4vh;border-radius:12px;background:rgba(17,17,20,.92);color:#fff;font:600 max(14px,2.5vh)/1.4 Manrope,system-ui,sans-serif;text-align:center;pointer-events:none;transition:opacity .25s}' +
      (TV && game.css ? game.css : '');
    document.head.appendChild(s);
  }
  function say(text, ms) {
    if (!document.body) return;
    css();
    if (!note) { note = document.createElement('div'); note.id = 'tv-note'; note.setAttribute('role', 'status'); }
    (document.querySelector('dialog[open]') || document.body).appendChild(note);
    note.textContent = text;
    note.style.opacity = 1;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { note.style.opacity = 0; }, ms || 3500);
  }
  function helpNow() {
    var h = game.help || {};
    return remoteUsed ? h.remote : h.pad || h.remote;
  }
  /** A short loop of the move itself, filmed in the game. */
  function moving(name) {
    var i = new Image();
    i.alt = ''; i.width = 240; i.height = 160;
    i.onerror = function () { i.remove(); };
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) i.onload = function () { freeze(i); };
    i.src = home + 'moves/' + slug + '/' + name + '.webp';
    return i;
  }
  function freeze(i) {
    var c = document.createElement('canvas');
    c.width = 240; c.height = 160;
    c.getContext('2d').drawImage(i, 0, 0, 240, 160);
    if (i.parentNode) i.parentNode.replaceChild(c, i);
  }
  function openSheet() {
    if (sheet) return;
    css();
    letGo(); holdKeys({});
    if (game.pause) try { game.pause(true); } catch (e) { /* still loading */ }
    sheet = document.createElement('div');
    sheet.id = 'tv-sheet';
    var box = document.createElement('div'), h = document.createElement('h2'), list = document.createElement('dl');
    box.className = 'box';
    h.textContent = document.title.split(/[|\u00b7\u2022]/)[0].replace(/^Play /, '').trim() || 'Paused';
    box.appendChild(h);
    (helpNow() || []).forEach(function (row) {
      var tile = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd');
      if (row[2]) tile.appendChild(moving(row[2]));
      a.textContent = row[0]; b.textContent = row[1];
      tile.appendChild(a); tile.appendChild(b);
      list.appendChild(tile);
    });
    if (list.children.length) box.appendChild(list);
    /* Five in a row, or two even rows. */
    list.style.setProperty('--across', list.children.length > 5 ? Math.ceil(list.children.length / 2) : Math.max(2, list.children.length));
    if (list.children.length > 5) list.style.setProperty('--tall', '21vh');
    var row = document.createElement('div');
    row.className = 'row';
    box.appendChild(row);
    function add(text, run, stay) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.addEventListener('click', function (e) { e.stopPropagation(); if (!stay) closeSheet(); if (run) run(); });
      ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'mousemove'].forEach(function (t) { b.addEventListener(t, function (e) { e.stopPropagation(); }); });
      row.appendChild(b);
    }
    add('Keep playing');
    if (game.cursor) add(arrowsMove ? 'Arrows move the pointer' : 'Arrows move the view', turnArrows);
    (game.also || []).forEach(function (one) { var el = one[1]; if (!one[2] || one[2]()) add(one[0], el); });
    if (TV && framed) add('Use a phone as the controller', function () { tell('phone'); }, true);
    if (framed) add('Leave game', leave);
    sheet.appendChild(box);
    /* A <dialog> covers everything else, so the menu goes inside an open one. */
    (document.querySelector('dialog[open]') || document.body).appendChild(sheet);
    hereBox = null; hereKey = '';
  }
  function closeSheet() {
    if (!sheet) return;
    sheet.remove(); sheet = null; here = null; hereBox = null; hereKey = '';
    hush = true;
    if (game.pause) try { game.pause(false); } catch (e) { /* gone */ }
    window.focus();
  }
  function goBack() {
    if (game.asleep && game.asleep()) { game.passBack(); return; }
    if (sheet) { closeSheet(); return; }
    if (editing) { editing = false; if (here) here.classList.remove('tv-edit'); return; }
    var root = menuRoot();
    if (root && game.back && game.back(root)) return;
    openSheet();
  }
  function tell(type, more) {
    if (!framed) return;
    var m = { source: 'tv-play', type: type };
    for (var k in more) m[k] = more[k];
    window.parent.postMessage(m, '*');
  }
  function leave() {
    if (TV) { tell('exit'); return; }
    if (game.source) window.parent.postMessage({ source: game.source, type: 'exit' }, '*');
  }
  function buzz(ms) { if (phones.length) tell('buzz', { ms: ms }); }

  /* ------------------------------------------------------------- loop ---- */

  function menuRoot() {
    if (sheet) return sheet;
    try { return game.menu ? game.menu() : null; } catch (e) { return null; }
  }
  var was = [], wayAt = 0, wayWas = '', running = false, last = 0;

  function frame(t) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    frames++;
    overdue();
    if (!document.body || (game.asleep && game.asleep())) return;
    var list = everyone(), root = menuRoot(), i;
    var pads = together(list);
    for (i = 0; i < BUTTONS; i++) if (menuPad[i]) pads.buttons[i] = true;
    pads.fresh = pads.buttons.map(function (b, k) { return b && !was[k]; });
    var any = pads.buttons.some(Boolean) || pads.axes.some(Boolean);
    if (list.length && together(list).buttons.some(Boolean)) wake(false);

    if (!!root !== menuOpen) {
      menuOpen = !!root;
      letGo(); holdKeys({});
      if (dragging) { pointer('pointerup', dragging.el, dragging.x, dragging.y); dragging = null; }
      if (root) { showCursor(false); css(); }
      else if (here) { here.classList.remove('tv-here'); if (here.blur) here.blur(); here = null; hereBox = null; hush = true; }
      wayWas = 'x';
    }
    /* A board is steered like a menu, but a phone should still show its moves. */
    var busy = !!root && !(game.board && !sheet && !openDialog());
    if (busy !== told) { told = busy; tell('mode', { menu: busy }); }
    if (hint && !root && t > 2500) { if (remoteUsed || !list.length) say(hint, 6000); hint = ''; }
    if (hush && !any) hush = false;

    if (pads.fresh[START]) goBack();
    else if (root) {
      keepPlace(root);
      var b = pads.buttons, ax = pads.axes;
      var dx = (b[RIGHT] || ax[0] > 0.55 ? 1 : 0) - (b[LEFT] || ax[0] < -0.55 ? 1 : 0);
      var dy = (b[DOWN] || ax[1] > 0.55 ? 1 : 0) - (b[UP] || ax[1] < -0.55 ? 1 : 0);
      if (dx && dy) { if (Math.abs(ax[0]) > Math.abs(ax[1])) dy = 0; else dx = 0; }
      var way = dx + ',' + dy;
      if (wayWas === 'x') { if (way === '0,0') wayWas = way; }
      else if (way === '0,0') wayWas = way;
      else if (way !== wayWas) { wayWas = way; wayAt = t + 380; go(root, dx, dy); }
      else if (t > wayAt) { wayAt = t + 105; go(root, dx, dy); }
      if (!hush && pads.fresh[A]) choose();
      else if (pads.fresh[B]) { if (sheet) closeSheet(); else if (editing) choose(); else if (game.back) game.back(root); }
      if (!sheet && game.shortcuts) for (i in game.shortcuts) if (pads.fresh[i]) { var el = document.querySelector(game.shortcuts[i]); if (el && shown(el)) el.click(); }
      if (!sheet && remoteUsed && pressedNow.play && game.shortcuts) { delete pressedNow.play; var pl = document.querySelector(game.shortcuts[Y]); if (pl && shown(pl)) pl.click(); }
    } else if (!hush) {
      var s = game.native ? null : together(list.concat(remoteUsed ? [remote] : []));
      if (s) {
        s.fresh = s.buttons.map(function (on, k) { return on && !(frame.play || [])[k]; });
        frame.play = s.buttons.slice();
        if (game.play) game.play(s, dt);
        if (game.cursor) driveCursor(s, dt);
        if (game.keys) {
          var want = {}, k = game.keys(s);
          for (var c in k) if (k[c]) want[c] = true;
          holdKeys(want, game.repeats);
        }
      } else if (game.play) game.play(together(list.concat(remoteUsed ? [remote] : [])), dt);
    }
    was = pads.buttons;
  }
  function wake(byRemote) {
    remoteUsed = byRemote;
    if (!document.documentElement.hasAttribute('data-tv-play')) document.documentElement.setAttribute('data-tv-play', '');
  }
  function run() {
    if (running) return;
    running = true;
    css();
    requestAnimationFrame(frame);
  }

  /* What the games see. Real gamepads and phones keep their own places, so two
     people are two players. The remote is the last one. */
  navigator.getGamepads = function () {
    if (!running) return realPads();
    if (game.deaf) return [];
    var list = everyone();
    if (remoteUsed && TV) list.unshift(remote);
    if (menuOpen || hush) list = list.length ? [nothing] : [];
    return list.map(function (p, i) {
      /* Start belongs to the menu here, or two menus would open at once. */
      var b = [];
      for (var j = 0; j < Math.max(17, p.buttons.length); j++) b.push(j === START || !p.buttons[j] ? { pressed: false, touched: false, value: 0 } : p.buttons[j]);
      return { id: p.id, index: i, connected: true, mapping: p.mapping || 'standard', axes: p.axes.length > 3 ? p.axes : [p.axes[0] || 0, p.axes[1] || 0, 0, 0], buttons: b, timestamp: p.timestamp, vibrationActuator: p.vibrationActuator };
    });
  };
  function announce() {
    var e;
    try { e = new Event('gamepadconnected'); e.gamepad = nothing; window.dispatchEvent(e); } catch (err) { /* nobody listens */ }
  }

  /* ------------------------------------------------------------ games ---- */

  /** The one of these closest to a spot on the screen, given as shares of it. */
  function closest(s, x, y) {
    var all = document.querySelectorAll(s), best = null, low = 1e9;
    for (var i = 0; i < all.length; i++) {
      var r = all[i].getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - x * innerWidth, r.top + r.height / 2 - y * innerHeight);
      if (r.width && d < low) { low = d; best = all[i]; }
    }
    return best;
  }
  /** Chess starts on your own side of the board, wherever the board is. */
  function ownPawn() {
    var g = document.getElementById('grid'), r = g && g.getBoundingClientRect();
    return r && r.width ? closest('.cell', (r.left + r.width * 0.55) / innerWidth, (r.top + r.height * 0.8) / innerHeight) : null;
  }
  function q(s) { var el = document.querySelector(s); return el && shown(el) ? el : null; }
  function openDialog() { var d = document.querySelectorAll('dialog[open]'); return d[d.length - 1] || null; }
  function press(s) { var el = document.querySelector(s); if (el) el.click(); return !!el; }
  function moveKeys(s) {
    return { KeyW: s.axes[1] < -0.35 || s.buttons[UP], KeyS: s.axes[1] > 0.35 || s.buttons[DOWN], KeyA: s.axes[0] < -0.35 || s.buttons[LEFT], KeyD: s.axes[0] > 0.35 || s.buttons[RIGHT] };
  }
  /* One key at a time is all most remotes send, so walking is a switch: Up
     sets off, Down stops, and Down again steps back. */
  var walking = false;
  function walkSwitch(name, on, pad) {
    if (name === 'up' && on) { walking = true; pad.axes[1] = -1; return true; }
    if (name === 'down') {
      if (on && walking) { walking = false; pad.axes[1] = 0; } else pad.axes[1] = on ? 1 : 0;
      return true;
    }
    return name === 'up';
  }

  var GAMES = {
    'home-for-christmas': {
      source: 'home-for-christmas-game', native: true, first: '.go',
      menu: function () { return document.body.className === 'asleep' ? null : q('#ui .menu'); },
      remote: { up: [A, 'y-'], down: [B, 'y+'], left: 'x-', right: 'x+', ok: A },
      pause: function (on) { var g = window.G; if (g && g.hud && (on ? g.mode === 'play' && !g.paused : g.paused)) g.hud.pause(); },
      help: {
        remote: [['Left, Right', 'Steer', 'steer'], ['Up or OK', 'Jump, hold to glide', 'jump'], ['Down', 'Duck', 'duck']],
        pad: [['Left stick', 'Steer', 'steer'], ['A', 'Jump, hold to glide', 'jump'], ['B', 'Duck', 'duck']],
      },
    },
    faultline: {
      source: 'faultline-game', repeats: true,
      css: 'footer,footer~p{display:none!important}main{width:min(94vw,130vh)!important;font-size:2.4vh}h1{font-size:4vh!important}main canvas{max-height:70vh!important}p,button,input{font-size:2.4vh!important}', first: '#start', skip: '#exit,[data-action]',
      menu: function () { var s = document.getElementById('start'), p = document.getElementById('pause'); return s && (!s.disabled || (p && p.textContent === 'Resume')) ? document.querySelector('main') : null; },
      keys: function (s) {
        return { ArrowLeft: s.axes[0] < -0.5 || s.buttons[LEFT], ArrowRight: s.axes[0] > 0.5 || s.buttons[RIGHT], ArrowDown: s.axes[1] > 0.5 || s.buttons[DOWN], ArrowUp: s.buttons[UP] || s.buttons[B] || (remoteUsed && s.axes[1] < -0.5), Space: s.buttons[A] };
      },
      pause: function (on) { var p = document.getElementById('pause'); if (p && !p.disabled && (p.textContent === 'Pause') === on) p.click(); },
      help: {
        remote: [['Left, Right', 'Move the pair', 'move'], ['Up', 'Rotate', 'rotate'], ['Down', 'Lower faster', 'lower'], ['OK', 'Drop', 'drop']],
        pad: [['Left stick', 'Move the pair', 'move'], ['B', 'Rotate', 'rotate'], ['A', 'Drop', 'drop']],
      },
    },
    'tide-crown': {
      source: 'tide-crown-game', board: true, stops: 'g[data-i]', skip: '.grip,header .guide', first: '.primary', css: '#leave{display:none!important}',
      menu: function () { return openDialog() || document.body; },
      back: function (root) { if (root.tagName !== 'DIALOG') return false; var e = new Event('cancel', { cancelable: true }); if (root.dispatchEvent(e)) root.close(); return true; },
      shortcuts: { 2: '#next', 3: '#end' },
      help: {
        remote: [['Arrows', 'Move over the map and the buttons', 'move'], ['OK', 'Choose a unit, then where it goes', 'pick'], ['Play', 'End your turn', 'end']],
        pad: [['Stick or D-pad', 'Move over the map and the buttons', 'move'], ['A', 'Choose', 'pick'], ['X', 'Next unit', 'next'], ['Y', 'End your turn', 'end']],
      },
    },
    'kings-gambit': {
      source: 'chess-game', board: true, first: function (root) { return q('#solo') || ownPawn(); }, css: '#exit,#live,a[href="./index.html"]{display:none!important}',
      menu: function () { return openDialog() || document.querySelector('main'); },
      back: function (root) { if (root.tagName !== 'DIALOG') return false; root.close(); return true; },
      help: {
        remote: [['Arrows', 'Move over the board', 'move'], ['OK', 'Pick up a piece, then put it down', 'pick']],
        pad: [['Stick or D-pad', 'Move over the board', 'move'], ['A', 'Pick up a piece, then put it down', 'pick']],
      },
    },
    'street-slayer': {
      source: 'street-slayer', deaf: true, hold: RB,
      menu: function () { return null; },
      /* It reads a gamepad only once the fight is on, never on its title and
         fighter screens, so it gets keys from start to finish. */
      keys: function (s) {
        return {
          ArrowLeft: s.buttons[LEFT] || s.axes[0] < -0.45, ArrowRight: s.buttons[RIGHT] || s.axes[0] > 0.45, ArrowUp: s.buttons[UP] || s.axes[1] < -0.45, ArrowDown: s.buttons[DOWN] || s.axes[1] > 0.45,
          KeyJ: s.buttons[X], KeyK: s.buttons[Y], KeyL: s.buttons[B], Space: s.buttons[A], KeyI: s.buttons[LB] || s.buttons[RB] || s.buttons[LT] || s.buttons[RT],
        };
      },
      pause: function (on) { if (this.paused !== on) { this.paused = on; tapKey('Escape'); } },
      css: '#dehub-exit{display:none!important}',
      remote: { left: LEFT, right: RIGHT, up: UP, down: DOWN, ok: X, play: A, next: Y, prev: RB },
      help: {
        remote: [['Arrows', 'Walk. Tap twice to run', 'walk'], ['OK', 'Punch. Hold for the special', 'punch'], ['Play', 'Jump', 'jump'], ['Forward', 'Kick', 'kick']],
        pad: [['Left stick', 'Walk. Push twice to run', 'walk'], ['X', 'Punch', 'punch'], ['Y', 'Kick', 'kick'], ['A', 'Jump', 'jump'], ['B', 'Heavy', 'heavy'], ['RB', 'Special', 'special']],
      },
    },
    'claude-of-duty': {
      source: 'war-game', native: true, first: '.card,.main', press: walkSwitch,
      menu: function () { return document.querySelector('.scr.on'); },
      remote: { left: 'X-0.62', right: 'X+0.62', ok: RT, play: X, next: RB, prev: A },
      back: function (root) { var b = root.querySelector('.go .main'); if (!/Paused/.test(root.textContent) || !b) return false; b.click(); return true; },
      pause: function (on) {
        walking = false;
        var ui = window.__ENGINE__ && window.__ENGINE__.ctx.peek('ui');
        if (ui && on && !ui.menu.name) ui.pause();
        if (ui && !on && ui.menu.name === 'pause') press('.scr.on .go .main');
      },
      play: function (s, dt) { if (remoteUsed) steady(s, dt); },
      help: {
        remote: [['Left, Right', 'Turn', 'look'], ['Up', 'Walk. Down stops, then steps back', 'move'], ['OK', 'Fire. Aim is helped', 'fire'], ['Play', 'Reload', 'reload'], ['Forward', 'Bomb', 'bomb'], ['Rewind', 'Jump', 'jump']],
        pad: [['Left stick', 'Move', 'move'], ['Right stick', 'Look', 'look'], ['RT', 'Fire', 'fire'], ['LT', 'Aim', 'aim'], ['A', 'Jump', 'jump'], ['X', 'Reload', 'reload'], ['LB', 'Dodge', 'dodge'], ['RB', 'Bomb', 'bomb']],
      },
    },
    'jungle-trail': {
      source: 'jungle-game', press: walkSwitch,
      menu: function () { var e = document.getElementById('esc'); return e && e.getAttribute('data-open') === '1' ? e : null; },
      remote: { left: 'X-0.6', right: 'X+0.6', ok: A, play: 'x+' },
      play: function (s, dt) {
        var w = window.__game && window.__game.walker;
        if (!w) return;
        if (window.__game.canvas) window.__game.canvas.requestPointerLock = function () {};
        w.yaw -= s.axes[2] * 2.1 * dt;
        w.pitch = Math.max(-1.35, Math.min(1.35, w.pitch - s.axes[3] * 1.6 * dt));
      },
      keys: function (s) { var k = moveKeys(s); k.Space = s.buttons[A]; k.ShiftLeft = s.buttons[B] || s.buttons[LS] || s.buttons[RT]; return k; },
      pause: function (on) { if (on) walking = false; },
      help: {
        remote: [['Left, Right', 'Look around', 'look'], ['Up', 'Walk. Down stops, then steps back', 'walk'], ['OK', 'Jump', 'jump']],
        pad: [['Left stick', 'Walk', 'walk'], ['Right stick', 'Look around', 'look'], ['A', 'Jump', 'jump'], ['B', 'Jog', 'jog']],
      },
    },
    'gods-eye': {
      source: 'gods-eye-view', cursor: '#cesiumContainer canvas',
      also: [['Zoom in', function () { zoom(-1); }], ['Zoom out', function () { zoom(1); }]],
      remote: { next: RT, prev: LT, play: Y },
      help: {
        remote: [['Arrows', 'Move the pointer. The edge turns the globe', 'point'], ['OK', 'Click', 'click'], ['Forward, Rewind', 'Zoom', 'in'], ['Play', 'Arrows turn the globe instead', 'turn']],
        pad: [['Left stick', 'Move the pointer', 'point'], ['A', 'Click', 'click'], ['Right stick', 'Turn the globe', 'turn'], ['RT, LT', 'Zoom', 'in']],
      },
    },
    trenchstar: {
      source: 'trenchstar', cursor: '#gl,canvas',
      also: [['Move closer', function () { zoom(-1); }], ['Move back', function () { zoom(1); }]],
      remote: { next: RT, prev: LT, play: Y },
      keys: function (s) { return { ArrowUp: s.buttons[UP], ArrowDown: s.buttons[DOWN], ArrowLeft: s.buttons[LEFT], ArrowRight: s.buttons[RIGHT], KeyV: s.buttons[X], Escape: s.buttons[B] }; },
      help: {
        remote: [['Arrows', 'Move the pointer. The edge looks around', 'point'], ['OK', 'Click a screen', 'click'], ['Forward, Rewind', 'Move closer or back', 'closer'], ['Play', 'Arrows look around instead', 'look']],
        pad: [['Left stick', 'Move the pointer', 'point'], ['A', 'Click a screen', 'click'], ['Right stick', 'Look around', 'look'], ['D-pad', 'Walk', 'walk'], ['B', 'Close', 'close']],
      },
    },
    /* Lives on lastchadstanding.com, which loads this file when it is on a TV. */
    'last-chad-standing': {
      native: true, hold: RB, skip: '#backSite,#opening a,#opening footer *', css: '#touch,#stick,#backSite{display:none!important}',
      first: function (root) { return root.querySelector('#versus:not([hidden]),#go:not(:disabled),#enterIsland,#confirm:not(:disabled)'); },
      menu: function () { var c = q('#cover'); return q('#opening') || q('#island') || (c && !c.inert && !q('#loader') ? c : null); },
      remote: { ok: X, play: Y, prev: LB, next: B },
      back: function (root) { if (root.id === 'island') { press('#return'); return true; } return false; },
      pause: function (on) {
        if (on) { this.mine = !q('#cover') && !!q('#hud'); if (this.mine) tapKey('Escape'); }
        else if (this.mine) { this.mine = false; press('#go'); }
      },
      help: {
        remote: [['Arrows', 'Move', 'move'], ['OK', 'Punch. Hold for the special', 'punch'], ['Play', 'Kick', 'kick'], ['Rewind', 'Guard', 'guard'], ['Forward', 'Grab', 'grab']],
        pad: [['Left stick', 'Move', 'move'], ['X', 'Punch', 'punch'], ['Y', 'Kick', 'kick'], ['B', 'Grab', 'grab'], ['A', 'Dodge', 'dodge'], ['LB', 'Guard', 'guard'], ['RB', 'Special', 'special'], ['RT', 'Run', 'move']],
      },
    },
  };
  function zoom(way) { for (var i = 0; i < 6; i++) setTimeout(wheelAt, i * 60, innerWidth / 2, innerHeight / 2, way * 120); }

  /** The remote has no way to look up or down, so Rift Off keeps the aim level
      and brings it onto a machine that is nearly in front of you. */
  function steady(s, dt) {
    var e = window.__ENGINE__, p = e && e.ctx.peek('player'), ai = e && e.ctx.peek('ai'), m = p && p.movement;
    if (!m || !p.controlEnabled) return;
    var from = e.ctx.camera ? e.ctx.camera.position : m.position, best = null, near = 0.42;
    (ai && ai.agents || []).forEach(function (a) {
      if (!a.alive) return;
      var x = a.position.x - from.x, z = a.position.z - from.z, far = Math.hypot(x, z);
      if (far < 1 || far > 60) return;
      var turn = Math.atan2(-x, -z) - m.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (Math.abs(turn) < near) { near = Math.abs(turn); best = { turn: turn, pitch: Math.atan2(a.position.y + 1.1 * (a.scale || 1) - from.y, far) }; }
    });
    var ease = 1 - Math.exp(-dt * (s.buttons[RT] ? 11 : 4));
    if (best && (s.buttons[RT] || Math.abs(s.axes[2]) < 0.1)) m.yaw += best.turn * ease;
    m.pitch += ((best ? best.pitch : 0) - m.pitch) * ease;
  }

  var game = GAMES[slug] || { menu: function () { return openDialog() || document.body; } };
  window.RiftnPlay = {
    /** For a game that lives elsewhere: its own menu, pause and buttons. */
    setup: function (more) { for (var k in more) game[k] = more[k]; },
    say: say,
    pads: setPhones,
    controllers: setControllers,
    back: goBack,
    here: function () { return here; },
  };

  /* ------------------------------------------------------------ start ---- */

  if (TV) {
    addEventListener('keydown', onRemote, true);
    addEventListener('keyup', onRemote, true);
    addEventListener('blur', letGo);
    addEventListener('message', function (e) {
      var m = e.data;
      if (e.source !== window.parent || !m || m.source !== 'tv-host') return;
      if (m.type === 'pads') setPhones(m.pads);
      else if (m.type === 'key') onRemote({ fromHost: true, type: m.down ? 'keydown' : 'keyup', keyCode: m.key, repeat: m.repeat, preventDefault: function () {}, stopImmediatePropagation: function () {} });
      else if (m.type === 'back') goBack();
      else if (m.type === 'resume') closeSheet();
      else if (m.type === 'say') say(m.text, 5000);
    });
    var begin = function () {
      run(); announce(); tell('hello');
      /* Give the shell a channel bound to this document. Most game frames
         have opaque origins, so a URL alone cannot target them safely. */
      if (slug && framed && window.MessageChannel && location.hostname === 'riftn.com') {
        var channel = new MessageChannel();
        channel.port1.onmessage = function (e) { setControllers(e.data); };
        window.parent.postMessage({ source: 'tv-play', type: 'controllers', version: 1 }, 'https://riftn.com', [channel.port2]);
      }
      var h = game.help && game.help.remote;
      if (h) hint = h.slice(0, 3).map(function (r) { return r[0] + ': ' + r[1].split('.')[0].toLowerCase(); }).join('\u2002|\u2002') + '\u2002|\u2002Back: menu';
    };
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', begin); else begin();
  } else {
    addEventListener('gamepadconnected', function (e) { if (e.isTrusted) { run(); } });
    if (plugged().length) { if (document.readyState === 'loading') addEventListener('DOMContentLoaded', run); else run(); }
  }
})();
