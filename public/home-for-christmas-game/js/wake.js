// Start before the game modules finish loading. The browser moves the bar, flake
// and digits together, including during synchronous scene and shader work.
const bar = document.getElementById('br');
const fill = bar.querySelector('#tk i'), roll = bar.querySelector('#rl');
const digits = bar.querySelector('#pc span');
digits.innerHTML = Array.from({ length: 101 }, (_, n) => `<b>${n}<small>%</small></b>`).join('');
document.getElementById('sn').innerHTML = Array.from({ length: 26 }, () => { const z = .35 + Math.random() * .9, t = 14 / z; return `<i style="left:${(Math.random() * 100).toFixed(1)}%;width:${(3 * z).toFixed(1)}px;height:${(3 * z).toFixed(1)}px;opacity:${(.1 + .26 * z * z).toFixed(2)};animation-duration:${t.toFixed(1)}s;animation-delay:-${(Math.random() * t).toFixed(1)}s"></i>`; }).join('');

let tracks = [], lastGoal = 0, read = () => 0;
function advance(goal, done = false) {
  const from = read();
  if (!done && (goal <= lastGoal || goal < from + 1)) return;
  lastGoal = goal;
  // Ease toward reported work, then keep travelling between milestones.
  // Reserve the last stretch for the first playable frames.
  const catchUp = done ? Math.max(360, (goal - from) * 14) : Math.max(450, (goal - from) * 24);
  const end = done ? 100 : 99.9;
  const duration = done ? catchUp : catchUp + 180000;
  const path = [[0, from], [catchUp, goal]];
  if (!done) {
    for (const [ms, fraction] of [[2500, .14], [9000, .42], [22000, .78], [45000, .94], [180000, 1]]) {
      path.push([catchUp + ms, goal + (end - goal) * fraction]);
    }
  }
  const timeAt = value => {
    const i = path.findIndex(([, n]) => n >= value);
    const [t, a] = path[i - 1], [next, b] = path[i];
    return value === b ? next : t + (next - t) * (value - a) / (b - a);
  };
  // Each number is one row. Switch rows exactly when the moving edge passes it.
  const frames = [[0, Math.floor(from)]];
  for (let n = Math.floor(from) + 1; n <= end; n++) frames.push([timeAt(n), n]);
  if (!done) frames.push([duration, 99]);
  const animate = (element, transform, steps = false) => element.animate(
    (steps ? frames : path).map(([time, value]) => ({
      offset: time / duration, transform: transform(value), easing: steps ? 'steps(1,end)' : 'linear',
    })), { duration, fill: 'both' });
  for (const track of tracks) track.cancel();
  tracks = [
    animate(fill, n => `translateX(${n - 100}%)`),
    animate(roll, n => `translateX(${n}%)`),
    animate(roll.firstElementChild, n => `scale(${.7 + .0065 * n})`),
    animate(digits, n => `translateY(${-50 * n}px)`, true),
  ];
  read = () => {
    const elapsed = tracks[0].currentTime ?? 0;
    for (let i = 1; i < path.length; i++) {
      const [t, a] = path[i - 1], [next, b] = path[i];
      if (elapsed <= next) return a + (b - a) * (elapsed - t) / (next - t);
    }
    return end;
  };
}

advance(4);

export function dawn(G, lo) {
  let goal = 0, queued = 0, next = 0;
  const at = p => {
    goal = Math.max(goal, Math.min(93, Math.floor(p * 94)));
    if (!queued) queued = requestAnimationFrame(function follow(t) {
      if (t < next) { queued = requestAnimationFrame(follow); return; }
      queued = 0;
      next = t + 180;
      advance(goal);
      bar.setAttribute('aria-valuenow', String(goal));
    });
  };
  const up = () => {
    cancelAnimationFrame(queued);
    advance(97);
    bar.setAttribute('aria-valuenow', '97');
    const start = performance.now();
    let last = start, calm = 0;
    const wait = t => {
      calm = t - last < 90 ? calm + 1 : 0;
      last = t;
      if ((calm <= 5 || t - start < 540) && t - start < 2240) {
        requestAnimationFrame(wait);
        return;
      }
      advance(100, true);
      tracks[0].finished.then(() => {
        bar.setAttribute('aria-valuenow', '100');
        G.gfx.fx.fade = 1;
        lo.style.pointerEvents = 'none';
        lo.style.opacity = 0;
        document.body.className = '';
        setTimeout(() => lo.remove(), 620);
      });
    };
    requestAnimationFrame(wait);
  };
  return { at, up };
}
