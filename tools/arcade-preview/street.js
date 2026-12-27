import { openStreet } from '../../src/components/app/arcade/street/world';
import { places } from './assets';
const byId = id => document.getElementById(id);
const dialog = document.querySelector('dialog');
let street, current = -1, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ways = { KeyW: 'on', KeyS: 'back', KeyA: 'left', KeyD: 'right', ArrowUp: 'on',
  ArrowDown: 'back', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', ShiftLeft: 'run' };
function start() {
  byId('motion').textContent = still ? '▷' : 'Ⅱ';
  byId('motion').ariaLabel = still ? 'Play animations' : 'Stop animations';
  street = openStreet(byId('world'), places, current, still, {
    at(index) {
      document.body.dataset.at = String(index);
      byId('action').disabled = index === null;
      if (index === null) return;
      current = index;
      const place = places[index];
      byId('caption').textContent = place ? place.title : 'Click the street to move or pick a machine.';
      byId('action').textContent = place ? 'Walk in' : 'Start walking';
      byId('prev').disabled = index < 0;
      byId('next').disabled = index === places.length - 1;
    },
    enter: i => show(i, places[i].title),
    maker: i => show(i, places[i].maker.name),
    ready() { document.body.dataset.ready = 'yes'; },
    failed() { byId('loading').textContent = 'WebGL unavailable'; delete document.body.dataset.ready; },
  });
}
function show(i, title) {
  dialog.querySelector('img').src = places[i].art;
  dialog.querySelector('h2').textContent = title;
  dialog.showModal();
}
function returnToStreet() {
  street.outside();
  dialog.close();
}
dialog.oncancel = e => { e.preventDefault(); returnToStreet(); };
byId('back').onclick = returnToStreet;
byId('home').onclick = () => street.walkTo(-1);
byId('prev').onclick = () => street.step(-1);
byId('next').onclick = () => street.step(1);
byId('action').onclick = () => current < 0 ? street.step(1) : street.enter(current);
byId('motion').onclick = () => { street.close(); still = !still; start(); };
const search = byId('search');
places.forEach((place, i) => search.add(new Option(place.title, String(i))));
search.onchange = () => { if (search.value) street.walkTo(Number(search.value)); search.value = ''; search.blur(); };
window.onkeydown = e => {
  if (dialog.open || e.target === search) return;
  if (ways[e.code]) street.hold(ways[e.code], true);
  if (e.code === 'End') street.walkTo(places.length - 1);
  if (e.code === 'Home') street.walkTo(-1);
};
window.onkeyup = e => { if (ways[e.code]) street.hold(ways[e.code], false); };
window.onblur = () => street.free();
try { start(); } catch (error) { byId('loading').textContent = 'This preview needs WebGL 2'; throw error; }
