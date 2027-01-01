'use strict';
const element = id => document.getElementById(id);
const canvas = element('board');
const ctx = canvas.getContext('2d');
const colours = ['#7df1c7', '#ffae68', '#82baff', '#df91df'];
const symbols = ['◆', '●', '▲', '■'];
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];
let width, height, grid, pair, points, timer;
let phase = 'ready';

function dimension(id) {
  const input = element(id);
  const number = input.valueAsNumber;
  const value = Number.isFinite(number) ? Math.min(+input.max, Math.max(+input.min, Math.round(number))) : +input.defaultValue;
  input.value = String(value);
  return value;
}
function reset() {
  width = dimension('cols');
  height = dimension('rows');
  grid = Array.from({ length: height }, () => Array(width).fill(0));
  pair = null;
  points = 0;
  canvas.width = width * 38;
  canvas.height = height * 38;
  draw();
}
function cells(p) {
  const [dx, dy] = directions[p.angle];
  return [[p.x, p.y, p.a], [p.x + dx, p.y + dy, p.b]];
}
function fits(p) {
  return cells(p).every(([x,y]) => x >= 0 && x < width && y >= 0 && y < height && !grid[y][x]);
}
function spawn() {
  const colour = () => 1 + Math.floor(Math.random() * colours.length);
  pair = { x: Math.floor((width - 1) / 2), y: 0, angle: 0, a: colour(), b: colour() };
  if (!fits(pair)) {
    pair = null;
    setPhase('over');
  }
}
function settle() {
  for (let x = 0; x < width; x++) {
    let dest = height - 1;
    for (let y = height - 1; y >= 0; y--) if (grid[y][x]) grid[dest--][x] = grid[y][x];
    while (dest >= 0) grid[dest--][x] = 0;
  }
}
function clearGroups() {
  const seen = new Set();
  const cleared = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const key = y * width + x;
    const colour = grid[y][x];
    if (!colour || seen.has(key)) continue;
    const group = [[x,y]];
    seen.add(key);
    for (let i = 0; i < group.length; i++) {
      for (const [dx,dy] of directions) {
        const nx = group[i][0] + dx, ny = group[i][1] + dy, id = ny * width + nx;
        if (grid[ny]?.[nx] !== colour || seen.has(id)) continue;
        seen.add(id);
        group.push([nx,ny]);
      }
    }
    if (group.length >= 4) cleared.push(...group);
  }
  for (const [x,y] of cleared) grid[y][x] = 0;
  return cleared.length;
}
function tick() {
  if (phase !== 'playing') return;
  if (fits({ ...pair, y: pair.y + 1 })) pair.y++;
  else {
    for (const [x,y,c] of cells(pair)) grid[y][x] = c;
    let chain = 1;
    settle();
    let cleared;
    while ((cleared = clearGroups()) > 0) {
      points += 10 * cleared * chain++;
      settle();
    }
    spawn();
  }
  draw();
}
function act(action) {
  if (phase !== 'playing') return;
  if (action === 'drop') {
    while (fits({ ...pair, y: pair.y + 1 })) pair.y++;
    tick();
    return;
  }
  const next = { ...pair };
  if (action === 'rotate') next.angle = (next.angle + 1) % directions.length;
  else next.x += action === 'left' ? -1 : 1;
  if (fits(next)) pair = next;
  draw();
}
function draw() {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  function crystal(x,y,c) {
    ctx.fillStyle = colours[c-1];
    ctx.beginPath();
    ctx.roundRect(x*38+3,y*38+3,32,32,7);
    ctx.fill();
    ctx.fillStyle = '#173136';
    ctx.font = '17px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(symbols[c-1], x*38+19, y*38+25);
  }
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    ctx.fillStyle = '#28413e';
    ctx.fillRect(x*38+18,y*38+18,2,2);
    if (grid[y][x]) crystal(x,y,grid[y][x]);
  }
  if (pair) for (const [x,y,c] of cells(pair)) crystal(x,y,c);
  element('score').textContent = points + ' points';
}
function setPhase(value) {
  phase = value;
  clearInterval(timer);
  element('after').textContent = '';
  if (phase === 'over') window.arcadeBoard?.over('faultline-game', [points], element('after'));
  if (phase === 'playing') timer = setInterval(tick, 750);
  const active = phase === 'playing' || phase === 'paused';
  for (const id of ['start','cols','rows']) element(id).disabled = active;
  element('pause').disabled = !active;
  element('pause').textContent = phase === 'paused' ? 'Resume' : 'Pause';
  element('state').textContent = {ready:'Choose your grid, then start.', playing:'← → move · ↑ rotate · ↓ lower · Space drop', paused:'Paused', over:'Grid full. Choose a grid and start again.'}[phase];
}
element('start').onclick = () => { reset(); setPhase('playing'); spawn(); draw(); };
element('pause').onclick = () => setPhase(phase === 'paused' ? 'playing' : 'paused');
for (const button of document.querySelectorAll('[data-action]')) button.onclick = () => act(button.dataset.action);
document.addEventListener('keydown', event => {
  if (phase !== 'playing' || event.target.tagName === 'INPUT') return;
  const action = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'rotate',ArrowDown:'lower',' ':'drop'}[event.key];
  if (!action) return;
  event.preventDefault();
  if (action === 'lower') tick(); else act(action);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'playing') setPhase('paused'); });
if (window.parent !== window) {
  element('exit').hidden = false;
  element('exit').onclick = () => window.parent.postMessage({ source: 'faultline-game', type: 'exit' }, '*');
}
reset();
setPhase('ready');
