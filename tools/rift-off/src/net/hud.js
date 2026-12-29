/**
 * Multiplayer overlays: rival name tags, live standings, the eliminated card,
 * the scoreboard and the joining / connection-lost plates.
 *
 * Mounted INSIDE the HUD root so it inherits the HUD's scale and colour tokens.
 * Everything is written only on change; nothing here allocates per frame.
 */
const RESPAWN_SPAN = 3;

function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}

export class NetHud {
  constructor(host) {
    const hud = host.querySelector?.('.ow-hud') ?? host;
    this.root = el('div', 'ow-net', hud);
    this.tags = el('div', '', this.root);

    this.mini = el('div', 'ow-net-mini', this.root);
    this.miniRows = [];
    for (let i = 0; i < 4; i++) {
      const row = el('div', 'ow-net-mini-row', this.mini);
      row._r = el('span', 'r', row);
      row._n = el('span', 'n', row);
      row._k = el('span', 'k', row);
      row.style.display = 'none';
      this.miniRows.push(row);
    }
    this.roomLabel = el('div', 'ow-net-room', this.mini, '');
    this.noteLine = el('div', 'ow-net-note', this.mini, '');
    this._noteUntil = 0;

    this.vignette = el('div', 'ow-net-vignette', this.root);
    this.death = el('div', 'ow-net-death', this.root);
    el('div', 't', this.death, 'Eliminated');
    this.deathBy = el('div', 's', this.death);
    this.deathCount = el('div', 'c', this.death, '');
    this.deathBar = el('i', '', el('div', 'bar', this.death));
    this.vignette.style.display = 'none';
    this.death.style.display = 'none';

    this.board = el('div', 'ow-net-board', this.root);
    const card = el('div', 'ow-net-card', this.board);
    this.boardTitle = el('h2', '', card, 'Scoreboard');
    this.boardSub = el('div', 'sub', card, '');
    this.podium = el('div', 'ow-net-podium', card);
    this.table = el('div', 'ow-net-table', card);
    this.foot = el('div', 'ow-net-foot', card, '');
    this.board.style.display = 'none';

    this.status = el('div', 'ow-net-status', this.root);
    this.statusT = el('div', 't', this.status, '');
    this.statusS = el('div', 's', this.status, '');

    this._boardOn = false;
    this._final = false;
    this._rows = [];
    this._limit = 30;
    this._winner = undefined;
    this._count = '';
    this._next = '';
  }

  /** One quiet line for comings and goings. */
  note(text, now) {
    this.noteLine.textContent = text;
    this.noteLine.style.opacity = '1';
    this._noteUntil = now + 4500;
  }

  tick(now) {
    if (this._noteUntil && now > this._noteUntil) {
      this._noteUntil = 0;
      this.noteLine.style.opacity = '0';
    }
  }

  makeTag(name) {
    const t = el('div', 'ow-net-tag', this.tags, name);
    t.style.display = 'none';
    return t;
  }

  setStatus(title, sub, hard) {
    if (!title) {
      this.status.style.display = 'none';
      return;
    }
    this.status.style.display = '';
    this.status.classList.toggle('hard', !!hard);
    this.statusT.textContent = title;
    this.statusS.textContent = sub ?? '';
  }

  setRoom(room) {
    this.roomLabel.textContent = room?.code
      ? room.private ? `Private room ${room.code}` : `Room ${room.code}`
      : '';
  }

  /** `by` undefined hides the card; null means no killer to name. */
  setDeath(by, head) {
    if (by === undefined) {
      this.death.style.display = 'none';
      this.vignette.style.display = 'none';
      return;
    }
    this.death.style.display = '';
    this.vignette.style.display = '';
    this.deathBy.textContent = '';
    if (by) {
      this.deathBy.append(head ? 'Headshot by ' : 'By ');
      el('b', '', this.deathBy, by);
    }
  }

  setRespawn(seconds) {
    const label = seconds > 0.05 ? `Back in ${Math.ceil(seconds)}` : 'Deploying';
    if (label !== this._count) {
      this._count = label;
      this.deathCount.textContent = label;
    }
    this.deathBar.style.transform = `scaleX(${Math.max(0, Math.min(1, 1 - seconds / RESPAWN_SPAN)).toFixed(3)})`;
  }

  setBoard(rows, limit, winner) {
    this._rows = rows;
    this._limit = limit;
    this._winner = winner;
    this._drawMini();
    if (this._boardOn) this._drawBoard();
  }

  showBoard(on, final) {
    if (on === this._boardOn && final === this._final) return;
    this._boardOn = on;
    this._final = final;
    this.board.style.display = on ? '' : 'none';
    this.board.classList.toggle('final', !!final);
    if (on) this._drawBoard();
  }

  setNext(seconds) {
    const label = `Next match in ${Math.ceil(seconds)}`;
    if (label !== this._next) {
      this._next = label;
      this.foot.textContent = label;
    }
  }

  _drawMini() {
    const rows = this._rows;
    // Top three, plus the local player when they are further down.
    const show = rows.slice(0, 3).map((r, i) => [r, i + 1]);
    const mine = rows.findIndex((r) => r.me);
    if (mine >= 3) show.push([rows[mine], mine + 1]);
    for (let i = 0; i < this.miniRows.length; i++) {
      const node = this.miniRows[i];
      const item = show[i];
      if (!item) {
        node.style.display = 'none';
        continue;
      }
      node.style.display = '';
      node.classList.toggle('me', !!item[0].me);
      node._r.textContent = String(item[1]);
      node._n.textContent = item[0].name;
      node._k.textContent = String(item[0].k);
    }
  }

  _drawBoard() {
    const rows = this._rows;
    const final = this._final;
    this.boardTitle.textContent = final
      ? rows[0]?.me ? 'Victory' : 'Match over'
      : 'Scoreboard';
    this.boardSub.textContent = `Free for all · first to ${this._limit}`;
    if (!final) this.foot.textContent = '';

    this.podium.textContent = '';
    this.podium.style.display = final && rows.length ? '' : 'none';
    if (final) {
      // Second, first, third: the winner stands in the middle.
      for (const i of [1, 0, 2]) {
        const r = rows[i];
        if (!r) continue;
        const d = el('div', `p${i + 1}`, this.podium);
        el('div', 'pl', d, String(i + 1));
        el('div', 'pn', d, r.name);
        el('div', 'pk', d, `${r.k} kills`);
      }
    }

    this.table.textContent = '';
    const head = el('div', 'ow-net-tr head', this.table);
    el('span', 'r', head, '#');
    el('span', 'n', head, 'Player');
    el('span', 'v', head, 'Kills');
    el('span', 'v', head, 'Deaths');
    el('span', 'v', head, 'K/D');
    rows.forEach((r, i) => {
      const tr = el('div', `ow-net-tr${r.me ? ' me' : ''}`, this.table);
      el('span', 'r', tr, String(i + 1));
      el('span', 'n', tr, r.name);
      el('span', 'v', tr, String(r.k));
      el('span', 'v', tr, String(r.d));
      el('span', 'v', tr, (r.k / Math.max(1, r.d)).toFixed(2));
    });
  }

  dispose() {
    this.root.remove();
  }
}
