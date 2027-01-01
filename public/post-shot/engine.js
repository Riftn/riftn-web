/**
 * Draws a post, or a comment under its post, as one clean card on a canvas.
 * The site and the app both use this file, so a picture looks the same from
 * either. The card has its own layout: it is not a capture of the page, so
 * buttons, counters and seasonal effects can never end up in it.
 */
const SITE = new URL('..', import.meta.url);
const CDN = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com';
const WIDTH = 560;
/** Very long posts get a wider card, so the words stay sharp instead of shrinking. */
const WIDER = [WIDTH, 760, 960];
const PAD = 26;
const FAMILY = '"Riftn Shot", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
/** iPhones refuse a canvas past about 16.7 million pixels. */
const IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const MAX_AREA = IPHONE ? 16_000_000 : 40_000_000;
const MAX_SIDE = 16_000;
const SHARPEST = 3;

const THEMES = {
  dark: { page: '#0b0b0d', edge: 'rgba(255,255,255,.12)', ink: '#ffffff', soft: 'rgba(255,255,255,.62)', line: 'rgba(255,255,255,.12)', fill: 'rgba(255,255,255,.07)', bar: 'rgba(255,255,255,.14)', logo: 'white' },
  light: { page: '#ffffff', edge: 'rgba(11,11,13,.14)', ink: '#0b0b0d', soft: 'rgba(11,11,13,.68)', line: 'rgba(11,11,13,.12)', fill: 'rgba(11,11,13,.05)', bar: 'rgba(11,11,13,.12)', logo: 'black' },
};

export class ShotError extends Error {
  /** reason: 'restricted' | 'unavailable' | 'photo' | 'long' */
  constructor(reason) { super(reason); this.reason = reason; }
}

/* ── Loading ─────────────────────────────────────────────────────────── */

export async function loadShot(tokenId, commentId) {
  const query = commentId ? `?comment=${encodeURIComponent(commentId)}` : '';
  let response;
  try { response = await fetch(new URL(`_shot/${encodeURIComponent(tokenId)}.json${query}`, SITE), { credentials: 'omit' }); }
  catch { throw new ShotError('unavailable'); }
  if (response.status === 403) throw new ShotError('restricted');
  if (!response.ok) throw new ShotError('unavailable');
  return response.json();
}

