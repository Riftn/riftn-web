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

// Apply the original transparent split U as a luminance mask. Do not draw a power button.
function ascii(mark, width, height) {
  const scale = Math.min(height / 1600, width * .75 / 1920);
  const x = width * .745 - 964 * scale;
  const y = height * .44 - 820 * scale;
  const rows = draw(49, row => {
    const glyphs = draw(70, col => '@#%*+0=RIFTN'[Math.floor(noise(row*70+col)*12)]);
    return `<text x="${round(width*.49)}" y="${round(height*(.05+row*.0165))}" font-family="Consolas" font-size="${height*.0175}" fill="white">${glyphs}</text>`;
  });
  return `<defs><mask id="broadcast" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">
    <image x="${x}" y="${y}" width="${1920*scale}" height="${1640*scale}" xlink:href="${mark}"/>
    </mask></defs>
    ${circle(width*.745,height*.44,height*.56,glow,.34)}
    <g opacity=".055">${rows}</g>
    <g mask="url(#broadcast)"><rect width="100%" height="100%" fill="#444"/>${rows}</g>
    ${path(draw(110,i=>`M0 ${i*7}h${width}`),'#000',2,.38)}`;
}

function reactor() {
  const bars = draw(160, i => {
    const length = round(32 + 96*noise(i) + 32*cos(i*.39));
    return `<g transform="rotate(${i*2.25})">
      <path d="M0 -110v-${length}" stroke="${i%5 ? '#ddd' : '#777'}" stroke-width="3.3" stroke-dasharray="5 3"/>
      <path d="M0 -91v-12" stroke="white" stroke-width="2"/></g>`;
  });
  return `${circle(683,273,360,glow,.6)}<g transform="translate(683 273)">${bars}
    ${circle(0,0,85,'black')}<circle r="81" stroke="${silver}" stroke-width="5" fill="none"/>
    ${draw(32,i=>path(`M${i*4-62} 0v${round(42*noise(i)*wave(i*4))}`,'white',2))}
    </g>${light(742,217)}`;
}

function shatterfall() {
  return `<g transform="translate(680 295) rotate(32)">
    ${draw(112,i=>{
      const x=round(noise(i)*780-390), y=round(noise(i+39)*1100-550);
      const h=round(34+noise(i+90)*235), w=round(3+noise(i+260)*29);
      return `<g transform="translate(${x} ${y}) rotate(${round(noise(i+74)*23)-11})">
        <path d="M0 0L${w} ${h}L-5 ${h*.8}Z" fill="${silver}" opacity="${.28+.72*noise(i+23)}"/>
        <path d="M0 0L-5 ${h*.8}L-${w} ${h*.73}Z" fill="#222" stroke="#aaa" stroke-width=".5"/></g>`;
    })}
    </g>${light(772,189)}`;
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

function warp() {
  return `<g transform="translate(674 272) rotate(-17)">
    ${draw(210,i=>{
      const start = round(45+noise(i)*235);
      return `<path transform="rotate(${i*137.5})" d="M0 -${start}l${round(1+noise(i+13)*7)} -${round(45+noise(i+42)*435)}H0Z" fill="#fff" opacity="${.18+noise(i+7)*.8}"/>`;
    })}
    ${draw(17,i=>`<rect x="-${27+i*i*1.35}" y="-${27+i*i*1.35}" width="${54+i*i*2.7}" height="${54+i*i*2.7}" transform="rotate(${i*3})" stroke="${silver}" stroke-width="${.6+i*.125}" fill="none"/>`)}
    </g>${light(674,272)}`;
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

function phase() {
  return `<g transform="translate(634 288) rotate(-20)">
    ${draw(65,i=>{
      const v = (i-32)*5;
      const d = `M-770 ${v*.12}C-280 ${v*2.5} -245 ${-410+v} 0 ${v*.38} S242 ${v*1.8-385} 470 ${v}`;
      return `<path d="${d}" stroke="${silver}" stroke-dasharray="${i%4 ? '2 5' : '12 3'}" stroke-width="1.8" fill="none"/>`;
    })}
    </g>${light(635,285)}`;
}

const scenes = { reactor, shatterfall, rift: fracture, warp, vortex, sound, phase };
export function renderBackground(id, width, height, artwork) {
  const story = height > width;
  const h = story ? 800 : height;
  const photo = id === 'many' || id === 'legion';
  const pictureWidth = story ? width : width*.59;
  const picture = photo
    ? `<image x="${width-pictureWidth}" y="0" width="${pictureWidth}" height="${h}" preserveAspectRatio="xMidYMin slice" xlink:href="${artwork}"/>`
    : id === 'ascii' ? ascii(artwork, width, h)
    : `<svg width="${width}" height="${h}" viewBox="0 0 916 630" preserveAspectRatio="none" overflow="hidden">${scenes[id]()}</svg>`;
  return `<svg width="${width}" height="${height}" overflow="hidden">
    <defs>
      <linearGradient id="chrome" x2=".37" y2="1"><stop stop-color="#fff"/><stop offset=".23" stop-color="#454545"/><stop offset=".43" stop-color="#eee"/><stop offset=".49" stop-color="#fff"/><stop offset=".52" stop-color="#101010"/><stop offset=".86" stop-color="#777"/><stop offset="1" stop-color="#fff"/></linearGradient>
      <radialGradient id="flare"><stop stop-color="white"/><stop offset=".45" stop-color="#aaa" stop-opacity=".54"/><stop offset="1" stop-color="#aaa" stop-opacity="0"/></radialGradient>
      <linearGradient id="reading"><stop stop-color="#000" stop-opacity=".94"/><stop offset=".46" stop-color="#000" stop-opacity=".83"/><stop offset=".7" stop-color="#000" stop-opacity=".03"/></linearGradient>
      <linearGradient id="floor" x2="0" y2="1"><stop offset=".58" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000"/></linearGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="#000"/>
    ${picture}
    <rect width="${width}" height="${h}" fill="url(#reading)"/>
    <rect width="${width}" height="${h}" fill="url(#floor)"/>
  </svg>`;
}
