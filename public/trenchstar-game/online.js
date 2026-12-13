/* Chartopia online: open lobbies anyone can see and join, and everyone in a
   lobby walking the floor together, each in their own avatar.

   The server (namespace /chartopia on the Riftn API) keeps who is in which
   lobby and where they stand; this file draws them. Positions go out ten
   times a second and are drawn a beat behind, eased between updates, so
   people glide instead of jumping. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAvatar, nameTag, emoteBubble, EMOTES, emoteGlyph, savedLook, saveLook, cleanLook } from './avatar.js?v=20261213-atelier';
import { PALETTE2, OPTIONS2, PARTS2, defaultLook2, randomLook2 } from './avatar2.js?v=20261213-atelier';
import { icon } from './icons.js';

// The live API; a local test run may point this elsewhere before the floor loads.
const API = (typeof window !== 'undefined' && window.CHARTOPIA_API) || 'https://api.dehub.io';
const SEND_MS = 100;
const DELAY_MS = 140;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Every number people read is short: 1.2K, never 1,200. */
function fmt(n) {
  n = Number(n) || 0;
  const a = Math.abs(n);
  const cut = (v, s) => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '') + s;
  if (a >= 1e9) return cut(n / 1e9, 'B');
  if (a >= 1e6) return cut(n / 1e6, 'M');
  if (a >= 1e3) return cut(n / 1e3, 'K');
  return String(Math.round(n));
}