const FONT_FILES = [
  ['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
  ['latin-ext', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF'],
  ['vietnamese', 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB'],
  ['cyrillic', 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'],
  ['cyrillic-ext', 'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F'],
  ['greek', 'U+0370-0377,U+037A-037F,U+0384-038A,U+038C,U+038E-03A1,U+03A3-03FF'],
];
let fontsAdded = false;

async function loadFonts(words) {
  if (!fontsAdded) {
    fontsAdded = true;
    for (const [name, unicodeRange] of FONT_FILES) {
      document.fonts.add(new FontFace('Riftn Shot', `url(${new URL(`fonts/manrope/manrope-v23-${name}.woff2`, SITE)}) format("woff2")`, { weight: '400 800', unicodeRange }));
    }
  }
  // Fetches only the files these words need. A phone without them still has its own font.
  await Promise.all(['500', '700'].map((weight) => document.fonts.load(`${weight} 18px "Riftn Shot"`, words).catch(() => null)));
}

const pictures = new Map();

function picture(url) {
  const href = new URL(url, SITE).href;
  if (!pictures.has(href)) {
    pictures.set(href, readPicture(href).catch((error) => { pictures.delete(href); throw error; }));
    // The newest pictures are the ones a second look asks for again.
    if (pictures.size > 24) pictures.delete(pictures.keys().next().value);
  }
  return pictures.get(href);
}

async function readPicture(href) {
  const { origin } = new URL(href);
  const ours = origin === SITE.origin || origin === CDN || origin === 'https://media.riftn.com' || origin.endsWith('.supabase.co') || href.startsWith('blob:') || href.startsWith('data:');
  const tries = ours
    // A copy the page already cached without permission to read it fails once; asking again gets a readable one.
    ? [() => fetch(href, { mode: 'cors', credentials: 'omit' }), () => fetch(href, { mode: 'cors', credentials: 'omit', cache: 'reload' })]
    : [() => fetch(`https://api.dehub.io/api/image-proxy?url=${encodeURIComponent(href)}`, { mode: 'cors', credentials: 'omit' })];
  let failure;
  for (const attempt of tries) {
    try {
      const response = await attempt();
      if (!response.ok) throw new Error(`Picture ${response.status}`);
      return await decode(await response.blob());
    } catch (error) { failure = error; }
  }
  throw failure;
}

function decode(blob) {
  return new Promise((resolve, reject) => {
    // Files stored without a type still decode through an <img>.
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => { if (image.naturalWidth) resolve(image); else reject(new Error('Empty picture')); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Unreadable picture')); };
    image.src = url;
  });
}

const optional = (url) => url ? picture(url).catch(() => null) : Promise.resolve(null);

/** Everything a card needs, in hand before the first line is drawn. */
async function gather(shot, theme, frame) {
  const bodies = [shot.post, shot.post?.quote, ...shot.comments].filter((body) => body && !body.gone);
  const art = new Map();
  const keep = async (url, load) => { if (url) art.set(url, await load); };
  await Promise.all([
    loadFonts(bodies.map((body) => `${body.name}${body.handle}${body.title}${body.text}`).join('') + 'Aa'),
    keep('logo', picture(`brand-kit/brand/riftn-logo-${theme.logo}.png`)),
    ...bodies.flatMap((body) => [keep(body.avatar, optional(body.avatar)), keep(body.badge, body.badge && picture(`.${body.badge}`))]),
    ...Object.entries(shot.emoji || {}).map(([code, url]) => keep(`:${code}:`, optional(url))),
    ...bodies.flatMap((body) => body.media.map(async (item) => {
      // The frame on screen when the menu opened, when the page could read it.
      if (frame && body === shot.post && item.play) { art.set(item.url, frame); return; }
      try { art.set(item.url, await picture(item.url)); } catch { throw new ShotError('photo'); }
    })),
  ]).catch((error) => { throw error instanceof ShotError ? error : new ShotError('unavailable'); });
  return art;
}

/* ── Words ───────────────────────────────────────────────────────────── */

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const FIRST_LETTER = /\p{L}/u;
const LINKED = /https?:\/\/[^\s<>]+|[@#$][\p{L}\p{N}_][\p{L}\p{N}_.-]*|:[a-z0-9_]{2,32}:/giu;
const JOINS_WORD = /[\p{L}\p{N}_@/]/u;
/** Scripts written without spaces may break between any two characters. */
const LOOSE = /([\u2e80-\u303f\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff])/;
const splitter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const characters = (text) => splitter ? Array.from(splitter.segment(text), (part) => part.segment) : Array.from(text);
const fontOf = (style, strong) => `${strong ? 700 : style.weight} ${style.size}px ${FAMILY}`;

/** `**words**` is bold on Riftn. The pair has to hug its words, on one line. */
function boldParts(line) {
  const parts = [];
  let at = 0;
  for (const match of line.matchAll(/\*\*([^\s*](?:.*?[^\s*])?)\*\*/gu)) {
    const end = match.index + match[0].length;
    if (/[\p{L}\p{N}*]$/u.test(line.slice(0, match.index)) || /^[\p{L}\p{N}*]/u.test(line.slice(end))) continue;
    if (match.index > at) parts.push([line.slice(at, match.index), false]);
    parts.push([match[1], true]);
    at = end;
  }
  if (at < line.length) parts.push([line.slice(at), false]);
  return parts;
}

/** Links, mentions, tags and :emoji: apart from the plain words around them. */
function linkedParts(text) {
  const parts = [];
  let at = 0;
  for (const match of text.matchAll(LINKED)) {
    if (match.index < at) continue;
    // An email address or the middle of a word is not a mention.
    if (/^[@#$]/.test(match[0]) && match.index > 0 && JOINS_WORD.test(text[match.index - 1])) continue;
    if (match.index > at) parts.push([text.slice(at, match.index), false]);
    parts.push([match[0], true]);
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push([text.slice(at), false]);
  return parts;
}

/** One written line as the smallest pieces a row may break between. */
function pieces(line, art) {
  const out = [];
  for (const [part, bold] of boldParts(line)) {
    for (const [chunk, linked] of linkedParts(part)) {
      const image = linked && chunk.startsWith(':') ? art.get(chunk.toLowerCase()) : null;
      if (image) { out.push({ image }); continue; }
      const strong = bold || (linked && !chunk.startsWith(':'));
      for (const word of chunk.split(/(\s+)/)) {
        if (!word) continue;
        if (/^\s+$/.test(word)) { out.push({ text: word.replace(/\t/g, '    '), strong, space: true }); continue; }
        for (const bit of LOOSE.test(word) ? word.split(LOOSE).filter(Boolean) : [word]) out.push({ text: bit, strong, loose: LOOSE.test(bit) });
      }
    }
  }
  return out;
}

/** Wraps text to a width. Every character is kept; a long link breaks where it has to. */
function wrap(ctx, text, width, style, art) {
  const rows = [];
  const measure = (piece) => {
    if (piece.image) return style.size * 1.3;
    ctx.font = fontOf(style, piece.strong);
    return ctx.measureText(piece.text).width;
  };
  for (const line of text.split('\n')) {
    const rtl = RTL.test(line.match(FIRST_LETTER)?.[0] ?? '');
    let row = [];
    let used = 0;
    const push = () => {
      while (row.length && row[row.length - 1].space) row.pop();
      rows.push({ rtl, pieces: row });
      row = [];
      used = 0;
    };
    // A word can be several pieces (a link and the comma after it): they move down together.
    let word = [];
    const placeWord = () => {
      if (!word.length) return;
      const size = word.reduce((sum, piece) => sum + piece.width, 0);
      if (used + size > width && row.length) push();
      if (size <= width) {
        row.push(...word);
        used += size;
      } else {
        for (const piece of word) {
          if (piece.image) {
            if (used + piece.width > width && row.length) push();
            row.push(piece);
            used += piece.width;
            continue;
          }
          let held = '';
          for (const char of characters(piece.text)) {
            if (held && used + measure({ ...piece, text: held + char }) > width) {
              row.push({ ...piece, text: held, width: measure({ ...piece, text: held }) });
              push();
              held = '';
            }
            held += char;
          }
          if (held) {
            const end = { ...piece, text: held, width: measure({ ...piece, text: held }) };
            row.push(end);
            used += end.width;
          }
        }
      }
      word = [];
    };
    for (const piece of pieces(line, art)) {
      piece.width = measure(piece);
      if (piece.space) {
        placeWord();
        row.push(piece);
        used += piece.width;
      } else {
        if (piece.loose) placeWord();
        word.push(piece);
        if (piece.loose) placeWord();
      }
    }
    placeWord();
    push();
  }
  return rows;
}

function drawRows(ctx, rows, x, y, width, style, color) {
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  rows.forEach((row, index) => {
    const base = y + index * style.line + style.line / 2 + style.size * 0.355;
    const plain = !row.pieces.some((piece) => piece.image);
    if (plain && (row.rtl || row.pieces.some((piece) => RTL.test(piece.text)))) {
      // Arabic and Hebrew only read right when the whole row is laid out in one go.
      ctx.font = fontOf(style, false);
      ctx.direction = row.rtl ? 'rtl' : 'ltr';
      ctx.textAlign = row.rtl ? 'right' : 'left';
      ctx.fillText(row.pieces.map((piece) => piece.text).join(''), row.rtl ? x + width : x, base);
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      return;
    }
    let at = x;
    // Neighbours in the same weight are drawn together, so letters keep their spacing.
    for (let i = 0; i < row.pieces.length;) {
      const piece = row.pieces[i];
      if (piece.image) {
        fit(ctx, piece.image, at, base - style.size, style.size * 1.22, style.size * 1.22);
        at += piece.width;
        i += 1;
        continue;
      }
      let text = '';
      const { strong } = piece;
      while (i < row.pieces.length && !row.pieces[i].image && row.pieces[i].strong === strong) { text += row.pieces[i].text; i += 1; }
      ctx.font = fontOf(style, strong);
      ctx.fillText(text, at, base);
      at += ctx.measureText(text).width;
    }
  });
}

/* ── Shapes ──────────────────────────────────────────────────────────── */

function rounded(ctx, x, y, w, h, r) {
  const c = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.arcTo(x + w, y, x + w, y + h, c);
  ctx.arcTo(x + w, y + h, x, y + h, c);
  ctx.arcTo(x, y + h, x, y, c);
  ctx.arcTo(x, y, x + w, y, c);
  ctx.closePath();
}

function fit(ctx, image, x, y, w, h) {
  const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
  const iw = image.naturalWidth * scale;
  const ih = image.naturalHeight * scale;
  ctx.drawImage(image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function drawAvatar(ctx, theme, art, body, x, y, size) {
  const image = art.get(body.avatar);
  ctx.save();
  rounded(ctx, x, y, size, size, size * 0.22);
  ctx.clip();
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, x, y, size, size);
  } else {
    ctx.fillStyle = theme.bar;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = theme.ink;
    ctx.font = `700 ${size * 0.42}px ${FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((characters(body.name)[0] || 'R').toUpperCase(), x + size / 2, y + size * 0.53);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function play(ctx, x, y, size) {
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.beginPath();
  ctx.arc(x, y, size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.07;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.12, y - size * 0.17);
  ctx.lineTo(x + size * 0.19, y);
  ctx.lineTo(x - size * 0.12, y + size * 0.17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/* ── Blocks: each knows its height, then draws itself ─────────────────── */

const SIZES = {
  post: { avatar: 48, name: 19, handle: 15, gap: 12, text: { size: 18, line: 27, weight: 500 }, title: { size: 20, line: 28, weight: 700 }, radius: 14 },
  comment: { avatar: 40, name: 17, handle: 14, gap: 12, text: { size: 17, line: 25, weight: 500 }, title: { size: 17, line: 25, weight: 700 }, radius: 12 },
  quote: { avatar: 28, name: 15, handle: 13, gap: 9, text: { size: 16, line: 23, weight: 500 }, title: { size: 16, line: 23, weight: 700 }, radius: 10 },
};

/** Cuts a name to its line; only names shorten, never what somebody wrote. */
function clipped(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  const chars = characters(text);
  while (chars.length && ctx.measureText(`${chars.join('')}…`).width > width) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Photo, name, badge and handle. One line for small cards, two for a post. */
function heading(ctx, theme, art, body, width, size, oneLine) {
  return {
    height: size.avatar,
    draw(x, y) {
      drawAvatar(ctx, theme, art, body, x, y, size.avatar);
      const left = x + size.avatar + size.gap;
      const room = width - size.avatar - size.gap;
      const badge = art.get(body.badge);
      const handle = body.handle ? `@${body.handle}` : '';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${size.name}px ${FAMILY}`;
      // The server says where the badge goes for a capital one unit tall (src/lib/name-badge-layout.ts).
      const capital = ctx.measureText('H');
      const cap = capital.actualBoundingBoxAscent + capital.actualBoundingBoxDescent;
      const spot = badge && body.badgeSpot;
      const badgeGap = spot ? spot.gap * size.name : 0;
      const badgeRoom = spot ? badgeGap + spot.width * cap : 0;
      ctx.font = `500 ${size.handle}px ${FAMILY}`;
      const handleWidth = oneLine && handle ? Math.min(ctx.measureText(handle).width, room * 0.45) + 8 : 0;
      ctx.font = `700 ${size.name}px ${FAMILY}`;
      ctx.fillStyle = theme.ink;
      const name = clipped(ctx, body.name, room - badgeRoom - handleWidth);
      const nameWidth = ctx.measureText(name).width;
      const nameY = oneLine ? y + size.avatar / 2 : y + size.avatar / 2 - size.handle * 0.72;
      ctx.fillText(name, left, nameY);
      if (spot) fit(ctx, badge, left + nameWidth + badgeGap + spot.x * cap, nameY + capital.actualBoundingBoxDescent + spot.y * cap, spot.size * cap, spot.size * cap);
      if (!handle) return;
      ctx.font = `500 ${size.handle}px ${FAMILY}`;
      ctx.fillStyle = theme.soft;
      if (oneLine) ctx.fillText(clipped(ctx, handle, handleWidth - 8), left + nameWidth + badgeRoom + 8, nameY + 0.5);
      else ctx.fillText(clipped(ctx, handle, room), left, y + size.avatar / 2 + size.name * 0.66);
    },
  };
}

function words(ctx, art, text, width, style, color) {
  const rows = wrap(ctx, text, width, style, art);
  return { height: rows.length * style.line, draw: (x, y) => drawRows(ctx, rows, x, y, width, style, color) };
}

/** Whole pictures side by side at one height, as many to a row as sit well. Nothing is cropped. */
function photos(ctx, theme, art, media, width, radius) {
  const gap = 6;
  const items = media.map((item) => {
    const image = art.get(item.url);
    return { image, play: item.play, ratio: image.naturalWidth / image.naturalHeight };
  });
  const rows = [];
  let row = [];
  for (const item of items) {
    row.push(item);
    const total = row.reduce((sum, entry) => sum + entry.ratio, 0);
    if (total >= 1.6 || row.length === 3) { rows.push(row); row = []; }
  }
  if (row.length) rows.push(row);
  const laid = rows.map((entries) => {
    const total = entries.reduce((sum, entry) => sum + entry.ratio, 0);
    // A very tall picture keeps its shape and stays a readable size.
    const height = Math.min((width - gap * (entries.length - 1)) / total, width * 1.5);
    return { entries, height };
  });
  return {
    height: laid.reduce((sum, entry) => sum + entry.height, 0) + gap * (laid.length - 1),
    draw(x, y) {
      let top = y;
      for (const { entries, height } of laid) {
        let left = x;
        for (const { image, ratio, play: playable } of entries) {
          const w = height * ratio;
          ctx.save();
          rounded(ctx, left, top, w, height, radius);
          ctx.clip();
          ctx.fillStyle = theme.fill;
          ctx.fillRect(left, top, w, height);
          ctx.drawImage(image, left, top, w, height);
          ctx.restore();
          if (playable) play(ctx, left + w / 2, top + height / 2, Math.min(68, height * 0.4, w * 0.4));
          left += w + gap;
        }
        top += height + gap;
      }
    },
  };
}

/** A voice comment has no words to show, so its strip stands in for them. */
function voice(ctx, theme) {
  const bars = [8, 14, 20, 12, 24, 17, 26, 12, 18, 9, 21, 28, 16, 22, 11, 18, 25, 13, 19, 8, 15, 10];
  return {
    height: 44,
    draw(x, y) {
      ctx.fillStyle = theme.fill;
      rounded(ctx, x, y, 226, 44, 12);
      ctx.fill();
      play(ctx, x + 24, y + 22, 28);
      ctx.fillStyle = theme.soft;
      bars.forEach((bar, index) => { rounded(ctx, x + 48 + index * 7.6, y + 22 - bar / 2, 3, bar, 1.5); ctx.fill(); });
    },
  };
}

function pollBlock(ctx, theme, art, poll, width) {
  const style = { size: 16, line: 23, weight: 500 };
  const question = poll.question ? words(ctx, art, poll.question, width, { size: 17, line: 25, weight: 700 }, theme.ink) : null;
  const options = poll.options.map((option) => {
    const percent = poll.ended && option.percent != null ? `${option.percent}%` : '';
    return { option, percent, label: words(ctx, art, option.text, width - 28 - (percent ? 52 : 0), style, theme.ink) };
  });
  const top = question ? question.height + 10 : 0;
  return {
    height: top + options.reduce((sum, entry) => sum + entry.label.height + 20, 0) + 8 * (options.length - 1),
    draw(x, y) {
      question?.draw(x, y);
      let at = y + top;
      for (const { option, percent, label } of options) {
        const height = label.height + 20;
        ctx.save();
        rounded(ctx, x, at, width, height, 10);
        ctx.clip();
        ctx.fillStyle = theme.fill;
        ctx.fillRect(x, at, width, height);
        if (percent) { ctx.fillStyle = theme.bar; ctx.fillRect(x, at, width * Math.min(100, option.percent) / 100, height); }
        ctx.restore();
        label.draw(x + 14, at + 10);
        if (percent) {
          ctx.font = `700 16px ${FAMILY}`;
          ctx.fillStyle = theme.ink;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(percent, x + width - 14, at + height / 2);
          ctx.textAlign = 'left';
        }
        at += height + 8;
      }
    },
  };
}

function quoteBlock(ctx, theme, art, quote, width, labels) {
  const pad = 16;
  const inner = quote.gone
    ? words(ctx, art, labels.quoteGone, width - pad * 2, { size: 15, line: 22, weight: 500 }, theme.soft)
    : bodyBlock(ctx, theme, art, quote, width - pad * 2, SIZES.quote, labels);
  return {
    height: inner.height + pad * 2,
    draw(x, y) {
      ctx.strokeStyle = theme.edge;
      ctx.lineWidth = 1;
      rounded(ctx, x + 0.5, y + 0.5, width - 1, inner.height + pad * 2 - 1, 14);
      ctx.stroke();
      inner.draw(x + pad, y + pad);
    },
  };
}

/** Blocks under each other, with the same gap between any two. */
function stack(blocks, gap) {
  const shown = blocks.filter(Boolean);
  return {
    height: shown.reduce((sum, block) => sum + block.height, 0) + gap * Math.max(0, shown.length - 1),
    draw(x, y) { for (const block of shown) { block.draw(x, y); y += block.height + gap; } },
  };
}

function contentBlocks(ctx, theme, art, body, width, size, labels) {
  const text = [
    body.title && words(ctx, art, body.title, width, size.title, theme.ink),
    body.text && words(ctx, art, body.text, width, size.text, theme.ink),
  ].filter(Boolean);
  return [
    text.length ? stack(text, 6) : null,
    body.voice && voice(ctx, theme),
    body.media.length ? photos(ctx, theme, art, body.media, width, size.radius) : null,
    body.poll && pollBlock(ctx, theme, art, body.poll, width),
    body.quote && quoteBlock(ctx, theme, art, body.quote, width, labels),
  ];
}

function bodyBlock(ctx, theme, art, body, width, size, labels) {
  const small = size === SIZES.quote;
  return stack([
    heading(ctx, theme, art, body, small ? width : width - 108, size, small),
    ...contentBlocks(ctx, theme, art, body, width, size, labels),
  ], small ? 10 : 16);
}

/** A comment beside its author's photo, joined by a line to the answer below it. */
function commentBlock(ctx, theme, art, body, width, labels, joined, logoRoom) {
  const size = SIZES.comment;
  const indent = size.avatar + size.gap;
  const content = stack(contentBlocks(ctx, theme, art, body, width - indent, size, labels), 12);
  // On its own the first comment shares its top line with the logo, so its words start below it.
  const textTop = logoRoom ? 40 : 30;
  const height = Math.max(size.avatar, content.height ? textTop + content.height : 0);
  const head = heading(ctx, theme, art, body, width - logoRoom, size, true);
  return {
    height,
    draw(x, y) {
      if (joined) {
        ctx.fillStyle = theme.line;
        ctx.fillRect(x + size.avatar / 2 - 1, y + size.avatar + 6, 2, height + 18 - size.avatar - 12);
      }
      // The name sits level with the top of the photo, the words right under it.
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, size.avatar, size.avatar);
      ctx.clip();
      head.draw(x, y);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + size.avatar, y - 12, width, size.avatar);
      ctx.clip();
      head.draw(x, y - 8);
      ctx.restore();
      content.draw(x + indent, y + textTop);
    },
  };
}

/* ── The card ────────────────────────────────────────────────────────── */

function layCard(ctx, theme, art, shot, width, labels, showPost) {
  const blocks = [];
  if (showPost) blocks.push(bodyBlock(ctx, theme, art, shot.post, width, SIZES.post, labels));
  if (showPost && shot.comments.length) {
    blocks.push({ height: 1, draw(x, y) { ctx.fillStyle = theme.line; ctx.fillRect(x, y, width, 1); } });
  }
  if (shot.comments.length) {
    blocks.push(stack(shot.comments.map((comment, index) => commentBlock(ctx, theme, art, comment, width, labels, index < shot.comments.length - 1, !showPost && index === 0 ? 108 : 0)), 18));
  }
  return stack(blocks, 20);
}

/**
 * @param {object} shot what loadShot returned
 * @param {{ theme?: 'dark'|'light', showPost?: boolean, frame?: CanvasImageSource, labels?: { quoteGone: string } }} options
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function drawShot(shot, options = {}) {
  const theme = THEMES[options.theme] || THEMES.dark;
  const labels = { quoteGone: 'This post is no longer available', ...options.labels };
  const showPost = options.showPost !== false || !shot.comments.length;
  const art = await gather(showPost ? shot : { ...shot, post: null }, theme, options.frame);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let cardWidth = WIDTH;
  let height = 0;
  let scale = 0;
  let card;
  for (cardWidth of WIDER) {
    card = layCard(ctx, theme, art, shot, cardWidth - PAD * 2, labels, showPost);
    height = Math.ceil(card.height + PAD * 2);
    scale = Math.min(SHARPEST, Math.sqrt(MAX_AREA / (cardWidth * height)), MAX_SIDE / height);
    if (scale >= 2) break;
  }
  if (scale < 1) throw new ShotError('long');
  canvas.width = Math.round(cardWidth * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = theme.page;
  rounded(ctx, 0, 0, cardWidth, height, 20);
  ctx.fill();
  ctx.strokeStyle = theme.edge;
  ctx.lineWidth = 1;
  rounded(ctx, 0.5, 0.5, cardWidth - 1, height - 1, 19.5);
  ctx.stroke();
  const logo = art.get('logo');
  const logoHeight = 27;
  const logoWidth = logoHeight * logo.naturalWidth / logo.naturalHeight;
  const headHeight = showPost ? SIZES.post.avatar : SIZES.comment.avatar;
  ctx.drawImage(logo, cardWidth - PAD - logoWidth, PAD + (headHeight - logoHeight) / 2, logoWidth, logoHeight);
  card.draw(PAD, PAD);
  return canvas;
}

export function shotBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new ShotError('long')), 'image/png');
  });
}
