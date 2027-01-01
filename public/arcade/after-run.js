/*
 * The Riftn leaderboard on a game's own end screen.
 *
 *   arcadeBoard.over('<source>', [score], slot)   the run is over: draw the board in `slot`
 *   arcadeBoard.best('<source>', score)           a best score kept from before, saved quietly
 *
 * The page around the game knows the player, so it saves the score and answers
 * with the rows. Played on its own, nothing answers and the slot stays empty.
 */
(function () {
  var slot = null, name = '';
  function tell(message) { message.source = name; window.parent.postMessage(message, '*'); }
  function add(to, tag, cls, text) {
    var it = document.createElement(tag);
    if (cls) it.className = cls;
    if (text != null) it.textContent = text;
    to.appendChild(it);
    return it;
  }
  function picture(to, cls, src) {
    var it = add(to, 'img', cls);
    it.alt = ''; it.src = src;
    it.onerror = function () { it.style.visibility = 'hidden'; };
  }
  function draw(board) {
    slot.textContent = '';
    slot.classList.add('arcade-board');
    add(slot, 'h3', '', board.title);
    var list = add(slot, 'ol');
    board.rows.forEach(function (row) {
      var li = add(list, 'li', (row.you ? 'you' : '') + (row.apart ? ' apart' : ''));
      add(li, 'b', '', row.rank);
      if (row.avatar) picture(li, 'face', row.avatar); else add(li, 'span', 'face', row.name.slice(0, 1).toUpperCase());
      var who = add(li, 'span', 'who');
      add(who, 'bdi', '', row.name);
      if (row.badge) picture(who, 'badge', row.badge);
      add(li, 'bdi', 'score', row.value);
    });
    if (board.signIn) add(slot, 'button', 'sign', board.signIn).onclick = function (event) {
      event.stopPropagation();
      tell({ type: 'sign-in' });
    };
  }
  window.addEventListener('message', function (event) {
    if (event.source !== window.parent || !event.data || event.data.source !== 'arcade-board') return;
    if (slot && slot.isConnected && Array.isArray(event.data.rows)) draw(event.data);
  });
  window.arcadeBoard = {
    over: function (source, scores, where) { name = source; slot = where; tell({ type: 'over', scores: scores }); },
    best: function (source, score) { name = source; tell({ type: 'best', scores: [score] }); },
  };
  var style = document.createElement('style');
  style.textContent = '.arcade-board{box-sizing:border-box;text-align:start}.arcade-board h3{margin:0 0 8px;font:inherit;font-weight:700;font-size:15px}'
    + '.arcade-board ol{list-style:none;margin:0;padding:0}'
    + '.arcade-board li{display:flex;align-items:center;gap:8px;min-height:36px;padding:0 8px;border-radius:8px;font-size:14px}'
    + '.arcade-board li.you{background:var(--you,#ffffff24)}.arcade-board li.apart{margin-top:6px}'
    + '.arcade-board b{min-width:1.4em;text-align:center;font-weight:700;font-variant-numeric:tabular-nums}'
    + '.arcade-board .face{flex:none;width:26px;height:26px;border-radius:7px;object-fit:cover;display:grid;place-items:center;background:#ffffff24;font-size:12px}'
    + '.arcade-board .who{flex:1;min-width:0;display:flex;align-items:center;gap:4px}.arcade-board .who bdi{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.arcade-board .badge{flex:none;width:18px;height:18px}.arcade-board .score{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}'
    + '.arcade-board .sign{pointer-events:auto;width:100%;min-height:44px;margin-top:8px;border:0;border-radius:10px;font:inherit;font-weight:700;font-size:14px;color:inherit;background:#ffffff24;cursor:pointer}';
  document.head.insertBefore(style, document.head.firstChild);
})();
