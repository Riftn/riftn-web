import regular from './fonts/barlow-condensed-latin-500-normal.woff2?inline';
import strong from './fonts/barlow-condensed-latin-600-normal.woff2?inline';
import slant from './fonts/barlow-condensed-latin-700-italic.woff2?inline';
import heavy from './fonts/barlow-condensed-latin-800-italic.woff2?inline';

/**
 * The whole on-screen look. One family (Barlow Condensed): upright for words you
 * read, heavy italic for numbers and names you glance at. Everything scales with
 * --k (screen height), nothing uses blur filters, and only transform and opacity
 * move while you play.
 */
const face = (w, s, src) => `@font-face{font-family:Rift;font-weight:${w};font-style:${s};font-display:block;src:url(${src}) format('woff2')}`;

const CSS = `
${face(500, 'normal', regular)}${face(600, 'normal', strong)}${face(700, 'italic', slant)}${face(800, 'italic', heavy)}
.ow-hud{--k:1;--u:calc(4px*var(--k));--pad:max(calc(34px*var(--k)),env(safe-area-inset-left));--exit:0px;
  --ff:Rift,'Arial Narrow',sans-serif;--fd:Rift,'Arial Narrow',sans-serif;
  --ink:#f7f3ff;--ink-2:#c3b8da;--ink-3:#9184ad;--night:#0c0718;
  --hot:#ff5a2e;--amber:#ffc03d;--rift:#b583ff;--good:#4dffa0;--red:#ff3b4e;--enemy:#ff6a4d;--friend:#66d9ff;
  --hair:rgba(214,196,255,.28);--hair-2:rgba(214,196,255,.14);--accent:var(--rift);
  --sh-hard:0 1px 2px rgba(8,3,20,.95),0 0 calc(7px*var(--k)) rgba(8,3,20,.75);--sh-o1:var(--sh-hard);--sh-o2:0 2px 4px rgba(8,3,20,.9),0 0 calc(22px*var(--k)) rgba(8,3,20,.7);
  position:absolute;inset:0;overflow:hidden;pointer-events:none;user-select:none;-webkit-user-select:none;
  font:500 calc(18px*var(--k))/1.15 var(--ff);color:var(--ink);text-shadow:var(--sh-hard);font-variant-numeric:tabular-nums}
:where(.ow-hud) *{box-sizing:border-box;margin:0}
:where(.ow-hud) :where(button,input){font:inherit;color:inherit;text-shadow:inherit;letter-spacing:inherit;border:0;background:none}
.ow-layer{position:absolute;inset:0}
.hv{font-weight:800;font-style:italic;letter-spacing:-.005em;line-height:.86}

/* aim */
.ow-cross,.ow-hit,.ow-dmg{position:absolute;left:50%;top:50%;width:0;height:0}
.ow-blade{position:absolute;left:calc(-1.25px*var(--k));top:calc(-9px*var(--k));width:calc(2.5px*var(--k));height:calc(9px*var(--k));transform-origin:50% 100%;background:var(--ink);box-shadow:0 0 0 1px rgba(8,3,20,.55)}
.ow-dot{position:absolute;left:calc(-1.5px*var(--k));top:calc(-1.5px*var(--k));width:calc(3px*var(--k));height:calc(3px*var(--k));background:var(--ink);box-shadow:0 0 0 1px rgba(8,3,20,.55)}
.ow-hit svg{position:absolute;overflow:visible;width:calc(56px*var(--k));height:calc(56px*var(--k));left:calc(-28px*var(--k));top:calc(-28px*var(--k))}
.ow-dmg svg{position:absolute;overflow:visible;width:calc(420px*var(--k));height:calc(420px*var(--k));left:calc(-210px*var(--k));top:calc(-210px*var(--k))}
.scope{position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 39vh,rgba(7,3,16,.55) 39.6vh,#07030f 42vh)}
.scope svg{position:absolute;left:50%;top:50%;width:84vh;height:84vh;transform:translate(-50%,-50%)}

/* in the world */
.ow-mk{position:absolute;left:0;top:0;text-align:center}
.ow-mk-glyph{position:relative;width:calc(30px*var(--k));height:calc(30px*var(--k));margin:0 auto}
.ow-mk-glyph svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ow-mk-dist{font-weight:600;font-size:calc(17px*var(--k))}
.ow-dn{position:absolute;left:0;top:0;font-weight:700;font-style:italic;font-size:calc(25px*var(--k));white-space:nowrap}
.ow-dn.hs{color:var(--amber);font-size:calc(31px*var(--k))}
.ow-dn.kill{color:var(--hot);font-size:calc(35px*var(--k));font-weight:800}

/* hurt */
.hurt,.flash,.speed{position:absolute;inset:0;opacity:0}
.hurt{background:radial-gradient(ellipse at 50% 50%,transparent 42%,rgba(255,30,70,.18) 76%,rgba(190,0,50,.55) 100%)}
.speed{background:radial-gradient(ellipse at 50% 50%,transparent 46%,rgba(150,210,255,.34) 100%)}

/* top centre */
.top{position:absolute;top:calc(20px*var(--k));left:50%;transform:translateX(-50%);width:calc(420px*var(--k));text-align:center}
.top .l{font-weight:600;color:var(--accent)}
.top .v{font-size:calc(58px*var(--k));margin:calc(3px*var(--k)) 0}
.top .s{color:var(--ink-2)}
.top.warn .v{color:var(--red)}
.top .track{height:calc(5px*var(--k));margin:calc(8px*var(--k)) auto 0;width:58%;background:rgba(12,7,24,.6);transform:skewX(-18deg)}
.top .track i{display:block;height:100%;background:var(--accent);transform-origin:0 50%}
.duel{display:flex;align-items:center;justify-content:center;gap:calc(12px*var(--k));margin:calc(6px*var(--k)) 0}
.duel b{width:calc(52px*var(--k));font-size:calc(42px*var(--k))}
.duel div{flex:1;height:calc(9px*var(--k));background:rgba(12,7,24,.62);transform:skewX(-18deg)}
.duel div i{display:block;height:100%;background:var(--accent);transform-origin:0 50%}
.duel div+div i{background:var(--red);transform-origin:100% 50%}
.boss{position:absolute;top:calc(142px*var(--k));left:50%;width:calc(560px*var(--k));margin-left:calc(-280px*var(--k));text-align:center}
.boss b{font-size:calc(28px*var(--k));color:#ff8a78}
.boss div{height:calc(11px*var(--k));margin-top:calc(7px*var(--k));background:rgba(12,7,24,.72);transform:skewX(-18deg);overflow:hidden}
.boss i{display:block;height:100%;background:linear-gradient(90deg,#ff2b55,#ff7a2e);transform-origin:0 50%}

/* score, right */
.score{position:absolute;right:calc(var(--pad) + var(--exit));top:calc(22px*var(--k));text-align:right}
.score .n{font-size:calc(46px*var(--k))}
.score .c{margin-top:calc(6px*var(--k));font-size:calc(30px*var(--k));color:var(--amber);transform-origin:100% 50%}
.score .t{height:calc(4px*var(--k));width:calc(120px*var(--k));margin:calc(6px*var(--k)) 0 0 auto;background:rgba(12,7,24,.6)}
.score .t i{display:block;height:100%;background:var(--amber);transform-origin:100% 50%}
.feed{position:absolute;right:var(--pad);top:calc(128px*var(--k));text-align:right}
.feed div{margin-bottom:calc(5px*var(--k));font-weight:600;white-space:nowrap}
.feed .a{color:var(--ink)}.feed .v{color:var(--ink-3)}.feed .mine .a,.feed .mine .v{color:var(--amber)}
.feed em{font-style:normal;color:var(--hot);padding:0 .45em}
.radar{position:absolute;left:var(--pad);top:calc(24px*var(--k));width:calc(168px*var(--k));height:calc(168px*var(--k))}

/* pops by the crosshair */
.pops{position:absolute;left:calc(50% + 128px*var(--k));top:calc(50% - 118px*var(--k))}
.pops div{position:absolute;white-space:nowrap;font-weight:600;font-size:calc(21px*var(--k))}
.pops b{font-size:calc(28px*var(--k));font-weight:800;font-style:italic;color:var(--amber);margin-right:.3em}
.chain{position:absolute;left:50%;top:63%;text-align:center;white-space:nowrap}
.chain b{display:block;font-size:calc(50px*var(--k));color:var(--amber);transform:translateX(-50%)}
.toast{position:absolute;left:50%;top:71%;font-weight:600;font-size:calc(22px*var(--k));white-space:nowrap}
.toast span{display:inline-block;transform:translateX(-50%)}
.toast kbd,.keys kbd{font:600 .82em var(--ff);display:inline-block;min-width:1.7em;padding:.18em .5em;text-align:center;color:var(--night);background:var(--ink);text-shadow:none}
.toast kbd{margin-left:.5em}
.banner{position:absolute;left:0;right:0;top:25%;text-align:center}
.banner b{display:block;font-size:calc(82px*var(--k));text-shadow:var(--sh-o2)}
.banner span{display:block;margin-top:calc(12px*var(--k));font-weight:600;font-size:calc(24px*var(--k));color:var(--ink-2)}
.count{position:absolute;left:0;right:0;top:34%;text-align:center;font-size:calc(190px*var(--k));text-shadow:var(--sh-o2)}

/* you, bottom left */
.you{position:absolute;left:var(--pad);bottom:calc(30px*var(--k));width:calc(300px*var(--k))}
.you .hp{display:flex;align-items:baseline;gap:calc(10px*var(--k))}
.you .hp b{font-size:calc(66px*var(--k))}
.you .hp span{font-weight:600;color:var(--ink-2)}
.you .bar{height:calc(9px*var(--k));margin-top:calc(9px*var(--k));background:rgba(12,7,24,.62);transform:skewX(-18deg);transform-origin:0 100%}
.you .bar i{display:block;height:100%;background:var(--ink);transform-origin:0 50%}
.you.low .hp b{color:var(--red)}.you.low .bar i{background:var(--red)}
.pips{display:flex;gap:calc(5px*var(--k));margin-top:calc(9px*var(--k));transform:skewX(-18deg);transform-origin:0 100%}
.pips div{width:calc(42px*var(--k));height:calc(5px*var(--k));background:rgba(12,7,24,.62)}
.pips i{display:block;height:100%;background:var(--friend);transform-origin:0 50%}

/* gun, bottom right */
.gun{position:absolute;right:var(--pad);bottom:calc(30px*var(--k));text-align:right}
.gun .nm{font-weight:600;font-size:calc(21px*var(--k));color:var(--ink-2)}
.gun .am{font-size:calc(86px*var(--k));margin-top:calc(6px*var(--k))}
.gun .am i{font-size:.42em;font-weight:700;color:var(--ink-2);margin-left:.3em}
.gun.dry .am{color:var(--red)}
.gun .rl{height:calc(5px*var(--k));margin-top:calc(8px*var(--k));background:rgba(12,7,24,.62);transform:skewX(-18deg)}
.gun .rl i{display:block;height:100%;transform-origin:100% 50%;background:var(--ink)}
.gun .tl{display:flex;justify-content:flex-end;align-items:center;gap:calc(16px*var(--k));margin-top:calc(12px*var(--k));font-weight:600}
.orbs{display:flex;gap:calc(6px*var(--k))}
.orbs i{width:calc(15px*var(--k));height:calc(15px*var(--k));border-radius:50%;border:calc(2px*var(--k)) solid rgba(102,217,255,.75);background:rgba(12,7,24,.5)}
.orbs i.on{background:var(--friend)}
.od{position:relative;width:calc(118px*var(--k));height:calc(20px*var(--k));background:rgba(12,7,24,.62);transform:skewX(-18deg);overflow:hidden}
.od i{position:absolute;inset:0;background:#ff4fd0;transform-origin:0 50%}
.od.full i{background:#ff9be6}
.od span{position:absolute;inset:0;font-size:calc(15px*var(--k));line-height:calc(20px*var(--k));text-align:center;transform:skewX(18deg)}

/* full screens */
.scr{position:absolute;inset:0;display:none;pointer-events:auto;cursor:default;font-size:calc(21px*var(--k))}
.scr.on{display:block}
.scr button{cursor:pointer}
.scr button:focus{outline:none}
.scr button:focus-visible,.scr input:focus-visible{outline:calc(3px*var(--k)) solid var(--ink);outline-offset:calc(3px*var(--k))}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(12,7,24,.5) 0,rgba(12,7,24,0) 34%,rgba(12,7,24,.18) 52%,rgba(12,7,24,.88) 100%)}
.shade.full{background:rgba(12,7,24,.8)}
.word{position:absolute;left:calc(64px*var(--k));top:calc(54px*var(--k));font-size:calc(150px*var(--k));line-height:.76;letter-spacing:-.02em;text-shadow:0 0 calc(50px*var(--k)) rgba(12,7,24,.55)}
.word span{display:block}.word span+span{margin-left:.44em;color:var(--hot)}
.corner{position:absolute;right:calc(64px*var(--k) + var(--exit));top:calc(56px*var(--k));display:flex;gap:calc(26px*var(--k));font-weight:600;font-size:calc(24px*var(--k))}
.corner button{padding:calc(9px*var(--k)) 0;color:var(--ink)}
.corner button:hover{color:var(--hot)}
.pitch{position:absolute;left:calc(64px*var(--k));bottom:calc(338px*var(--k));width:calc(760px*var(--k));font-size:calc(26px*var(--k));line-height:1.25;color:var(--ink)}
.cards{position:absolute;left:calc(64px*var(--k));right:calc(64px*var(--k));bottom:calc(48px*var(--k));height:calc(262px*var(--k));display:flex;gap:calc(10px*var(--k))}
.card{position:relative;flex:1 1 0;min-width:0;text-align:left;overflow:hidden;background:rgba(18,11,36,.86);transform:skewX(-7deg);transition:flex-grow .28s cubic-bezier(.2,.8,.2,1),background-color .15s}
.card .in{position:absolute;inset:0;transform:skewX(7deg);padding:calc(20px*var(--k)) calc(30px*var(--k))}
.card svg{position:absolute;right:calc(-26px*var(--k));top:calc(-22px*var(--k));width:calc(212px*var(--k));height:calc(212px*var(--k));color:var(--c);opacity:.85}
.card b{position:absolute;left:calc(30px*var(--k));bottom:calc(52px*var(--k));font-size:calc(38px*var(--k));line-height:.9;max-width:calc(200px*var(--k))}
.card span{position:absolute;left:calc(27px*var(--k));bottom:calc(20px*var(--k));font-weight:600;color:var(--ink-2);white-space:nowrap}
.card.sel{flex-grow:1.45;background:var(--c)}
.card.sel svg{color:rgba(12,7,24,.5)}
.card.sel b,.card.sel span{color:var(--night);text-shadow:none}
.mid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(calc(1080px*var(--k)),94vw)}
.mid h2{font-weight:800;font-style:italic;font-size:calc(76px*var(--k));line-height:.9}
.mid h2+p{margin-top:calc(10px*var(--k));font-size:calc(24px*var(--k));color:var(--ink-2)}
.perks{display:flex;gap:calc(14px*var(--k));margin-top:calc(30px*var(--k));height:calc(290px*var(--k))}
.perk{position:relative;flex:1;text-align:left;background:#1b1136;transform:skewX(-7deg);transition:background-color .12s,transform .16s}
.perk .in{position:absolute;inset:0;transform:skewX(7deg);padding:calc(24px*var(--k)) calc(34px*var(--k))}
.perk svg{width:calc(86px*var(--k));height:calc(86px*var(--k));color:var(--rift)}
.perk b{display:block;margin-top:calc(28px*var(--k));font-size:calc(38px*var(--k))}
.perk span{display:block;margin-top:calc(12px*var(--k));font-size:calc(23px*var(--k));color:var(--ink-2)}
.perk kbd{position:absolute;right:calc(26px*var(--k));top:calc(22px*var(--k));font:800 italic calc(40px*var(--k))/1 var(--ff);color:rgba(214,196,255,.4)}
.perk:hover,.perk.sel{background:var(--rift);transform:skewX(-7deg) translateY(calc(-8px*var(--k)))}
.perk:hover *,.perk.sel *{color:var(--night);text-shadow:none}
.big{font-size:calc(128px*var(--k))!important;color:var(--accent)}
.stats{display:grid;grid-template-columns:repeat(6,auto);justify-content:space-between;margin:calc(38px*var(--k)) 0 calc(40px*var(--k))}
.stats b{display:block;font-size:calc(46px*var(--k))}
.stats span{color:var(--ink-2);font-weight:600}
.go{display:flex;gap:calc(14px*var(--k));flex-wrap:wrap;margin-top:calc(28px*var(--k))}
.go button{padding:calc(15px*var(--k)) calc(38px*var(--k));font-weight:700;font-style:italic;font-size:calc(28px*var(--k));background:#2a1b52;transform:skewX(-7deg);transition:background-color .12s}
.go button:hover,.go button.sel{background:#4a3190}
.go button.main{background:var(--hot);color:var(--night);text-shadow:none}
.go button.main:hover,.go button.main.sel{background:#ff8a62}
.set{display:grid;grid-template-columns:1fr 1fr;gap:calc(14px*var(--k)) calc(70px*var(--k));margin-top:calc(28px*var(--k))}
.row{display:flex;align-items:center;justify-content:space-between;gap:calc(18px*var(--k));min-height:calc(48px*var(--k));font-weight:600}
.row>span:first-child{flex:none}
.seg{display:flex}
.seg button{padding:calc(9px*var(--k)) calc(15px*var(--k));background:#22163f;color:var(--ink-2);font-weight:600}
.seg button.on{background:var(--ink);color:var(--night);text-shadow:none}
.row input{width:calc(190px*var(--k));height:calc(28px*var(--k));accent-color:var(--hot)}
.row output{width:calc(48px*var(--k));text-align:right}
.keys{display:flex;flex-wrap:wrap;gap:calc(9px*var(--k)) calc(24px*var(--k));margin-top:calc(26px*var(--k));color:var(--ink-2)}
.keys kbd{margin-right:.45em}
@media (hover:none){.keys{display:none}}
[data-embed] .ow-hud{--exit:52px}
/* thumbs own the bottom corners, so your health goes up and the gun to the middle */
[data-touch] .ow-hud{--exit:calc(116px + env(safe-area-inset-right))}
[data-touch] .corner{--exit:64px}
[data-touch] .you{bottom:auto;top:calc(34px*var(--k));left:calc(var(--pad) + 190px*var(--k));width:calc(230px*var(--k))}
[data-touch] .gun{right:auto;left:50%;transform:translateX(-50%);bottom:calc(16px*var(--k));text-align:center}
[data-touch] .gun .tl{justify-content:center}
[data-touch] .gun .nm,[data-touch] .gun .orbs{display:none}
[data-touch] .od span{font-size:0}
@media (max-aspect-ratio:1/1){
  [data-touch] .top{top:calc(230px*var(--k))}
  [data-touch] .gun{left:var(--pad);transform:none;bottom:calc(210px + env(safe-area-inset-bottom));text-align:left}
  [data-touch] .gun .tl{justify-content:flex-start}
  .card svg{width:calc(150px*var(--k));height:calc(150px*var(--k))}
}
[data-touch] .feed{top:calc(150px*var(--k))}
@media (prefers-reduced-motion:reduce){.card,.perk,.go button{transition:none}}
@media (max-aspect-ratio:1/1){
  .cards{flex-wrap:wrap;height:auto}.card{flex:1 1 40%;height:calc(190px*var(--k))}.pitch{bottom:calc(660px*var(--k));width:auto;right:calc(64px*var(--k))}
  .stats{grid-template-columns:repeat(3,auto);gap:calc(20px*var(--k))}.set{grid-template-columns:1fr}.perks{flex-direction:column;height:auto}.perk{min-height:calc(150px*var(--k))}
}
`;

let node = null;
export function installStyles() {
  if (node) return;
  node = document.createElement('style');
  node.dataset.ow = 'hud';
  node.textContent = CSS;
  document.head.appendChild(node);
}
export function removeStyles() {
  node?.remove();
  node = null;
}
