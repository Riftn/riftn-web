/**
 * The game's end of online co-op.
 *
 * The frame has no origin of its own and holds no session, so it never opens
 * a socket. It talks to the page around it by postMessage; that page (the
 * arcade on the web, the app's game screen) signs in, takes the seat and
 * carries these messages to the room and back.
 *
 *   to the room:   ready {c}   hi {c}   in {m,e}   s {snapshot}   ev {...}
 *   from the room: welcome {you, host, code, players}   join {id, name}
 *                  left {id, host}   hi/in/s/ev {from, d}   closed {reason}
 */
export const GAME_SOURCE = 'street-slayer';
export const HOST_SOURCE = 'street-slayer-host';

export class Net {
  constructor() {
    const q = new URLSearchParams(location.search);
    // The page around the game only adds mp=1 once it holds a seat in a room.
    this.online = q.get('mp') === '1';
    this.seed = Number(q.get('seed')) || Math.floor(Math.random() * 1e9);
    this.me = null;
    this.host = null;
    this.code = '';
    this.peers = new Map(); // id -> { name, c }
    this.handlers = {};
    this.closed = '';
    if (!this.online) return;
    addEventListener('message', (e) => {
      const m = e.data;
      if (!m || typeof m !== 'object' || m.source !== HOST_SOURCE || m.type !== 'net') return;
      this.receive(m.ev, m.data || {});
    });
  }

  get role() {
    if (!this.online) return 'solo';
    if (!this.me) return 'pending';
    return this.me === this.host ? 'host' : 'guest';
  }

  on(ev, fn) {
    this.handlers[ev] = fn;
  }

  send(ev, data) {
    if (!this.online) return;
    // In the app the game is the top document, so `parent` is itself and the
    // app's bridge listening on this window carries the message out.
    window.parent.postMessage({ source: GAME_SOURCE, type: 'net', ev, data }, '*');
  }

  receive(ev, data) {
    switch (ev) {
      case 'welcome':
        this.me = data.you;
        this.host = data.host;
        this.code = data.code || '';
        this.peers.clear();
        for (const p of data.players || []) if (p.id !== this.me) this.peers.set(p.id, { name: p.name, c: null });
        break;
      case 'join':
        this.peers.set(data.id, { name: data.name, c: null });
        break;
      case 'left': {
        this.peers.delete(data.id);
        if (data.host) this.host = data.host;
        break;
      }
      case 'hi':
        if (this.peers.has(data.from)) this.peers.get(data.from).c = data.d?.c ?? 0;
        else this.peers.set(data.from, { name: data.name || 'Partner', c: data.d?.c ?? 0 });
        break;
      case 'closed':
        this.closed = data.reason || 'Disconnected';
        break;
      default:
        break;
    }
    this.handlers[ev]?.(data);
  }
}
