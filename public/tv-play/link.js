/*
 * The phone and the TV find each other through a room named after the code on
 * the TV. Once they have, the phone talks straight to the TV over a data
 * channel. If the network does not allow that, the room carries the buttons:
 * a little slower, still playable.
 */
(function () {
  'use strict';
  /* The public key, the same one every page of the site carries. */
  var HOST = 'wss://aigxuutjaqsywioxjefr.supabase.co/realtime/v1/websocket';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFpZ3h1dXRqYXFzeXdpb3hqZWZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc2MzY0MzIsImV4cCI6MjA4MzIxMjQzMn0.hjMx0kShuJlaZ26UoG7RFGu3OC_aLR0C1Sf1qdk3x0I';
  var ICE = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };
  var LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  function random(n) {
    var a = new Uint8Array(n), s = '';
    crypto.getRandomValues(a);
    for (var i = 0; i < n; i++) s += LETTERS[a[i] % LETTERS.length];
    return s;
  }

  /** One room. Joins again by itself when the connection drops. */
  function room(code, onMessage, onState) {
    var topic = 'realtime:tvpad-' + code, ws = null, ref = 0, joined = false, closed = false, beat = 0, wait = 800;
    var url = window.TV_LINK_URL || HOST;
    function raw(t, event, payload) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event: event, payload: payload, ref: String(++ref) })); }
    function open() {
      if (closed) return;
      try { ws = new WebSocket(url + '?apikey=' + KEY + '&vsn=1.0.0'); } catch (e) { return; }
      ws.onopen = function () {
        raw(topic, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } });
        clearInterval(beat);
        beat = setInterval(function () { raw('phoenix', 'heartbeat', {}); }, 20000);
      };
      ws.onmessage = function (e) {
        var m;
        try { m = JSON.parse(e.data); } catch (err) { return; }
        if (m.topic !== topic) return;
        if (m.event === 'phx_reply' && !joined && m.payload && m.payload.status === 'ok') { joined = true; wait = 800; onState(true); }
        else if (m.event === 'broadcast' && m.payload && m.payload.payload) onMessage(m.payload.payload);
        else if (m.event === 'phx_error' || m.event === 'phx_close') ws.close();
      };
      ws.onclose = function () {
        clearInterval(beat);
        if (joined) { joined = false; onState(false); }
        if (!closed) { setTimeout(open, wait); wait = Math.min(wait * 1.7, 8000); }
      };
    }
    open();
    return {
      send: function (msg) { if (joined) raw(topic, 'broadcast', { type: 'broadcast', event: 'm', payload: msg }); },
      close: function () { closed = true; clearInterval(beat); if (ws) ws.close(); },
    };
  }

  function parse(d) { try { return JSON.parse(d); } catch (e) { return null; } }
  function sound(m) {
    return m && Array.isArray(m.a) && m.a.length === 4 && m.a.every(function (v) { return typeof v === 'number' && v >= -1 && v <= 1; }) && typeof m.b === 'number';
  }

  /** The TV. `on.pads` gets every phone's sticks and buttons, by seat. */
  function host(code, on) {
    var seats = [null, null, null, null], hello = {};
    var r = room(code, take, function () {});
    function told() { on.pads(seats.map(function (s) { return s && { a: s.a, b: s.b }; })); }
    function say(seat, m) {
      var text = JSON.stringify(m);
      if (seat.dc && seat.dc.readyState === 'open') seat.dc.send(text);
      else { m.to = seat.id; r.send(m); }
    }
    function drop(i) {
      var s = seats[i];
      if (!s) return;
      if (s.pc) s.pc.close();
      seats[i] = null;
      told(); on.count(seats.filter(Boolean).length);
    }
    function state(seat, m) {
      seat.at = Date.now();
      if (!sound(m) || m.s <= seat.s && seat.s - m.s < 1000) return;
      seat.s = m.s; seat.a = m.a; seat.b = m.b;
      told();
    }
    function take(m) {
      if (typeof m.from !== 'string' || m.to) return;
      var i = -1, free = -1;
      for (var k = 3; k >= 0; k--) { if (seats[k] && seats[k].id === m.from) i = k; if (!seats[k]) free = k; }
      if (m.t === 'hi') {
        if (i < 0) {
          if (free < 0) { r.send({ to: m.from, t: 'full' }); return; }
          i = free;
          seats[i] = { id: m.from, a: [0, 0, 0, 0], b: 0, s: -1, at: Date.now() };
          told(); on.count(seats.filter(Boolean).length);
        }
        seats[i].s = -1; seats[i].at = Date.now();
        r.send({ to: m.from, t: 'yo', seat: i + 1, hello: hello });
        return;
      }
      if (i < 0) { if (m.t === 's') r.send({ to: m.from, t: 'who' }); return; }
      var seat = seats[i];
      if (m.t === 's') state(seat, m);
      else if (m.t === 'bye') drop(i);
      else if (m.t === 'sdp') answer(seat, m.sdp);
      else if (m.t === 'ice' && seat.pc && m.ice) seat.pc.addIceCandidate(m.ice).catch(function () {});
    }
    function answer(seat, sdp) {
      if (!window.RTCPeerConnection || !sdp) return;
      if (seat.pc) seat.pc.close();
      var pc = seat.pc = new RTCPeerConnection(ICE);
      pc.onicecandidate = function (e) { if (e.candidate) r.send({ to: seat.id, t: 'ice', ice: e.candidate.toJSON() }); };
      pc.ondatachannel = function (e) {
        seat.dc = e.channel;
        seat.dc.onmessage = function (d) { var m = parse(d.data); if (m && m.t === 's') state(seat, m); };
      };
      pc.setRemoteDescription(sdp).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); })
        .then(function () { r.send({ to: seat.id, t: 'sdp', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }).catch(function () {});
    }
    /* A phone that went quiet must not leave a button held down. */
    setInterval(function () {
      var now = Date.now();
      seats.forEach(function (s, i) {
        if (!s) return;
        if (now - s.at > 60000) drop(i);
        else if (now - s.at > 3500 && (s.b || s.a.some(Boolean))) { s.b = 0; s.a = [0, 0, 0, 0]; told(); }
      });
    }, 1000);
    return {
      hello: function (h) { for (var k in h) hello[k] = h[k]; seats.forEach(function (s) { if (s) say(s, { t: 'hello', hello: h }); }); },
      buzz: function (ms) { seats.forEach(function (s) { if (s) say(s, { t: 'buzz', ms: ms }); }); },
      count: function () { return seats.filter(Boolean).length; },
      close: r.close,
    };
  }

  /** The phone. */
  function join(code, on) {
    var me = random(12), seat = 0, pc = null, dc = null, seq = 0, now = { a: [0, 0, 0, 0], b: 0 }, sent = '', last = 0, timer = 0, asked = 0;
    var r = room(code, take, function (up) { if (up) ask(); else if (!(dc && dc.readyState === 'open')) on.state('lost'); });
    function ask() {
      clearTimeout(asked);
      r.send({ from: me, t: 'hi' });
      asked = setTimeout(function () { if (!seat) { on.state('nobody'); ask(); } }, 2500);
    }
    function take(m) {
      if (m.to !== me) return;
      if (m.t === 'yo') { var first = !seat; seat = m.seat; on.state('on', seat); on.hello(m.hello || {}); if (first || !(dc && dc.readyState === 'open')) offer(); flush(true); }
      else if (m.t === 'full') on.state('full');
      else if (m.t === 'who') { seat = 0; ask(); }
      else if (m.t === 'sdp' && pc && m.sdp) pc.setRemoteDescription(m.sdp).catch(function () {});
      else if (m.t === 'ice' && pc && m.ice) pc.addIceCandidate(m.ice).catch(function () {});
      else heard(m);
    }
    function heard(m) {
      if (m.t === 'hello') on.hello(m.hello || {});
      else if (m.t === 'buzz' && navigator.vibrate) navigator.vibrate(Math.min(60, +m.ms || 0));
    }
    function offer() {
      if (!window.RTCPeerConnection) return;
      if (pc) pc.close();
      pc = new RTCPeerConnection(ICE);
      dc = pc.createDataChannel('pad', { ordered: false, maxRetransmits: 0 });
      dc.onopen = function () { on.state('on', seat, true); flush(true); };
      dc.onmessage = function (d) { var m = parse(d.data); if (m) heard(m); };
      pc.onicecandidate = function (e) { if (e.candidate) r.send({ from: me, t: 'ice', ice: e.candidate.toJSON() }); };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { r.send({ from: me, t: 'sdp', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }).catch(function () {});
    }
    function flush(force) {
      if (!seat) return;
      var direct = dc && dc.readyState === 'open', gap = direct ? 16 : 66, t = Date.now(), text = now.a.join() + now.b;
      if (!force && text === sent) return;
      clearTimeout(timer);
      if (!force && t - last < gap) { timer = setTimeout(flush, gap - (t - last)); return; }
      last = t; sent = text;
      var m = { t: 's', s: ++seq, a: now.a, b: now.b };
      if (direct) dc.send(JSON.stringify(m));
      else { m.from = me; r.send(m); }
    }
    /* The direct line may lose one message, so the newest is said again. */
    var again = setInterval(function () {
      var direct = dc && dc.readyState === 'open';
      if (direct || Date.now() - last > 900) flush(true);
    }, 150);
    function bye() { r.send({ from: me, t: 'bye' }); }
    addEventListener('pagehide', bye);
    return {
      set: function (axes, buttons) { now = { a: axes.map(function (v) { return Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100; }), b: buttons }; flush(); },
      again: function () { if (!(dc && dc.readyState === 'open')) { seat = 0; ask(); } },
      close: function () { bye(); clearInterval(again); if (pc) pc.close(); r.close(); },
    };
  }

  window.TvLink = { code: function () { return random(6); }, clean: function (s) { return String(s || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6); }, host: host, join: join };
})();
