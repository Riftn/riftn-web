/*
 * The TV page around the games. /tv-play/ is the list, /tv-play/?game=<slug>
 * opens one straight away (that is how the Riftn TV app uses it). It keeps the
 * game's save, brings the phones in, and tells the app when to come back.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var frame = $('game'), home = $('home'), boot = $('boot'), panel = $('panel');
  var params = new URLSearchParams(location.search);
  var single = params.get('game'), inApp = params.get('app') === '1';
  var games = [], game = null, link = null, code = '', menu = true;
  var controllerPort = null, usingControllers = false, held = false, waitForRelease = false;

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { /* storage is off on this TV */ }
    return null;
  }
  function toGame(m) { m.source = 'tv-host'; if (game && frame.contentWindow) frame.contentWindow.postMessage(m, '*'); }
  function toApp(type) {
    if (window.parent !== window) window.parent.postMessage({ riftnTv: type }, '*');
    else if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ riftnTv: type }));
  }

  /* Two games refuse to be shown inside anything but our own site (public/
     _headers), so the TV apps that are not a web page do not list them. */
  function foreign() {
    var up = location.ancestorOrigins || [];
    for (var i = 0; i < up.length; i++) if (up[i] !== location.origin) return true;
    return false;
  }
  function tooOld(g) {
    var v = /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent);
    return !!(v && +v[1] < g.chrome);
  }
  /* Most cheap TVs and sticks have 1 or 2 GB of memory, and a game that needs
     more takes the whole app down with it. `ram` is the TV size, in GB, that a
     game is meant for. A TV that does not say what it has counts as 2 GB, and
     a computer that does not say is let through. */
  function tooSmall(g) {
    var tv = inApp || /TV|Tizen|Web0S|AFT/.test(navigator.userAgent);
    var has = navigator.deviceMemory || (tv ? 2 : 0);
    return !!has && has < g.ram;
  }

  /* ------------------------------------------------------------- list ---- */

  function list() {
    home.hidden = false;
    var grid = $('grid');
    grid.textContent = '';
    games.forEach(function (g) {
      if (g.siteOnly && foreign()) return;
      var b = document.createElement('button'), img = document.createElement('img'), t = document.createElement('b'), l = document.createElement('span');
      b.type = 'button'; b.id = 'g-' + g.slug;
      img.src = g.art; img.alt = ''; img.loading = 'lazy';
      t.textContent = g.title; l.textContent = g.line;
      b.appendChild(img); b.appendChild(t); b.appendChild(l);
      b.addEventListener('click', function () { open(g); });
      grid.appendChild(b);
    });
    document.title = 'Games for your TV | Riftn';
  }

  /* ------------------------------------------------------------- game ---- */

  function open(g) {
    if (tooOld(g)) {
      message(g.title + ' needs a newer TV', 'This TV’s browser is too old for this game. The simpler games, like Faultline and Tide Crown, should work.', leave);
      return;
    }
    if (tooSmall(g)) {
      message(g.title + ' needs more memory', 'This TV does not have enough memory for this game. Play it on your computer at riftn.com, or try Street Slayer or Tide Crown here.', leave);
      return;
    }
    game = g; menu = true;
    home.hidden = true;
    $('boot-art').src = g.art;
    $('boot-text').textContent = 'Loading ' + g.title + (g.heavy ? '. This one can take a minute on a TV.' : '');
    boot.hidden = false;
    document.title = g.title + ' | Riftn';
    frame.setAttribute('sandbox', g.firstParty || g.own ? 'allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups' : 'allow-scripts allow-pointer-lock');
    frame.setAttribute('allow', 'autoplay; fullscreen; gamepad; focus-without-user-activation');
    /* A game with an address of its own (`own`) may keep its storage: it is
       not ours to reach either way. */
    var at = g.url.split('#');
    frame.src = at[0] + (at[0].indexOf('?') < 0 ? '?' : '&') + 'tv=1' + (at[1] ? '#' + at[1] : '');
    frame.hidden = false;
    frame.focus();
    connect();
    link.hello({ title: g.title, slug: g.slug, pad: g.pad, menu: true });
  }
  frame.addEventListener('load', function () { if (!game) return; frame.focus(); setTimeout(function () { boot.hidden = true; }, 400); });

  function leave() {
    if (controllerPort) controllerPort.close();
    controllerPort = null;
    usingControllers = held = waitForRelease = false;
    panel.hidden = true;
    if (single) {
      if (inApp) { toApp('exit'); return; }
      single = null;
      history.replaceState(null, '', location.pathname);
    }
    var last = game;
    game = null; menu = true;
    frame.hidden = true; frame.src = 'about:blank'; boot.hidden = true;
    list();
    if (link) link.hello({ title: 'Games', pad: null, menu: true });
    window.focus();
    if (last) { var b = $('g-' + last.slug); if (b) b.focus(); }
  }

  /* The host opts in only when the game and this shell both understand it.
     A cached older game or a game from another site keeps remote input. */
  function takeControllers(e) {
    if (!inApp || !single || window.parent === window || location.origin !== 'https://riftn.com') return;
    if (!window.RiftnPlay.controllers || e.data.version !== 1 || !e.ports || !e.ports[0]) return;
    if (new URL(game.url, location.href).origin !== location.origin ||
        e.origin !== (game.firstParty || game.own ? location.origin : 'null')) return;
    if (controllerPort) controllerPort.close();
    controllerPort = e.ports[0];
    window.parent.postMessage({ riftnTv: 'ready', controllers: 1 }, location.origin);
  }
  function routeControllers(e) {
    if (!controllerPort || e.source !== window.parent || e.origin !== location.origin) return;
    var m = e.data;
    if (!m || m.source !== 'tv-host' || m.type !== 'controllers' || !Array.isArray(m.pads) || m.pads.length > 4) return;
    if (!usingControllers) {
      usingControllers = true;
      window.RiftnPlay.controllers([]);
    }
    held = m.pads.some(function (p) { return !Array.isArray(p) || p.length !== 7 || p.some(Boolean); });
    if (waitForRelease && held) return;
    waitForRelease = false;
    if (panel.hidden) controllerPort.postMessage(m.pads);
    else window.RiftnPlay.controllers(m.pads);
  }
  addEventListener('message', routeControllers);
  addEventListener('message', function (e) {
    var m = e.data;
    if (e.source !== frame.contentWindow || !m || !game) return;
    if (m.source === 'tv-play') {
      if (m.type === 'exit') leave();
      else if (m.type === 'controllers') takeControllers(e);
      else if (m.type === 'phone') phone();
      else if (m.type === 'mode') { menu = !!m.menu; if (link) link.hello({ menu: menu }); }
      else if (m.type === 'buzz' && link) link.buzz(+m.ms || 0);
      return;
    }
    if (m.source !== game.source) return;
    if (m.type === 'exit') leave();
    /* The same shelf the Arcade page uses, so a save is there in both. */
    else if (m.type === 'save' && game.saves && typeof m.data === 'string' && m.data.length <= 200000) store('riftn.arcade-save.' + game.slug, m.data);
    else if (m.type === 'load' && game.saves) frame.contentWindow.postMessage({ source: 'arcade-save', data: store('riftn.arcade-save.' + game.slug) }, '*');
  });

  /* ----------------------------------------------------------- phones ---- */

  function connect() {
    if (link) return;
    code = window.TvLink.clean(store('riftn.tv-pad'));
    if (code.length !== 6) { code = window.TvLink.code(); store('riftn.tv-pad', code); }
    var seen = 0;
    link = window.TvLink.host(code, {
      pads: function (p) {
        if (game && panel.hidden) toGame({ type: 'pads', pads: p });
        else window.RiftnPlay.pads(p);
      },
      count: function (n) {
        if (n > seen) { if (!panel.hidden && panel.dataset.kind === 'phone') { shut(); toGame({ type: 'resume' }); } if (game) toGame({ type: 'say', text: n > 1 ? n + ' phones connected' : 'Phone connected' }); }
        seen = n;
      },
    });
    link.hello({ title: 'Games', pad: null, menu: true });
  }
  function make(tag, text, cls) { var el = document.createElement(tag); if (text) el.textContent = text; if (cls) el.className = cls; return el; }
  function card(kind) {
    panel.textContent = '';
    panel.dataset.kind = kind;
    var box = make('div', '', 'box');
    panel.appendChild(box);
    toGame({ type: 'pads', pads: [] });
    if (usingControllers) { controllerPort.postMessage([]); waitForRelease = held; }
    panel.hidden = false;
    frame.blur(); window.focus();
    return box;
  }
  function phone() {
    connect();
    var box = card('phone'), words = make('div'), url = 'https://riftn.com/tv-play/pad';
    if (location.hostname !== 'riftn.com') url = location.origin + '/tv-play/pad.html';
    if (window.qrcode) {
      var qr = window.qrcode(0, 'M'), pic = make('div', '', 'qr');
      qr.addData(url + '?code=' + code); qr.make();
      pic.innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
      box.appendChild(pic);
    }
    words.appendChild(make('h2', 'Use your phone'));
    words.appendChild(make('p', 'Point your phone’s camera at the square. Or open riftn.com/tv-play/pad and type this code:'));
    words.appendChild(make('p', code, 'code'));
    words.appendChild(make('p', 'Up to four phones can join.'));
    var b = make('button', 'Close');
    b.type = 'button';
    b.addEventListener('click', shut);
    words.appendChild(b);
    box.appendChild(words);
  }
  function message(title, text, then) {
    var box = card('message'), words = make('div'), b = make('button', 'OK');
    b.type = 'button';
    words.appendChild(make('h2', title)); words.appendChild(make('p', text)); words.appendChild(b);
    b.addEventListener('click', function () { shut(); if (then && single) then(); });
    box.appendChild(words);
  }
  function shut() {
    panel.hidden = true;
    if (usingControllers) { window.RiftnPlay.controllers([]); waitForRelease = held; }
    if (game) { window.RiftnPlay.pads([]); frame.focus(); }
  }

  /* The remote on this page. Once a game runs the keys are the game's, even
     when the TV has quietly moved the focus back out here. */
  window.RiftnPlay.setup({
    menu: function () { return panel.hidden ? home : panel; },
    asleep: function () { return !!game && panel.hidden; },
    forward: function (e) {
      frame.focus();
      toGame({ type: 'key', down: e.type === 'keydown', key: e.keyCode, repeat: e.repeat });
      return true;
    },
    passBack: function () { toGame({ type: 'back' }); },
    back: function () {
      if (!panel.hidden) { var b = panel.querySelector('button'); if (b) b.click(); }
      else if (inApp || window.parent !== window) toApp('exit');
      else if (history.length > 1) history.back();
      return true;
    },
  });
  /** The app calls this for the remote's Back key. */
  window.riftnTvBack = window.RiftnPlay.back;

  fetch('games.json').then(function (r) { return r.json(); }).then(function (d) {
    games = d.games;
    var g = games.filter(function (x) { return x.slug === single; })[0];
    if (g) open(g); else { single = null; list(); }
    toApp('ready');
  }).catch(function () { message('The games did not load', 'Check the TV’s internet connection, then try again.', function () { location.reload(); }); });
})();
