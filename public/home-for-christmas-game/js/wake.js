// Start before the game modules finish loading. The browser moves the bar, flake
// and digits together, including during synchronous scene and shader work.
const bar = document.getElementById('br');
const fill = bar.querySelector('#tk i'), roll = bar.querySelector('#rl');
const digits = bar.querySelector('#pc span');
digits.innerHTML = Array.from({ length: 101 }, (_, n) => `<b>${n}<small>%</small></b>`).join('');
document.getElementById('sn').innerHTML = Array.from({ length: 26 }, () => { const z = .35 + Math.random() * .9, t = 14 / z; return `<i style="left:${(Math.random() * 100).toFixed(1)}%;width:${(3 * z).toFixed(1)}px;height:${(3 * z).toFixed(1)}px;opacity:${(.1 + .26 * z * z).toFixed(2)};animation-duration:${t.toFixed(1)}s;animation-delay:-${(Math.random() * t).toFixed(1)}s"></i>`; }).join('');

// Use one continuous timeline. Download reports can change its speed, never
// its position. Each percentage takes a little longer than the previous one.
const tau = 20000;
const timeAt = n => tau * n / (100 - n);
const path = Array.from({ length: 100 }, (_, n) => n).concat(99.9);
const duration = timeAt(99.9);
const parts = [
  [fill, n => `translateX(${n - 100}%)`],
  [roll, n => `translateX(${n}%)`],
  [roll.firstElementChild, n => `scale(${.7 + .0065 * n})`],
  [digits, n => `translateY(${-50 * Math.floor(n)}px)`],
];
const frames = (element, transform, values, offset) => values.map(n => ({
  offset: offset(n), transform: transform(n), easing: element === digits ? 'steps(1,end)' : 'linear',
}));
const tracks = parts.map(([element, transform]) =>
  element.animate(frames(element, transform, path, n => timeAt(n) / duration), { duration, fill: 'both' }));

// Interpolate between the same two marks as the browser, including the slow
// tail on a poor connection. Only the playable game can supply the 100% mark.
function position() {
  const ms = Math.min(duration, tracks[0].currentTime ?? 0);
  const n = Math.min(99, Math.floor(100 * ms / (tau + ms)));
  const next = path[n + 1];
  return n + (next - n) * (ms - timeAt(n)) / (timeAt(next) - timeAt(n));
}

function finish() {
  const from = position();
  const values = [from];
  for (let n = Math.floor(from) + 1; n <= 100; n++) values.push(n);
  const ms = Math.max(360, (100 - from) * 18);
  tracks.forEach((track, i) => {
    const [element, transform] = parts[i];
    track.effect.setKeyframes(frames(element, transform, values, n => (n - from) / (100 - from)));
    // Keep the existing clock and start the final stretch on this very frame.
    track.effect.updateTiming({ delay: track.currentTime, duration: ms * track.playbackRate });
  });
  return tracks[0].finished;
}

export function dawn(G, lo) {
  let goal = 0, rate = 1, next = 0;
  let start = null, last = 0, calm = 0;
  const at = p => { goal = Math.max(goal, Math.min(92, p * 92)); };
  const up = () => {
    goal = 97;
    start = last = performance.now();
  };
  const reveal = () => {
    bar.setAttribute('aria-valuenow', '100');
    G.gfx.fx.fade = 1;
    lo.style.pointerEvents = 'none';
    lo.style.opacity = 0;
    document.body.className = '';
    setTimeout(() => lo.remove(), 620);
  };
  function follow(t) {
    if (!bar.isConnected || bar.style.opacity === '0') return;
    if (start !== null) {
      calm = t - last < 90 ? calm + 1 : 0;
      last = t;
      if ((calm > 5 && t - start >= 540) || t - start >= 2240) {
        finish().then(reveal);
        return;
      }
    }
    if (t >= next) {
      next = t + 120;
      const shown = position();
      bar.setAttribute('aria-valuenow', String(Math.floor(shown)));
      // Trail actual work. Keep creeping if the next file or shader takes time.
      const speed = Math.max(.4, Math.min(5, Math.round((goal - shown) / 5)));
      if (speed !== rate) {
        rate = speed;
        for (const track of tracks) track.updatePlaybackRate(rate);
      }
    }
    requestAnimationFrame(follow);
  }
  requestAnimationFrame(follow);
  return { at, up };
}
