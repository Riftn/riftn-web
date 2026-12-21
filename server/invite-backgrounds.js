// A 916 × 630 artboard keeps the focal point to the right of the invitation.
const draw = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');
const wave = Math.sin;
const cos = Math.cos;
const round = Math.round;
const tau = Math.PI * 2;
const noise = i => Math.abs(wave(i * 83.417 + 2.71) * 3951.23) % 1;
const path = (d, stroke, width = 1, opacity = 1) =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}" fill="none"/>`;
const silver = 'url(#chrome)';
const glow = 'url(#flare)';
const circle = (x, y, r, fill, opacity = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`;
const light = (x, y) => `<g transform="translate(${x} ${y})">
  ${circle(0, 0, 140, glow)}<path fill="white" d="M-148 0L-5 -3L-32 -36L-3 -5L0 -82L3 -5L25 -27L5 -3L148 0L5 3L34 36L3 5L0 82L-3 5L-28 32L-5 3Z"/></g>`;
const scanlines = () => path(draw(90, i => `M0 ${i*7}h916`), '#000', 3, .46);

function many() {
  const crowd = draw(5, row => draw(25, i => {
    const x = i * 44 - (row%2)*20;
    const y = 386 + row * 42 + round(noise(i + row*53)*42);
    const scale = .56 + row * .25;
    return `<g transform="translate(${x} ${y}) scale(${scale})" fill="#060606">
      <path d="M-39 99L-34 40Q-33 30 -10 25L-9 12H9L11 25Q32 29 34 40L42 99Z"/>
      <ellipse rx="15" ry="20"/>
      ${i%4 === row%4 ? '<path d="M-24 34L-52 -9L-47 -58L-41 -60L-37 -11L-15 25ZM-48 -54l-5 -11 4 -8 12 3 -3 13Z"/>' : ''}</g>`;
  }));
  return `${circle(705, 430, 522, glow)}
    ${draw(22, i => `<path d="M690 435L${i*65-250} 0h${i%3 ? 5 : 42}Z" fill="white" opacity="${.04+noise(i)*.27}"/>`)}
    <g transform="translate(511 140) rotate(-8)" font-family="Manrope" font-weight="700" fill="#fff" letter-spacing="-6">
      <text font-size="122" x="85">WE</text><text font-size="110" y="95" x="62">ARE</text>
      <text font-size="109" y="192">MANY</text>
    </g>
    ${draw(34, i => `<rect x="${460+round(noise(i)*310)}" y="${35+round(noise(i+60)*295)}" width="${12+round(noise(i+8)*136)}" height="${i%5 ? 2 : 6}" fill="${i%3 ? '#000' : '#fff'}"/>`)}
    ${light(777, 368)}${light(489, 399)}${crowd}${scanlines()}`;
}

// Bitmap glyphs preserve the ASCII pattern even when the host has no monospace face.
function ascii() {
  const glyphs = ['000000000000001', '000010000010000', '000010111010000', '101111101111101', '111101111100111'];
  const dots = draw(38, row => draw(51, column => {
    const x = column * 10 - 250, y = row * 13 - 228;
    const radius = Math.hypot(x, y);
    const ring = Math.abs(radius - 157) < 30 && (y > -80 || Math.abs(x) > 76);
    const stem = Math.abs(x) <= 24 && y < 12 && y > -211;
    const index = Math.floor(noise(row*51+column)*3) + (ring || stem ? 2 : 0);
    if (!ring && !stem && index !== 2) return '';
    const pixels = Array.from(glyphs[index], (bit, j) => bit === '1' ? `M${2.6*(j%3)} ${Math.floor(j/3)*2.3}h2v1.9h-2Z` : '').join('');
    return `<path transform="translate(${x} ${y})" d="${pixels}" opacity="${ring || stem ? 1 : .15}"/>`;
  }));
  return `${circle(682, 284, 380, glow, .38)}<g transform="translate(683 286)" fill="white">${dots}</g>${scanlines()}`;
}

function eclipse() {
  return `${circle(702, 265, 440, glow)}
    <g transform="translate(702 265)">${draw(220, i =>
      path(`M0 -155V-${round(170+noise(i)*150)}`, '#fff', i%6 ? 1 : 3, .14)
        .replace('<path', `<path transform="rotate(${i*360/220})"`))}</g>
    ${circle(702,265,172,'white')}${circle(698,268,170,'#010101')}
    ${light(823,143)}${path('M26 143H915', '#fff', 1, .32)}`;
}

function orbit() {
  return draw(152, i => {
    const a = i*tau/152;
    const x = round(675 + 100*wave(a) + 128*wave(2*a));
    const y = round(292 + 84*cos(a) - 117*cos(2*a));
    const r = round(42 + 19*wave(3*a));
    return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r*1.52}" transform="rotate(${i*5} ${x} ${y})" stroke="#eee" stroke-width="1.5" fill="${silver}"/>`;
  }) + light(779, 147);
}

