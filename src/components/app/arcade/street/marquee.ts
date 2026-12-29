/** Scoreboard artwork and picking share the same coordinates, including in the reflected scene. */
export interface Marquee {
  title: string;
  rows: { id: string; title: string; name: string; value: string; loading: boolean }[];
}

export const panelWidth = 2048, panelHeight = 464;
const top = 150, rowsHeight = 240, edge = 86;
const capacity = 6;
const amber = '#ffaa34', cream = '#fff0d6';
type Pen = CanvasRenderingContext2D;

function layout(sign: Marquee) {
  const perColumn = Math.max(1, Math.ceil(Math.min(sign.rows.length, capacity) / 2));
  return { perColumn, rowHeight: rowsHeight / perColumn };
}

export function pickedScore(sign: Marquee, u: number, v: number) {
  const x = u * panelWidth, y = (1 - v) * panelHeight;
  if (x < edge || x > panelWidth - edge || y < top || y >= top + rowsHeight) return '';
  const { perColumn, rowHeight } = layout(sign);
  const column = x < panelWidth / 2 ? 0 : 1;
  return sign.rows[perColumn * column + Math.floor((y - top) / rowHeight)]?.id ?? '';
}

function tube(p: Pen, x: number, y: number, w: number, h: number) {
  p.save();
  p.shadowBlur = 16;
  p.shadowColor = '#ff7900';
  p.fillStyle = amber;
  p.fillRect(x - 2, y - 2, w + 4, h + 4);
  p.fillStyle = '#fff5cc';
  p.fillRect(x, y, w, h);
  p.restore();
}

function casing(p: Pen, rowHeight: number) {
  const outline = new Path2D('M92 88 H309 L385 12 H1663 L1739 88 H1956 L2040 160 V376 L1960 456 H88 L8 376 V160 Z');
  const steel = p.createLinearGradient(0, 0, 0, panelHeight);
  ['#ffd4ae','#50515f','#181827','#8b6246','#292333','#100e15','#be8551'].forEach((colour, i) => steel.addColorStop(i / 6, colour));
  p.lineJoin = 'round';
  p.fillStyle = '#100d12';
  p.fill(outline);
  for (const [width, ink] of [[15, steel], [5, '#251921'], [2, '#ffc586']] as const) {
    p.strokeStyle = ink; p.lineWidth = width; p.stroke(outline);
  }
  p.fillStyle = '#08070b';
  p.fillRect(76, top, panelWidth - 152, rowsHeight);
  p.fillStyle = '#b688652a';
  for (let y = top; y <= top + rowsHeight; y += rowHeight) p.fillRect(76, y, panelWidth - 152, 2);
  p.fillStyle = '#ce9866';
  p.fillRect(1023, top + 5, 2, rowsHeight - 10);
  tube(p, 96, 423, 1856, 6);
  for (const right of [false, true]) {
    p.save();
    if (right) { p.translate(panelWidth, 0); p.scale(-1, 1); }
    tube(p, 96, 115, 214, 5);
    tube(p, 33, 217, 14, 111);
    for (const y of [190, 348]) {
      p.fillStyle = steel;
      p.fillRect(22, y, 35, 18);
    }
    for (const [x,y] of [[54,146],[62,394],[334,96],[395,39]]) {
      p.fillStyle = '#d59968'; p.beginPath(); p.arc(x,y,6,0,Math.PI*2); p.fill();
      p.fillStyle = '#16131b'; p.fillRect(x-4,y-2,8,4);
    }
    p.restore();
  }
}

function trophy(p: Pen) {
  const rows = ['...#########...','.#############.','##.#++#####+.##','##.#++#####+.##','.###++#####.##.','..###########..','...#######.#...','....#######....','......###......','.......#.......','.....#####.....','....#######....'];
  rows.forEach((s,y) => Array.from(s).forEach((v,x) => {
    if (v !== '.') {
      p.fillStyle = v === '+' ? '#ffface' : x < 8 ? '#ffdb35' : '#ff9d14';
      p.fillRect(497 + x * 7, 37 + y * 7, 7, 7);
    }
  }));
}