export function mountOnline(T) {
  const $ = s => document.querySelector(s);
  const walk = T.walk;
  const params = new URLSearchParams(location.search);

  const S = {
    socket: null, connected: false, signedIn: false,
    hall: { lobbies: [], online: 0 },
    lobby: null,          // { code, name, open, max, you, hostId }
    wantLobby: null,      // the code to return to after a reconnect
    people: new Map(),    // id -> { name, host, look }
    remotes: new Map(),   // id -> { av, tag, buf, speed, w, last }
    bubbles: [],
    sentAt: 0, lastSent: '',
    view: 'hall', creating: false, open: false,
  };
  let look = savedLook();

  /* ------------------------------------------------------------- markup */
  document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="online.css?v=20261213-atelier">');
  document.body.insertAdjacentHTML('beforeend', `
    <div id="olDialog" class="olDialog ts"><section class="tsPanel" role="dialog" aria-modal="true" aria-labelledby="olTitle" tabindex="-1">
      <div class="tsHead"><div><span class="tsKicker">${icon('online', 34)}Play together</span><h2 id="olTitle">Online floor</h2></div>
      <button id="olClose" aria-label="Close panel">${icon('close')}Close</button></div>
      <div id="olBody"></div><div id="olStatus" class="tsStatus" role="status" aria-live="polite"></div>
    </section></div>
    <div id="amDialog" class="olDialog ts"><section class="tsPanel" role="dialog" aria-modal="true" aria-labelledby="amTitle" tabindex="-1">
      <div class="tsHead">
        <h2 id="amTitle">Avatar studio</h2>
        <button id="amClose" aria-label="Close avatar maker">${icon('close')}</button>
      </div>
      <div class="amGrid">
        <div class="amStage" id="amStage">
          <b id="amLoading" role="status" hidden>Loading style…</b>
          <button id="amRetry" hidden>Retry</button>
          <div class="amCamera">
            <button id="amZoom" aria-pressed="false">Close-up</button>
            <button id="amSpin" aria-pressed="false">Rotate</button>
            <button id="amPose">Wave</button>
          </div>
        </div>
        <div class="amOpts" id="amOpts"></div>
      </div>
      <div class="amFoot"><button id="amDice">Randomise</button><button id="amCancel">Cancel</button><button id="amSave" class="primary">Save and walk</button></div>
    </section></div>
    <button id="olPill" type="button" aria-label="Open your lobby"><i></i><span></span></button>
    <div id="olEmoteBar" role="toolbar" aria-label="Emotes">${EMOTES.map(e => `<button type="button" data-emote="${e}" aria-label="${e}" title="${e}">${emoteGlyph(e)}</button>`).join('')}</div>`);

  /* the Online tab in the floor's own menu, right after Focus desk */
  const nav = $('#tsNav');
  const tab = document.createElement('button');
  tab.dataset.tab = 'online';
  tab.innerHTML = 'Online<span class="tsNavBadge" hidden></span>';
  if (nav) {
    const focusBtn = nav.querySelector('[data-tab=focus]');
    focusBtn ? focusBtn.after(tab) : nav.prepend(tab);
  }
  tab.addEventListener('click', () => openPanel());

  /* "Make your own" in the character picker */
  const csDesk = $('#csDesk');
  if (csDesk) {
    const own = document.createElement('button');
    own.id = 'csOwn';
    own.className = csDesk.className;
    own.textContent = 'MAKE YOUR OWN AVATAR';
    csDesk.before(own);
    own.addEventListener('click', () => { $('#charSel')?.classList.remove('on'); openMaker(); });
  }

  $('#olClose').onclick = closePanel;
  $('#olDialog').addEventListener('click', e => { if (e.target.id === 'olDialog') closePanel(); });
  $('#olPill').onclick = () => openPanel();
  $('#olEmoteBar').addEventListener('click', e => { const b = e.target.closest('[data-emote]'); if (b) emote(b.dataset.emote); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if ($('#amDialog').classList.contains('open')) { e.stopPropagation(); closeMaker(); }
    else if (S.open) { e.stopPropagation(); closePanel(); }
  }, true);
  /* typing in our boxes must not walk the trader or fly the camera */
  for (const id of ['olDialog', 'amDialog']) {
    const el = $('#' + id);
    for (const ev of ['keydown', 'keyup']) el.addEventListener(ev, e => { if (e.key !== 'Escape') e.stopPropagation(); });
  }

  function status(text, error) { const s = $('#olStatus'); s.textContent = text || ''; s.classList.toggle('tsError', !!error); }

  /* ------------------------------------------------------------- sign-in */
  function webToken() {
    try {
      const t = localStorage.getItem('dehub_token') || '';
      const exp = Number(localStorage.getItem('dehub_token_expires_at'));
      if (t && (!exp || exp > Date.now())) return t;
    } catch (e) {}
    return '';
  }
  let hostToken = '';
  /* Inside the app the page has no session of its own; the app hands it over. */
  function askHost() {
    if (!window.ReactNativeWebView) return Promise.resolve('');
    return new Promise(resolve => {
      const done = t => { window.removeEventListener('message', on); clearTimeout(timer); resolve(t); };
      const on = e => { const d = e.data; if (d && d.source === 'chartopia-host' && d.type === 'auth') done(typeof d.token === 'string' ? d.token : ''); };
      const timer = setTimeout(() => done(''), 2500);
      window.addEventListener('message', on);
      try { window.postMessage({ source: 'chartopia-online', type: 'auth' }, '*'); } catch (e) { done(''); }
    });
  }
  const token = () => webToken() || hostToken;

  /* ------------------------------------------------------------- voice */
  /* The page around the game (riftn.com or the app) does the talking; this
     hands it who is in the lobby's voice and how loud each of them is. */
  let roster = null;
  let talking = new Set();
  function syncSpeakers(uids, self) {
    talking = new Set();
    if (self && S.lobby) talking.add(String(S.lobby.you));
    for (const person of roster?.people || []) {
      if (!uids.includes(person.uid)) continue;
      const matches = [...S.people].filter(([,p]) => p.name === person.name);
      const id = person.id ?? (matches.length === 1 ? matches[0][0] : null);
      if (id != null) talking.add(String(id));
    }
    for (const [id, remote] of S.remotes) remote.tag.setSpeaking(talking.has(String(id)));
    document.querySelectorAll('[data-speaker]').forEach(el => { el.hidden = !talking.has(el.dataset.speaker); });
  }
  window.addEventListener('message', e => {
    if (e.source !== parent && e.source !== window) return;
    if (e.origin !== location.origin && e.origin !== '') return;
    if (e.data?.source === 'chartopia-speakers' && Array.isArray(e.data.uids))
      syncSpeakers(e.data.uids, e.data.self);
  });
  function voiceToHost(ev, data) {
    if (ev === 'voice') {
      if (roster?.ch !== data?.ch || !data) syncSpeakers([], false);
      roster = data;
    }
    const msg = { source: 'chartopia-online', type: 'voice', ev, data };
    try {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
      else if (parent !== window) parent.postMessage(msg, location.origin);
    } catch (e) {}
  }

  /* ------------------------------------------------------------- socket */
  async function connect() {
    if (S.socket) return S.socket;
    const { io } = await import('./vendor/socket.io/socket.io.esm.min.js');
    if (!webToken()) hostToken = await askHost();
    const sock = io(API + '/chartopia', {
      auth: cb => cb({ token: token() }),
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 8000,
    });
    S.socket = sock;
    sock.on('connect', async () => {
      S.connected = true;
      const h = await sock.emitWithAck('hall', { watch: true }).catch(() => null);
      if (h) { S.signedIn = !!h.signedIn; setHall(h); }
      if (S.wantLobby && !S.lobby) await enter('join', { code: S.wantLobby }, true);
      render();
    });
    sock.on('disconnect', () => {
      S.connected = false;
      if (S.lobby) S.wantLobby = S.lobby.code;
      dropLobby(true);
      render();
    });
    sock.on('hall', setHall);
    sock.on('lobby', d => {
      S.lobby = { code: d.code, name: d.name, open: d.open, max: d.max, you: d.you };
      S.people.clear();
      for (const p of d.players) addPerson(p);
      paintPill();
      render();
    });
    sock.on('joined', p => { addPerson(p); paintPill(); render(); });
    sock.on('left', ({ id }) => { removePerson(id); paintPill(); render(); });
    sock.on('host', ({ id }) => { for (const [pid, p] of S.people) p.host = pid === id; render(); });
    sock.on('look', ({ id, look: l }) => { const p = S.people.get(id); if (p) { p.look = l; rebuildRemote(id); } });
    sock.on('snap', rows => {
      const now = performance.now();
      for (const r of rows) {
        const [id, x, z, yaw, m, w] = r;
        if (id === S.lobby?.you) continue;
        const rm = S.remotes.get(id);
        if (!rm) continue;
        rm.buf.push({ t: now, x, z, yaw, m, w });
        if (rm.buf.length > 12) rm.buf.shift();
      }
    });
    sock.on('emote', ({ id, e }) => {
      if (id === S.lobby?.you) return;
      const rm = S.remotes.get(id);
      if (rm) { rm.av.play(e); bubble(rm.av.root, rm.av.height, e); }
    });
    sock.on('voice', d => voiceToHost('voice', d));
    sock.on('vol', d => voiceToHost('vol', d));
    sock.on('closed', ({ reason }) => {
      S.wantLobby = null;
      dropLobby();
      T.toast?.(reason || 'You left the lobby');
      render();
    });
    return sock;
  }

  function setHall(h) {
    if (!h) return;
    S.hall = { lobbies: Array.isArray(h.lobbies) ? h.lobbies : [], online: Number(h.online) || 0 };
    const badge = tab.querySelector('.tsNavBadge');
    if (badge) { badge.hidden = !S.hall.online; badge.textContent = fmt(S.hall.online); }
    if (S.open && S.view === 'hall' && !S.creating) render();
  }

  /* ------------------------------------------------------------- lobbies */
  function myLook() {
    if (!look) { look = defaultLook2(); }
    return look;
  }
  function spawnPose() {
    // Near side of the desk, spread out so nobody lands inside anyone else.
    const x = (Math.random() * 2 - 1) * 2.6, z = 6.7 + Math.random() * 1.1;
    return [x, z, Math.PI, 0, 1];
  }

  async function enter(kind, body, quiet) {
    try {
      const sock = await connect();
      if (!sock.connected) await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('Could not reach the floor. Check your connection and try again.')), 9000); sock.once('connect', () => { clearTimeout(t); res(); }); });
      wearLook(myLook(), true);
      const p = T.vr?.on && T.vr.kit ? T.vr.kit.pose() : walk.obj ? [walk.obj.position.x, walk.obj.position.z, walk.yaw, 0, 1] : spawnPose();
      const r = await sock.timeout(9000).emitWithAck(kind, Object.assign({ look: myLook(), pose: p }, body || {}));
      if (r?.error) throw new Error(r.error);
      S.wantLobby = r.code;
      S.creating = false;
      status('');
      try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&])lobby=[^&]*&?/, '$1').replace(/[?&]$/, '')); } catch (e) {}
      return true;
    } catch (e) {
      const msg = e?.message === 'operation has timed out' ? 'The floor did not answer. Try again.' : (e?.message || 'Could not join');
      if (!quiet) status(msg, true);
      T.toast?.(msg);
      if (kind === 'join') S.wantLobby = null;
      return false;
    }
  }

  function leave() {
    S.wantLobby = null;
    S.socket?.emit('leave');
    dropLobby();
    render();
  }

  function dropLobby(keepWanted) {
    if (!keepWanted) S.wantLobby = null;
    S.lobby = null;
    for (const id of [...S.remotes.keys()]) removePerson(id);
    S.people.clear();
    paintPill();
    voiceToHost('voice', null);
  }

  function addPerson(p) {
    S.people.set(p.id, { name: p.name, host: !!p.host, look: p.look });
    if (p.id === S.lobby?.you) return;
    const rm = S.remotes.get(p.id);
    if (rm) return;
    const av = buildAvatar(p.look || {});
    const tag = nameTag(p.name, { dot: !!p.host });
    tag.position.y = av.height + 0.24;
    tag.setSpeaking(talking.has(String(p.id)));
    av.root.add(tag);
    const [x, z, yaw, , w] = Array.isArray(p.pose) ? p.pose : [0, 2, Math.PI, 0, 1];
    av.root.position.set(x, 0, z);
    av.root.rotation.y = yaw;
    av.root.visible = !!w;
    T.scene.add(av.root);
    S.remotes.set(p.id, { av, tag, buf: [{ t: performance.now(), x, z, yaw, m: 0, w }], speed: 0, px: x, pz: z });
  }
  function removePerson(id) {
    S.people.delete(id);
    const rm = S.remotes.get(id);
    if (!rm) return;
    rm.tag.releaseTag();
    rm.av.dispose();
    S.remotes.delete(id);
  }
  function rebuildRemote(id) {
    const rm = S.remotes.get(id), p = S.people.get(id);
    if (!rm || !p) return;
    const pos = rm.av.root.position.clone(), rot = rm.av.root.rotation.y, vis = rm.av.root.visible;
    rm.tag.releaseTag();
    rm.av.dispose();
    const av = buildAvatar(p.look || {});
    const tag = nameTag(p.name, { dot: p.host });
    tag.position.y = av.height + 0.24;
    av.root.add(tag);
    av.root.position.copy(pos);
    av.root.rotation.y = rot;
    av.root.visible = vis;
    T.scene.add(av.root);
    tag.setSpeaking(talking.has(String(id)));
    rm.av = av; rm.tag = tag;
  }

  /* ------------------------------------------------------------- your body */
  /* Walk as your own avatar. Keeps where you stand if you were already walking. */
  function wearLook(l, quiet) {
    const was = T.MODE === 'walk' && walk.obj ? { x: walk.obj.position.x, z: walk.obj.position.z, yaw: walk.yaw } : null;
    if (walk.custom && JSON.stringify(walk.custom.look) === JSON.stringify(cleanLook(l)) && walk.obj) {
      if (T.vr?.on) return;
      if (T.MODE !== 'walk') { walk.obj.visible = true; T.placeAtDesk(); spread(); T.enterWalk(); }
      return;
    }
    T.disposeAvatar();
    const av = buildAvatar(l);
    walk.obj = av.root; walk.inner = av.inner; walk.custom = av;
    walk.mixer = null; walk.acts = {}; walk.usingClips = false; walk.skin = null;
    walk.charId = 'custom'; walk.groundY = 0;
    T.scene.add(av.root);
    try { localStorage.setItem('trenchstar.avatar', 'custom'); } catch (e) {}
    av.root.visible = true;
    /* In a headset you ARE the camera: the body follows your head (vr.js) and
       is only drawn for everyone else. */
    if (T.vr?.on) { av.root.visible = false; if (!quiet) T.toast?.('LOOKING GOOD'); return; }
    if (was) {
      av.root.position.set(was.x, 0, was.z);
      walk.yaw = was.yaw; av.root.rotation.y = was.yaw;
    } else {
      T.placeAtDesk();
      spread();
      T.enterWalk();
    }
    if (!quiet) T.toast?.('LOOKING GOOD');
  }
  function spread() {
    if (!walk.obj) return;
    const [x, z] = spawnPose();
    walk.obj.position.x = x; walk.obj.position.z = z;
  }

  /* ------------------------------------------------------------- emotes */
  function bubble(root, h, e) {
    const b = emoteBubble(e);
    b.sprite.position.set(0, h + 0.62, 0);
    root.add(b.sprite);
    S.bubbles.push(b);
  }
  function emote(e) {
    if (!EMOTES.includes(e)) return;
    if (T.vr?.on) { walk.custom?.play(e); T.vr.kit?.emoteLocal(e); }
    else if (walk.custom && walk.obj?.visible) { walk.custom.play(e); bubble(walk.obj, walk.custom.height, e); }
    S.socket?.emit('emote', { e });
  }

  /* ------------------------------------------------------------- per frame */
  const yawLerp = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  T.onTick.push((dt) => {
    const now = performance.now();
    const at = now - DELAY_MS;
    for (const rm of S.remotes.values()) {
      const b = rm.buf;
      let a = b[0], c = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i].t <= at && b[i + 1].t >= at) { a = b[i]; c = b[i + 1]; break; }
      let x, z, yaw;
      if (at >= c.t || a === c) { x = c.x; z = c.z; yaw = c.yaw; }
      else { const k = (at - a.t) / Math.max(1, c.t - a.t); x = a.x + (c.x - a.x) * k; z = a.z + (c.z - a.z) * k; yaw = yawLerp(a.yaw, c.yaw, k); }
      const root = rm.av.root;
      const moved = Math.hypot(x - root.position.x, z - root.position.z);
      const inst = dt > 0 ? moved / dt : 0;
      rm.speed += (Math.min(inst, 3) - rm.speed) * Math.min(1, dt * 6);
      if (moved > 6) rm.speed = 0; // a teleport, not a stride
      root.position.set(x, 0, z);
      root.rotation.y = yawLerp(root.rotation.y, yaw, Math.min(1, dt * 12));
      root.visible = !!c.w;
      rm.av.update(dt, c.m || rm.speed > 0.3 ? rm.speed : 0);
    }
    if (walk.custom && walk.obj && T.MODE !== 'walk') walk.custom.update(dt, 0);
    S.bubbles = S.bubbles.filter(b => b.tick(dt));
    // send our pose, only when it changed
    if (S.lobby && S.socket?.connected && now - S.sentAt >= SEND_MS) {
      S.sentAt = now;
      const o = walk.obj;
      const walking = T.MODE === 'walk' && o && o.visible;
      const pose = T.vr?.on && T.vr.kit ? T.vr.kit.pose() : o ? [Math.round(o.position.x * 100) / 100, Math.round(o.position.z * 100) / 100, Math.round(walk.yaw * 100) / 100, (walk.speed || 0) > 0.2 ? 1 : 0, walking ? 1 : 0] : [0, 2, 0, 0, 0];
      const key = pose.join(',');
      if (key !== S.lastSent) { S.lastSent = key; S.socket.volatile.emit('s', pose); }
    }
  });

  /* ------------------------------------------------------------- panel */
  async function openPanel() {
    S.open = true;
    $('#olDialog').classList.add('open');
    render();
    $('#olDialog .tsPanel').focus();
    if (!S.socket) { status('Connecting…'); connect().catch(() => status('Could not reach the floor. Try again in a moment.', true)); }
  }
  function closePanel() { S.open = false; S.creating = false; $('#olDialog').classList.remove('open'); }

  function lookThumb() {
    try { return thumb(myLook()); } catch (e) { return ''; }
  }

  function render() {
    if (!S.open) return;
    const body = $('#olBody');
    const live = `<span class="olLive ${S.connected ? '' : 'off'}"><i></i>${S.connected ? `${fmt(S.hall.online)} ${S.hall.online === 1 ? 'person' : 'people'} on the floor now` : 'Connecting…'}</span>`;
    const me = `<div class="olMe"><img alt="Your avatar" src="${lookThumb()}"><div class="olMain"><b>Your avatar</b><small>This is how everyone sees you on the floor.</small></div><button id="olEdit">${icon('avatar')}Edit avatar</button></div>`;
    if (S.lobby) {
      const L = S.lobby;
      const people = [...S.people.entries()].map(([id, p]) => `<div class="olRow"><div class="olMain"><b>${esc(p.name)}<span data-speaker="${esc(String(id))}" aria-label="Speaking" ${talking.has(String(id))?'':'hidden'}>${icon('volume',16)}</span>${id === L.you ? '<span class="olTag me">You</span>' : ''}${p.host ? '<span class="olTag">Host</span>' : ''}</b></div></div>`).join('');
      body.innerHTML = `
        <p>${live}</p>
        <div class="olRow"><div class="olMain"><b>${esc(L.name)}</b><small>${L.open ? 'Open lobby · anyone can join from the list' : 'Private lobby · join with the code'}</small></div><span class="olCount">${fmt(S.people.size)}/${fmt(L.max)}</span></div>
        <div class="olSection"><h3>Invite</h3><div class="olCode"><span class="olChip">${esc(L.code)}</span><button id="olCopy">${icon('link')}Copy invite link</button></div></div>
        <div class="olSection"><h3>Say hi</h3><div class="olEmotes">${EMOTES.map(e => `<button data-emote="${e}" aria-label="${e}" title="${e}">${emoteGlyph(e)}</button>`).join('')}</div></div>
        <div class="olSection"><h3>Here now</h3><div class="olList">${people}</div></div>
        <div class="olSection">${me}</div>
        <div class="olActions"><button id="olWalk" class="primary">${icon('play')}Back to the floor</button><button id="olLeave" class="danger">${icon('exit')}Leave lobby</button></div>`;
      $('#olCopy').onclick = async () => {
        const link = 'https://riftn.com/arcade/trenchstar?lobby=' + L.code;
        try { await navigator.clipboard.writeText(link); status('Invite link copied.'); } catch (e) { status('Code: ' + L.code); }
      };
      body.querySelector('.olEmotes').onclick = e => { const b = e.target.closest('[data-emote]'); if (b) { emote(b.dataset.emote); closePanel(); } };
      $('#olWalk').onclick = () => { if (T.MODE !== 'walk') wearLook(myLook(), true); closePanel(); };
      $('#olLeave').onclick = leave;
    } else {
      const rows = S.hall.lobbies.map(l => `<div class="olRow"><div class="olMain"><b>${esc(l.name)}</b><small>Hosted by ${esc(l.host)}</small></div><span class="olCount ${l.players >= l.max ? 'full' : ''}">${fmt(l.players)}/${fmt(l.max)}</span><button data-join="${esc(l.code)}" ${l.players >= l.max ? 'disabled' : ''}>Join</button></div>`).join('');
      const form = S.creating ? `
        <div class="olForm">
          <label>Lobby name<input id="olName" maxlength="32" placeholder="${S.signedIn ? 'The daily desk' : 'Sign in to name your lobby'}" ${S.signedIn ? '' : 'disabled'}></label>
          <div class="olSeg" role="group" aria-label="Who can join"><button id="olOpen" aria-pressed="true">Open to everyone</button><button id="olPriv" aria-pressed="false">Private, code only</button></div>
          <div class="tsRow"><button id="olMake" class="primary">${icon('room')}Create lobby</button><button id="olCancel">Cancel</button></div>
        </div>` : '';
      body.innerHTML = `
        <p>${live}</p>
        <p>Walk the trading floor with other people. Join an open lobby, or start your own and others will see it here.</p>
        <div class="olActions"><button id="olQuick" class="primary olBig">${icon('play')}Quick join</button><button id="olNew" class="olBig">${icon('add')}Create lobby</button></div>
        ${form}
        <div class="olSection"><h3>Open lobbies</h3><div class="olList">${rows || '<div class="olEmpty">No open lobbies right now. Start one and anyone online will see it.</div>'}</div></div>
        <div class="olSection"><h3>Have a code?</h3><div class="olCode"><input id="olCodeIn" maxlength="8" placeholder="ABCDE" autocomplete="off" spellcheck="false" aria-label="Lobby code"><button id="olCodeGo">${icon('link')}Join</button></div></div>
        <div class="olSection">${me}</div>`;
      const busy = async (btn, fn) => { if (btn.disabled) return; btn.disabled = true; try { if (await fn()) closePanel(); } finally { btn.disabled = false; } };
      $('#olQuick').onclick = e => busy(e.currentTarget, () => enter('quick'));
      $('#olNew').onclick = () => { S.creating = !S.creating; render(); $('#olName')?.focus(); };
      body.querySelectorAll('[data-join]').forEach(b => { b.onclick = () => busy(b, () => enter('join', { code: b.dataset.join })); });
      $('#olCodeGo').onclick = e => {
        let v = $('#olCodeIn').value.trim();
        try { v = new URL(v).searchParams.get('lobby') || v; } catch (er) {}
        if (!/^[A-Za-z0-9]{4,8}$/.test(v)) { status('Type the 5-letter code from your invite.', true); return; }
        busy(e.currentTarget, () => enter('join', { code: v.toUpperCase() }));
      };
      if (S.creating) {
        let open = true;
        const seg = () => { $('#olOpen').setAttribute('aria-pressed', String(open)); $('#olPriv').setAttribute('aria-pressed', String(!open)); };
        $('#olOpen').onclick = () => { open = true; seg(); };
        $('#olPriv').onclick = () => { open = false; seg(); };
        $('#olCancel').onclick = () => { S.creating = false; render(); };
        $('#olMake').onclick = e => busy(e.currentTarget, () => enter('create', { name: ($('#olName').value || '').trim(), open }));
      }
    }
    $('#olEdit').onclick = () => openMaker();
  }

  function paintPill() {
    const pill = $('#olPill'), bar = $('#olEmoteBar');
    if (!S.lobby) { pill.style.display = 'none'; bar.style.display = 'none'; return; }
    pill.style.display = 'inline-flex';
    bar.style.display = 'flex';
    pill.querySelector('span').textContent = `${S.lobby.name} · ${fmt(S.people.size)} here`;
  }

  /* ------------------------------------------------------------- avatar maker */
  let mk = null;

  const TABS = [['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['outfit', 'Outfit'], ['extras', 'Extras']];
  const SECTIONS2 = {
    body: [['sk', 'Skin', 'skin'], ['h', 'Height']],
    face: [['ey', 'Eyes'], ['ec', 'Eye colour', 'eye'], ['mo', 'Mouth'], ['bl', 'Blush']],
    hair: [['hr', 'Hair'], ['hc', 'Hair colour', 'hair']],
    outfit: [['tp', 'Top'], ['tc', 'Top colour', 'cloth'], ['tt', 'Trim colour', 'cloth'], ['bt', 'Bottoms'], ['bc', 'Bottoms colour', 'cloth'], ['ft', 'Footwear'], ['sc', 'Shoes colour', 'cloth']],
    extras: [['hat', 'Hat'], ['hac', 'Hat colour', 'cloth'], ['ac', 'Extra']],
  };
  const collections = [
    { name: 'Afterglow', outfit: { ft: 0, tp: 2, tc: 12, tt: 0, bt: 0, bc: 1, sc: 12, hat: 3, hac: 1, ac: 0 } },
    { name: 'Glacier', outfit: { ft: 0, tp: 1, tc: 0, tt: 6, bt: 0, bc: 4, sc: 0, hat: 2, hac: 6, ac: 0 } },
    { name: 'Sakura', outfit: { ft: 0, tp: 2, tc: 13, tt: 0, bt: 2, bc: 1, sc: 13, hat: 0, hac: 0, ac: 0 } },
    { name: 'Circuit', outfit: { ft: 0, tp: 1, tc: 2, tt: 7, bt: 1, bc: 1, sc: 7, hat: 1, hac: 1, ac: 1 } },
    { name: 'Nighthawk', outfit: { ft:2, tp:5, tc:1, tt:9, bt:5, bc:2, sc:1, hat:0, hac:0, ac:3 } },
    { name: 'Solstice', outfit: { ft:2, tp:6, tc:0, tt:9, bt:4, bc:0, sc:0, hat:5, hac:9, ac:3 } },
    { name: 'Voltage', outfit: { ft:3, tp:4, tc:1, tt:7, bt:1, bc:2, sc:7, hat:3, hac:7, ac:0 } },
    { name: 'Tempest', outfit: { ft:2, tp:5, tc:4, tt:6, bt:0, bc:1, sc:1, hat:0, hac:0, ac:4 } },
    { name: 'Calico', outfit: { ft:3, tp:6, tc:10, tt:1, bt:5, bc:1, sc:0, hat:4, hac:1, ac:0 } },
    { name: 'Orchid', outfit: { ft:2, tp:4, tc:15, tt:13, bt:4, bc:1, sc:1, hat:0, hac:0, ac:3 } },
  ];
  function optionNames(k) {
    if (k === 'hr') return OPTIONS2.anime.hr.map(x => x[1]);
    if (k === 'bl') return ['Off', 'On'];
    return PARTS2[k].map(x => x[1]);
  }
  function openMaker() {
    closePanel();
    let current = look ? { ...look } : defaultLook2();
    let tabNow = 'body', gait = 0;
    const draft = () => current;
    const wearing = outfit => Object.entries(outfit).every(([key, value]) => draft()[key] === value);
    $('#amDialog').classList.add('open');
    const stage = $('#amStage');
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    stage.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff5f0, 0x64558a, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-2, 3, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0x38e0ff, 1.4); rim.position.set(3, 2, -3); scene.add(rim);
    const bounce = new THREE.DirectionalLight(0xff99b5, 1.1);
    bounce.position.set(-2, 1, -3);
    scene.add(bounce);
    const pm = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pm.fromScene(room, 0.04);
    room.dispose?.();
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.5;
    pm.dispose();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    // camera eases between the whole body and a close look at the face
    const shot = { y: 1.15, ty: 0.92, z: 4.6 }, want = Object.assign({}, shot);
    let closeUp = false;
    let spinning = false;
    const frame = () => {
      const height = av.height;
      const head = av.headY || height * 0.84;
      const centre = closeUp ? head - height * 0.065 : height * 0.44;
      const span = closeUp ? Math.max(.84, (height - centre) * 2.32) : height * 1.32;
      const distance = span / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
      Object.assign(want, { y: centre + 0.09, ty: centre, z: distance });
      $('#amZoom').setAttribute('aria-pressed', String(closeUp));
    };
    let av = null, yaw = -0.31, drag = null, last = performance.now(), raf = 0, gen = 0;
    const loading = $('#amLoading');
    const rebuild = () => {
      const revision = ++gen;
      $('#amRetry').hidden = true;
      av?.dispose();
      av = buildAvatar(draft());
      av.root.rotation.y = yaw;
      scene.add(av.root);
      frame();
      $('#amSave').disabled = !!av.ready;
      loading.hidden = !av.ready;
      loading.textContent = 'Loading style…';
      if (!av.ready) return;
      av.ready.then(() => {
        if (revision !== gen) return;
        loading.hidden = true;
        $('#amSave').disabled = false;
        frame();
      }, () => {
        if (revision !== gen) return;
        loading.textContent = 'Could not load style';
        $('#amRetry').hidden = false;
      });
    };
    $('#amRetry').onclick = rebuild;
    const size = () => { const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); };
    const loop = t => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (spinning && !drag) yaw += dt * 0.75;
      if (av) { av.root.rotation.y = yaw; av.update(dt, [0,1.5,3.2][gait]); }
      const e = Math.min(1, dt * 6);
      for (const k of ['y', 'ty', 'z']) shot[k] += (want[k] - shot[k]) * e;
      cam.position.set(0, shot.y, shot.z); cam.lookAt(0, shot.ty, 0);
      renderer.render(scene, cam);
    };
    function setSpin(value) {
      spinning = value;
      $('#amSpin').setAttribute('aria-pressed', String(value));
    }
    $('#amZoom').onclick = () => {
      closeUp = !closeUp;
      yaw = 0;
      setSpin(false);
      frame();
    };
    setSpin(false);
    $('#amSpin').onclick = () => setSpin(!spinning);
    $('#amPose').onclick = () => av.play('wave');
    stage.onpointerdown = e => {
      if (e.target.closest('button')) return;
      setSpin(false);
      drag = { x: e.clientX };
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointermove = e => { if (drag) { yaw += (e.clientX - drag.x) * 0.012; drag.x = e.clientX; } };
    stage.onpointerup = stage.onpointercancel = () => { drag = null; };
    const ro = new ResizeObserver(size); ro.observe(stage);
    const opts = $('#amOpts');
    const paintOpts = () => {
      const d = draft();
      const secs = SECTIONS2[tabNow];
      const styleRow = `<div class="amPreview"><button data-reset>Start over</button>${['Idle','Walk','Run'].map((label,i)=>`<button data-gait="${i}" aria-pressed="${i===gait}">${label}</button>`).join('')}</div>`;
      const tabs = `<div class="amTabs" role="tablist" aria-label="Avatar parts">${TABS.map(([id, name]) => `<button role="tab" data-tab="${id}" aria-selected="${tabNow === id}">${esc(name)}</button>`).join('')}</div>`;
      const body = secs.map(([k, label, pal]) => {
        const colours = pal ? PALETTE2[pal] : null;
        const chips = colours
          ? colours.map((c, i) => `<button class="amSw" data-k="${k}" data-v="${i}" aria-pressed="${d[k] === i}" aria-label="${label} ${i + 1}" style="background:${c}"></button>`).join('')
          : optionNames(k).map((name, i) => `<button data-k="${k}" data-v="${i}" aria-pressed="${d[k] === i}">${esc(name)}</button>`).join('');
        return `<div class="amOpt"><h4>${label}</h4><div class="amChips" role="group" aria-label="${label}">${chips}</div></div>`;
      }).join('');
      const wardrobe = tabNow === 'outfit' ? collections.map(({ name, outfit }, i) => {
        const swatches = [outfit.tc, outfit.tt, outfit.bc].map(index =>
          `<i style="background:${PALETTE2.cloth[index]}"></i>`).join('');
        return `<button data-collection="${i}" aria-pressed="${wearing(outfit)}"><span>${swatches}</span>${name}</button>`;
      }).join('') : '';
      opts.innerHTML = styleRow + tabs + `<div class="amSecs" role="tabpanel">
        ${wardrobe ? `<div class="amCollections">${wardrobe}</div>` : ''}${body}</div>`;
    };
    opts.onclick = e => {
      if (e.target.closest('[data-reset]')) {
        current = defaultLook2(); gait = 0; yaw = 0; closeUp = false; tabNow = 'body';
        setSpin(false); paintOpts(); rebuild(); frame(); return;
      }
      const motion = e.target.closest('[data-gait]');
      if (motion) {
        gait = Number(motion.dataset.gait);
        closeUp = false; yaw = gait ? .52 : .12;
        setSpin(false); frame();
        opts.querySelectorAll('[data-gait]').forEach(b=>b.setAttribute('aria-pressed',String(b===motion)));
        return;
      }
      const t = e.target.closest('[data-tab]');
      if (t) {
        tabNow = t.dataset.tab;
        closeUp = ['face', 'hair', 'extras'].includes(tabNow);
        setSpin(false);
        yaw = closeUp ? 0 : 0.12;
        paintOpts();
        frame();
        return;
      }
      const collection = e.target.closest('[data-collection]');
      if (collection) {
        Object.assign(draft(), collections[collection.dataset.collection].outfit);
        paintOpts();
        rebuild();
        return;
      }
      const b = e.target.closest('[data-k]');
      if (!b) return;
      draft()[b.dataset.k] = Number(b.dataset.v);
      opts.querySelectorAll(`[data-k="${b.dataset.k}"]`).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      opts.querySelectorAll('[data-collection]').forEach(button => {
        button.setAttribute('aria-pressed', String(wearing(collections[button.dataset.collection].outfit)));
      });
      rebuild();
      if (tabNow !== 'body' && tabNow !== 'outfit') yaw = 0;
    };
    $('#amDice').onclick = () => {
      current = randomLook2();
      paintOpts(); rebuild();
    };
    $('#amCancel').onclick = $('#amClose').onclick = () => closeMaker();
    $('#amSave').onclick = () => {
      look = cleanLook(draft()); saveLook(look);
      closeMaker();
      wearLook(look);
      if (S.lobby) S.socket?.emit('look', look);
    };
    paintOpts(); size(); rebuild();
    raf = requestAnimationFrame(loop);
    $('#amDialog .tsPanel').focus();
    mk = { stop() { gen++; cancelAnimationFrame(raf); ro.disconnect(); av?.dispose(); environment.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); } };
  }
  function closeMaker() { $('#amDialog').classList.remove('open'); mk?.stop(); mk = null; }

  /* a still of an avatar for the panel, drawn once per look (V2 once its kit is in) */
  let thumbKey = '', thumbUrl = '', thumbWait = '';
  function thumb(l) {
    const k = JSON.stringify(l);
    if (k === thumbKey) return thumbUrl;
    const av = buildAvatar(l);
    const draw = () => {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setSize(112, 112, false);
      r.outputColorSpace = THREE.SRGBColorSpace;
      const sc = new THREE.Scene();
      sc.add(new THREE.HemisphereLight(0xdcefff, 0x1a2430, 1.8));
      const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(2, 3, 3); sc.add(d);
      av.root.rotation.y = 0.35; sc.add(av.root);
      const hy = av.headY || 1.38;
      const c = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
      c.position.set(0, hy + 0.07, av.headY ? 2.0 : 2.4); c.lookAt(0, hy, 0);
      r.render(sc, c);
      thumbUrl = r.domElement.toDataURL('image/png');
      thumbKey = k;
      av.dispose(); r.dispose(); r.forceContextLoss?.();
      return thumbUrl;
    };
    if (!av.ready) return draw();
    if (thumbWait !== k) {
      thumbWait = k;
      av.ready.then(() => { av.update(0.016, 0); draw(); thumbWait = ''; render(); }, () => { thumbWait = ''; av.dispose(); });
    } else av.dispose();
    return thumbUrl;
  }

  /* ------------------------------------------------------------- start */
  // Walk back in as your own avatar if that is who you were last time.
  try {
    if (localStorage.getItem('trenchstar.avatar') === 'custom' && localStorage.getItem('trenchstar.walking') && look) wearLook(look, true);
  } catch (e) {}
  const invite = (params.get('lobby') || '').toUpperCase();
  if (/^[A-Z0-9]{4,8}$/.test(invite)) {
    S.wantLobby = invite;
    connect().catch(() => {});
  } else {
    // Connect quietly a moment after the floor is up, so the Online tab can show who is here.
    setTimeout(() => connect().catch(() => {}), 2500);
  }
  /* what the in-headset menu can do without the DOM panel */
  return { open: openPanel, maker: openMaker, state: S, quick: () => enter('quick'), leave, emote };
}