function fracture() {
  return `<g transform="translate(708 287)">${draw(72, i => {
    const r = round(32 + noise(i)*103);
    const tip = round(168 + noise(i+37)*380);
    const w = round(8 + 26*noise(i+55));
    return `<g transform="rotate(${i*137.5})"><path d="M0 -${r}L-${w} -${tip}L${w} -${r+82}Z" fill="${i%4 ? silver : '#282828'}"/>
      <path d="M0 -${r}L-${w} -${tip}L-4 -${r+60}Z" fill="#080808" opacity=".8"/></g>`;
  })}</g>${light(708,287)}`;
}

function terrain() {
  const p = (i,j) => {
    const x = i*20 - 110;
    const z = j/36;
    const peak = Math.exp(-(((x-724+90*z)/144)**2)) + .66*Math.exp(-(((x-408)/115)**2));
    const y = 278 + 348*z - peak*(231+43*wave(i*1.8+j*.32))*(1-z) + 16*wave(i*.7+j*.55);
    return `${x} ${round(y)}`;
  };
  return `${circle(739,157,129,'white')}${draw(13,i => path(`M585 ${96+13*i}h302`, '#080808', 1+i*.7))}
    ${draw(36, j => `<path d="M${draw(56,i=>p(i,j)+' ')}V660H-120Z" fill="#050505" stroke="#eee" stroke-width="1.6"/>`)}
    ${draw(56,i => path('M'+draw(36,j=>p(i,j)+' '), '#bbb', 1))}`;
}

function vortex() {
  return `<g transform="translate(687 278) scale(1 .82) rotate(-32)">
    ${draw(46, i => {
      const r = 65+i*i*.21;
      return `<ellipse cx="${i*1.3}" rx="${r}" ry="${r*.73}" transform="rotate(${i*4.6})" stroke="${silver}" stroke-width="${1+i*.12}" fill="none" stroke-dasharray="${1+i*.15} ${4+i*.21}"/>`;
    })}</g>${light(595,228)}`;
}

function sound() {
  return `${circle(710,285,340,glow,.5)}${draw(108,i=>{
    const x = i*9;
    const h = round((20+230*noise(i)*(.6+.4*wave(i*.26))) * Math.min(1, i/67));
    return `<path d="M${x} ${279-h}v${2*h}" stroke="${i%9 ? '#eee' : '#777'}" stroke-width="6" stroke-dasharray="6 3"/>`;
  })}${light(667,279)}`;
}

function stairs() {
  return `${circle(686,162,454,glow)}${draw(18,i=>{
    const x=246+i*43, y=476-i*26;
    return `<path d="M${x} ${y}l-119 -80h43l119 80Z" fill="#fff"/>
      <path d="M${x} ${y}l-119 -80v600h119Z" fill="#181818"/>
      <path d="M${x} ${y}h43v630h-43Z" fill="${silver}"/>`;
  })}`;
}

function ink() {
  return `<g transform="rotate(-27 658 300)">${draw(116,i=>{
    const y = i*9-235;
    const d = `M-180 ${y}C208 ${y-275} 457 ${y+410*wave(i*.065)} 651 ${y+175*wave(i*.09)}S845 ${y-397*cos(i*.058)} 1200 ${y+25}`;
    return path(d, i%23 < 4 ? '#050505' : silver, 2+1.6*cos(i*.19));
  })}</g>`;
}

const scenes = { many, ascii, eclipse, orbit, rift: fracture, terrain, vortex, sound, stairs, ink };
export function renderBackground(id, width, height) {
  const scene = scenes[id];
  const story = height > width;
  const h = story ? 800 : height;
  return `<svg width="${width}" height="${height}" overflow="hidden">
    <defs>
      <linearGradient id="chrome" x2=".37" y2="1"><stop stop-color="#fff"/><stop offset=".23" stop-color="#454545"/><stop offset=".43" stop-color="#eee"/><stop offset=".49" stop-color="#fff"/><stop offset=".52" stop-color="#101010"/><stop offset=".86" stop-color="#777"/><stop offset="1" stop-color="#fff"/></linearGradient>
      <radialGradient id="flare"><stop stop-color="white"/><stop offset=".45" stop-color="#aaa" stop-opacity=".54"/><stop offset="1" stop-color="#aaa" stop-opacity="0"/></radialGradient>
      <linearGradient id="reading"><stop stop-color="#000" stop-opacity=".94"/><stop offset=".46" stop-color="#000" stop-opacity=".83"/><stop offset=".7" stop-color="#000" stop-opacity=".03"/></linearGradient>
      <linearGradient id="floor" x2="0" y2="1"><stop offset=".58" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000"/></linearGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="#000"/>
    <svg width="${width}" height="${h}" viewBox="0 0 916 630" preserveAspectRatio="none" overflow="hidden">
      ${scene()}<rect width="916" height="630" fill="url(#reading)"/><rect width="916" height="630" fill="url(#floor)"/>
    </svg>
  </svg>`;
}