/** Small pixel signs at the left of the six rows. */
function emblem(p: Pen, id: string, x: number, y: number) {
  p.save();
  p.translate(x, y - 28);
  p.scale(4,4);
  const mark = (colour: string, l: number, t: number, w: number, h: number) => { p.fillStyle = colour; p.fillRect(l,t,w,h); };
  if (id === 'street-slayer') {
    [4,8,5,12,9,6,10,5].forEach((h,i) => {
      mark(i%3 ? '#ff40ac' : '#48ddff', i*3,13-h,2,h);
      for (let j=14-h; j<12; j+=2) mark('#561c67',i*3,j,1,1);
    });
  } else if (id === 'kings-gambit') {
    p.lineWidth = 1; p.strokeStyle = '#ffbf34'; p.beginPath(); p.arc(11,8,6,Math.PI,2*Math.PI); p.stroke();
    [3,6,11,7,3].forEach((h,i) => { mark('#ffb133',i*4+2,14-h,3,h); mark('#fff5b4',i*4+3,12-h,1,2); });
  } else if (id === 'chestard') {
    mark('#ffbc24',3,4,17,9); mark('#b23c3c',4,5,15,7);
    mark('#ff9c14',5,2,13,2); mark('#ffc045',3,7,17,1); mark('#fff189',10,6,3,4);
    for (const l of [6,16]) mark('#ffaf2b',l,4,1,9);
  } else if (id === 'claude-of-duty') {
    mark('#ff6943',3,11,5,2); mark('#ffca26',1,13,3,1);
    for (let i=0;i<10;i++) mark(i>7 ? '#ff394b' : '#ebf6ff',6+i,10-i,5,2);
    mark('#2987db',12,5,3,3); mark('#ec3443',7,6,2,4); mark('#e62e4b',11,10,4,2);
  } else if (id === 'streamwich') {
    for (let i=0;i<22;i++) {
      const t = Math.round(7+Math.sin(i*.32 + 1)*4);
      mark('#078bd8',i,t,1,14-t); mark('#82f8ff',i,t,1,2);
    }
  } else {
    mark('#ffac16',5,3,13,9); mark('#ffd440',7,1,9,13);
    mark('#e6730f',8,3,7,9); mark('#fff6a2',10,4,2,7);
  }
  p.restore();
}

export function paintMarquee(p: Pen, sign: Marquee) {
  const { perColumn, rowHeight } = layout(sign);
  p.clearRect(0, 0, panelWidth, panelHeight);
  casing(p, rowHeight);
  trophy(p);
  p.fillStyle = cream;
  p.textBaseline = 'middle';
  p.textAlign = 'center';
  p.font = '82px "Arcade score", Manrope, monospace';
  p.fillText(sign.title.toUpperCase(), 1084, 87, 906);
  p.font = '39px "Arcade score", Manrope, monospace';
  sign.rows.slice(0,capacity).forEach((row,i) => {
    const x = i < perColumn ? edge : panelWidth/2 + 25;
    const y = top + rowHeight * (i%perColumn + .5);
    emblem(p,row.id,x,y);
    p.textAlign = 'left';
    p.fillStyle = cream;
    p.fillText(row.title.toUpperCase(),x+119,y+4,391);
    if (row.loading) {
      p.fillStyle = '#ffffff19';
      p.fillRect(x+536,y-13,160,26); p.fillRect(x+786,y-13,99,26);
      return;
    }
    p.fillStyle = '#ffca28';
    let name = Array.from(row.name.toUpperCase()).slice(0,12).join('');
    if (Array.from(row.name).length > 12) name += '…';
    p.fillText(name,x+534,y+4,190);
    p.textAlign = 'right';
    p.fillStyle = cream;
    p.fillText(row.value || '—',x+896,y+4,145);
  });
  p.fillStyle = 'rgba(0,0,0,.14)';
  for (let y=top; y<top+rowsHeight; y+=4) p.fillRect(78,y,panelWidth-156,1);
}
