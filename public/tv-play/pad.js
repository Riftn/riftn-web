/* The phone as a gamepad. The TV says which buttons the open game has. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var phone = $('phone'), keys = $('keys'), ask = $('ask');
  var link = null, axes = [0, 0, 0, 0], buttons = 0, about = { title: 'Riftn', pad: null, menu: true }, drawn = '';

  function push() { if (link) link.set(axes, buttons); }
  function hold(b, on) {
    buttons = on ? buttons | 1 << b : buttons & ~(1 << b);
    if (on && navigator.vibrate) navigator.vibrate(8);
    push();
  }
  function key(el, b) {
    var id = null;
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch (err) { /* gone already */ } el.classList.add('on'); hold(b, true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
      el.addEventListener(t, function (e) { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); hold(b, false); });
    });
  }
  /* Every button shows its own move, filmed in the game that is open. */
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function picture(el, name) {
    var old = el.querySelector('img,canvas');
    if (old) old.remove();
    el.classList.remove('pic');
    if (!name || !about.slug) return;
    var i = new Image();
    i.alt = ''; i.draggable = false;
    i.onload = function () {
      if (i.parentNode !== el) return;
      el.classList.add('pic');
      if (!still) return;
      var c = document.createElement('canvas');
      c.width = i.naturalWidth; c.height = i.naturalHeight;
      c.getContext('2d').drawImage(i, 0, 0);
      el.replaceChild(c, i);
    };
    i.onerror = function () { i.remove(); };
    el.insertBefore(i, el.firstChild);
    i.src = 'moves/' + about.slug + '/' + name + '.webp';
  }
  var SIGNS = { Select: 'M5 12.5l4.5 4.5L19 7.5', Back: 'M10 6l-6 6 6 6M4 12h16' };
  function draw() {
    $('title').textContent = about.title || 'Riftn';
    var pad = about.pad || {}, menu = about.menu || !about.pad;
    var set = menu ? [[0, 'Select'], [1, 'Back']] : pad.buttons, sticks = !menu && pad.sticks || [];
    var look = !menu && !!pad.look, now = JSON.stringify([set, look, pad.stick, sticks, about.slug]);
    if (now === drawn) return;
    drawn = now;
    phone.className = 'phone ' + (look ? 'look' : 'nolook') + (set.length > 6 ? ' many' : set.length < 4 && !menu ? ' few' : '');
    $('stick-name').textContent = menu ? 'Choose' : pad.stick || 'Move';
    $('look-name').textContent = pad.lookName || 'Look';
    [].forEach.call(document.querySelectorAll('.stick i'), function (ring, n) { picture(ring, sticks[n]); });
    /* Whatever was held belongs to the buttons that are going away. */
    buttons = 0; axes[2] = axes[3] = 0; push();
    keys.textContent = '';
    set.forEach(function (s) {
      var b = document.createElement('button'), word = document.createElement('span');
      b.type = 'button'; word.textContent = s[1];
      if (SIGNS[s[1]] && !s[2]) {
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); line.setAttribute('d', SIGNS[s[1]]);
        svg.appendChild(line); b.appendChild(svg);
      }
      b.appendChild(word);
      picture(b, s[2]);
      key(b, s[0]);
      keys.appendChild(b);
    });
  }

  /* The stick is wherever the thumb lands. */
  [].forEach.call(document.querySelectorAll('.stick'), function (area) {
    var ring = area.querySelector('i'), knob = area.querySelector('u'), axis = +area.dataset.axis, id = null, x0 = 0, y0 = 0, R = 58;
    area.addEventListener('pointerdown', function (e) {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY;
      try { area.setPointerCapture(id); } catch (err) { /* gone already */ }
      var r = ring.getBoundingClientRect();
      ring.style.transform = 'translate(' + (x0 - r.left - r.width / 2) + 'px,' + (y0 - r.top - r.height / 2) + 'px)';
    });
    area.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      var x = e.clientX - x0, y = e.clientY - y0, d = Math.hypot(x, y), k = d > R ? R / d : 1;
      x *= k; y *= k;
      knob.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      axes[axis] = x / R; axes[axis + 1] = y / R;
      push();
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
      area.addEventListener(t, function (e) {
        if (e.pointerId !== id) return;
        id = null; ring.style.transform = knob.style.transform = '';
        axes[axis] = axes[axis + 1] = 0;
        push();
      });
    });
  });
  key($('menu'), 9);
  addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (ask.hidden) e.preventDefault(); }, { passive: false });

  /* A phone that goes dark drops the controller. */
  var lock = null;
  function awake() {
    if (document.hidden || !navigator.wakeLock) return;
    navigator.wakeLock.request('screen').then(function (l) { lock = l; }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { buttons = 0; axes = [0, 0, 0, 0]; push(); } else { awake(); if (link) link.again(); }
  });
  addEventListener('pointerdown', function () { if (!lock || lock.released) awake(); });

  function start(code) {
    if (link) link.close();
    ask.hidden = true;
    try { sessionStorage.setItem('riftn.tv-pad', code); } catch (e) { /* private window */ }
    $('state').textContent = 'Connecting';
    link = window.TvLink.join(code, {
      hello: function (h) { for (var k in h) about[k] = h[k]; draw(); },
      state: function (s, seat) {
        if (s === 'on') $('state').textContent = 'Connected, player ' + seat;
        else if (s === 'lost') $('state').textContent = 'Reconnecting';
        else if (s === 'full') $('state').textContent = 'Four phones are already playing';
        else if (s === 'nobody') $('state').textContent = 'Waiting for the TV. The code is ' + code;
      },
    });
    awake();
  }
  ask.querySelector('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var c = window.TvLink.clean($('code').value);
    if (c.length === 6) { $('code').blur(); start(c); }
    else $('ask-text').textContent = 'The code has 6 letters and numbers. It is on the TV.';
  });

  draw();
  var code = window.TvLink.clean(new URLSearchParams(location.search).get('code'));
  if (!code) try { code = window.TvLink.clean(sessionStorage.getItem('riftn.tv-pad')); } catch (e) { /* private window */ }
  if (code.length === 6) start(code); else ask.hidden = false;
})();
