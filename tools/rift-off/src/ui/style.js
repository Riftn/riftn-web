import text from './fonts/oswald-latin-400-normal.woff2?inline';
import strong from './fonts/oswald-latin-600-normal.woff2?inline';
import stencil from './fonts/stardos-stencil-latin-700-normal.woff2?inline';

/**
 * The whole on-screen look: things painted, taped and scratched by somebody who
 * lives here. Stencil letters for names and numbers, a narrow plain face for
 * words you read. Everything scales with --k (screen height), nothing uses blur
 * filters, and only transform and opacity move while you play.
 */
const face = (name, w, src) => `@font-face{font-family:${name};font-weight:${w};font-display:block;src:url(${src}) format('woff2')}`;

/** Torn at both ends, like a strip of tape. */
const TORN = 'polygon(0 8%,1.2% 0,2.2% 14%,3.4% 0,98% 0,99.2% 12%,98.4% 26%,100% 40%,98.8% 58%,99.8% 74%,98.6% 88%,99.4% 100%,2.4% 100%,1.2% 90%,2% 72%,.4% 56%,1.6% 38%,.2% 24%)';

const CSS = `
${face('Field', 400, text)}${face('Field', 600, strong)}${face('Stencil', 700, stencil)}
.ow-hud{--k:1;--u:calc(4px*var(--k));--pad:max(calc(36px*var(--k)),env(safe-area-inset-left));--exit:0px;
  --ff:Field,'Arial Narrow',sans-serif;--fd:Stencil,Field,serif;
  --ink:#f1ead8;--ink-2:#cbc2a9;--ink-3:#968f7b;--night:#12150e;--moss:#26301a;--tape:#d8cba6;
  --hot:#d8672f;--amber:#e8b04a;--good:#a5c25c;--red:#d2402a;--enemy:#e2603f;--friend:#b9cfa0;
  --hair:rgba(241,234,216,.3);--hair-2:rgba(241,234,216,.14);--accent:var(--amber);
  --sh-hard:0 1px 2px rgba(8,10,5,.9),0 0 calc(8px*var(--k)) rgba(8,10,5,.65);--sh-o1:var(--sh-hard);--sh-o2:0 2px 4px rgba(8,10,5,.85),0 0 calc(26px*var(--k)) rgba(8,10,5,.6);
  position:absolute;inset:0;overflow:hidden;pointer-events:none;user-select:none;-webkit-user-select:none;
  font:400 calc(18px*var(--k))/1.3 var(--ff);color:var(--ink);text-shadow:var(--sh-hard);font-variant-numeric:tabular-nums}
:where(.ow-hud) *{box-sizing:border-box;margin:0}
:where(.ow-hud) :where(button,input){font:inherit;color:inherit;text-shadow:inherit;letter-spacing:inherit;border:0;background:none}
.ow-layer{position:absolute;inset:0}
.hv{font-family:var(--fd);font-weight:700;line-height:.95}

/* aim */
.ow-cross,.ow-hit,.ow-dmg,.ow-eye{position:absolute;left:50%;top:50%;width:0;height:0}
.ow-blade{position:absolute;left:calc(-1px*var(--k));top:calc(-8px*var(--k));width:calc(2px*var(--k));height:calc(8px*var(--k));transform-origin:50% 100%;background:var(--ink);box-shadow:0 0 0 1px rgba(8,10,5,.5)}
.ow-dot{position:absolute;left:calc(-1.5px*var(--k));top:calc(-1.5px*var(--k));width:calc(3px*var(--k));height:calc(3px*var(--k));border-radius:50%;background:var(--ink);box-shadow:0 0 0 1px rgba(8,10,5,.5)}
.ow-hit svg{position:absolute;overflow:visible;width:calc(56px*var(--k));height:calc(56px*var(--k));left:calc(-28px*var(--k));top:calc(-28px*var(--k))}
.ow-dmg svg,.ow-eye svg{position:absolute;overflow:visible;width:calc(420px*var(--k));height:calc(420px*var(--k));left:calc(-210px*var(--k));top:calc(-210px*var(--k))}
.scope{position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 39vh,rgba(8,10,5,.6) 39.6vh,#070905 42vh)}
.scope svg{position:absolute;left:50%;top:50%;width:84vh;height:84vh;transform:translate(-50%,-50%)}

/* in the world */
.ow-mk{position:absolute;left:0;top:0;text-align:center}
.ow-mk-glyph{position:relative;width:calc(26px*var(--k));height:calc(26px*var(--k));margin:0 auto}
.ow-mk-glyph svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ow-mk-dist{font-weight:600;font-size:calc(16px*var(--k))}
.ow-dn{position:absolute;left:0;top:0;font-weight:600;font-size:calc(20px*var(--k));white-space:nowrap}
.ow-dn.hs{color:var(--amber);font-size:calc(26px*var(--k))}
.ow-dn.kill{color:var(--hot);font-size:calc(29px*var(--k))}

/* hurt */
.hurt,.flash,.speed{position:absolute;inset:0;opacity:0}
.hurt{background:radial-gradient(ellipse at 50% 50%,transparent 40%,rgba(120,20,8,.2) 74%,rgba(80,10,4,.62) 100%)}
.speed{background:radial-gradient(ellipse at 50% 50%,transparent 52%,rgba(8,10,5,.42) 100%)}
.grass{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at 50% 42%,transparent 38%,rgba(14,22,6,.34) 78%,rgba(8,14,3,.72) 100%)}

/* top centre */
.top{position:absolute;top:calc(20px*var(--k));left:50%;transform:translateX(-50%);width:calc(440px*var(--k));text-align:center}
.top .l{font-weight:600;color:var(--ink-2)}
.top .v{font-size:calc(56px*var(--k));margin:calc(2px*var(--k)) 0}
.top .s{color:var(--ink-2)}
.top.warn .v{color:var(--red)}
.top .track{height:calc(3px*var(--k));margin:calc(8px*var(--k)) auto 0;width:58%;background:rgba(8,10,5,.5)}
.top .track i{display:block;height:100%;background:var(--ink);transform-origin:0 50%}
.duel{display:flex;align-items:center;justify-content:center;gap:calc(12px*var(--k));margin:calc(6px*var(--k)) 0}
.duel b{width:calc(58px*var(--k));font-size:calc(38px*var(--k))}
.duel div{flex:1;height:calc(5px*var(--k));background:rgba(8,10,5,.55)}
.duel div i{display:block;height:100%;background:var(--good);transform-origin:0 50%}
.duel div+div i{background:var(--red);transform-origin:100% 50%}
.boss{position:absolute;top:calc(150px*var(--k));left:50%;width:calc(560px*var(--k));margin-left:calc(-280px*var(--k));text-align:center}
.boss b{font-size:calc(30px*var(--k))}
.boss div{height:calc(5px*var(--k));margin-top:calc(7px*var(--k));background:rgba(8,10,5,.6);overflow:hidden}
.boss i{display:block;height:100%;background:var(--red);transform-origin:0 50%}

/* what they know about you */
.watch{position:absolute;left:50%;bottom:calc(34px*var(--k));transform:translateX(-50%);text-align:center;white-space:nowrap}
.watch b{display:block;font-weight:400;font-size:calc(22px*var(--k))}
.watch i{display:block;font-style:normal;color:var(--good);font-weight:600;font-size:calc(17px*var(--k))}
.watch.wary b{color:var(--amber)}.watch.hunt b{color:var(--red);font-weight:600}

/* score, right */
.score{position:absolute;right:calc(var(--pad) + var(--exit));top:calc(22px*var(--k));text-align:right}
.score .n{font-size:calc(38px*var(--k))}
.score .c{margin-top:calc(4px*var(--k));font-size:calc(26px*var(--k));color:var(--amber);transform-origin:100% 50%}
.score .t{height:calc(3px*var(--k));width:calc(110px*var(--k));margin:calc(6px*var(--k)) 0 0 auto;background:rgba(8,10,5,.5)}
.score .t i{display:block;height:100%;background:var(--amber);transform-origin:100% 50%}
.feed{position:absolute;right:var(--pad);top:calc(128px*var(--k));text-align:right}
.feed div{margin-bottom:calc(4px*var(--k));white-space:nowrap}
.feed .a{color:var(--ink)}.feed .v{color:var(--ink-3)}.feed .mine .a,.feed .mine .v{color:var(--amber)}
.feed em{font-style:normal;color:var(--ink-3);padding:0 .45em}
.radar{position:absolute;left:var(--pad);top:calc(24px*var(--k));width:calc(168px*var(--k));height:calc(168px*var(--k))}

/* pops by the crosshair */
.pops{position:absolute;left:calc(50% + 128px*var(--k));top:calc(50% - 118px*var(--k))}
.pops div{position:absolute;white-space:nowrap;font-size:calc(20px*var(--k))}
.pops b{font-size:calc(23px*var(--k));font-weight:600;color:var(--amber);margin-right:.4em}
.chain{position:absolute;left:50%;top:63%;text-align:center;white-space:nowrap}
.chain b{display:block;font-size:calc(40px*var(--k));color:var(--ink);transform:translateX(-50%)}
.toast{position:absolute;left:50%;top:72%;font-size:calc(21px*var(--k));white-space:nowrap}
.toast span{display:inline-block;transform:translateX(-50%)}
.toast kbd,.keys kbd{font:600 .82em var(--ff);display:inline-block;min-width:1.7em;padding:.14em .5em;text-align:center;color:var(--night);background:var(--tape);text-shadow:none}
.toast kbd{margin-left:.5em}
.banner{position:absolute;left:0;right:0;top:24%;text-align:center}
.banner b{display:block;font-size:calc(84px*var(--k));text-shadow:var(--sh-o2)}
.banner span{display:block;margin-top:calc(8px*var(--k));font-size:calc(24px*var(--k));color:var(--ink)}
.count{position:absolute;left:0;right:0;top:34%;text-align:center;font-size:calc(170px*var(--k));text-shadow:var(--sh-o2)}

/* you, bottom left */
.you{position:absolute;left:var(--pad);bottom:calc(32px*var(--k));width:calc(260px*var(--k))}
.you .hp{display:flex;align-items:baseline;gap:calc(9px*var(--k))}
.you .hp b{font-size:calc(34px*var(--k))}
.you .hp span{color:var(--ink-2)}
.you .bar{height:calc(6px*var(--k));margin-top:calc(6px*var(--k));background:rgba(8,10,5,.5)}
.you .bar i{display:block;height:100%;background:var(--ink);transform-origin:0 50%}
.you.low .hp b{color:var(--red)}.you.low .bar i{background:var(--red)}
.pips{display:flex;gap:calc(5px*var(--k));margin-top:calc(7px*var(--k))}
.pips div{width:calc(32px*var(--k));height:calc(3px*var(--k));background:rgba(8,10,5,.5)}
.pips i{display:block;height:100%;background:var(--ink-2);transform-origin:0 50%}

/* gun, bottom right */
.gun{position:absolute;right:var(--pad);bottom:calc(32px*var(--k));text-align:right}
.gun .nm{color:var(--ink-2)}
.gun .am{font-size:calc(58px*var(--k))}
.gun .am i{font:400 .42em var(--ff);color:var(--ink-2);margin-left:.4em}
.gun .am i:not(:empty)::before{content:'/ '}
.gun .am i.w::before{content:''}
.gun.dry .am span{color:var(--red)}
.gun .rl{height:calc(3px*var(--k));margin-top:calc(5px*var(--k));background:rgba(8,10,5,.5)}
.gun .rl i{display:block;height:100%;transform-origin:100% 50%;background:var(--ink)}
.gun .tl{display:flex;justify-content:flex-end;align-items:center;gap:calc(16px*var(--k));margin-top:calc(11px*var(--k))}
.orbs{display:flex;gap:calc(7px*var(--k))}
.orbs i{width:calc(8px*var(--k));height:calc(20px*var(--k));border:calc(1.5px*var(--k)) solid var(--ink-2);background:rgba(8,10,5,.4);transform:rotate(16deg)}
.orbs i.on{background:var(--hot);border-color:var(--ink)}
.od{position:relative;width:calc(116px*var(--k));height:calc(19px*var(--k));background:rgba(8,10,5,.5);overflow:hidden}
.od i{position:absolute;inset:0;background:#8e2a1a;transform-origin:0 50%}
.od.full i{background:var(--red)}
.od span{position:absolute;inset:0;font:600 calc(14px*var(--k))/calc(19px*var(--k)) var(--ff);text-align:center}

/* full screens */
.scr{position:absolute;inset:0;display:none;pointer-events:auto;cursor:default;font-size:calc(21px*var(--k))}
.scr.on{display:block}
.scr button{cursor:pointer}
.scr button:focus{outline:none}
.scr button:focus-visible,.scr input:focus-visible{outline:calc(2px*var(--k)) solid var(--ink);outline-offset:calc(4px*var(--k))}
.shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(12,16,7,.82) 0,rgba(12,16,7,.56) 34%,rgba(12,16,7,0) 66%)}
.shade.full{background:rgba(14,18,9,.86)}
.word{position:absolute;left:calc(64px*var(--k));top:calc(46px*var(--k));font-size:calc(148px*var(--k));line-height:.86;letter-spacing:-.01em;text-shadow:0 0 calc(40px*var(--k)) rgba(12,16,7,.5)}
.word .orig{display:block;width:calc(150px*var(--k));margin:0 0 calc(30px*var(--k)) calc(4px*var(--k))}
.word small{display:block;font:400 calc(28px*var(--k))/1.2 var(--ff);letter-spacing:0;color:var(--ink-2);margin:calc(12px*var(--k)) 0 0 calc(6px*var(--k))}
.corner{position:absolute;right:calc(64px*var(--k) + var(--exit));top:calc(52px*var(--k));display:flex;gap:calc(28px*var(--k));font-size:calc(23px*var(--k))}
.corner button{padding:calc(9px*var(--k)) 0;color:var(--ink)}
.corner button:hover{color:var(--amber)}
.cards{position:absolute;left:calc(64px*var(--k));bottom:calc(46px*var(--k));width:calc(560px*var(--k));display:flex;flex-direction:column;gap:calc(4px*var(--k))}
.card{position:relative;display:block;width:100%;text-align:left;padding:calc(8px*var(--k)) calc(24px*var(--k));transition:padding-left .18s}
.card::before{content:'';position:absolute;inset:0;background:var(--tape);clip-path:${TORN};transform:scaleX(0);transform-origin:0 50%;transition:transform .2s cubic-bezier(.2,.8,.2,1)}
.card .in{position:relative;display:flex;align-items:baseline;gap:calc(18px*var(--k))}
.card b{font-size:calc(41px*var(--k));line-height:1.08;white-space:nowrap}
.card span{color:var(--ink-2);white-space:nowrap;font-size:calc(19px*var(--k))}
.card.sel{padding-left:calc(34px*var(--k))}
.card.sel::before{transform:none}
.card.sel b,.card.sel span{color:var(--night);text-shadow:none}
.pitch{position:absolute;left:calc(690px*var(--k));bottom:calc(54px*var(--k));width:min(calc(470px*var(--k)),calc(100vw - 760px*var(--k)));font-size:calc(24px*var(--k));line-height:1.42;color:var(--ink);text-shadow:var(--sh-o2)}
.mid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(calc(1080px*var(--k)),92vw)}
.mid h2{font:700 calc(74px*var(--k))/.95 var(--fd)}
.mid h2+p{margin-top:calc(10px*var(--k));font-size:calc(24px*var(--k));color:var(--ink-2)}
.perks{display:flex;gap:calc(22px*var(--k));margin-top:calc(34px*var(--k));height:calc(290px*var(--k))}
.perk{position:relative;flex:1;text-align:left;background:#39402a;transition:background-color .12s,transform .16s}
.perk:nth-child(1){transform:rotate(-1.1deg)}.perk:nth-child(2){transform:rotate(.7deg)}.perk:nth-child(3){transform:rotate(-.5deg)}
.perk::before{content:'';position:absolute;left:50%;top:calc(-12px*var(--k));width:calc(120px*var(--k));height:calc(26px*var(--k));margin-left:calc(-60px*var(--k));background:var(--tape);opacity:.9;clip-path:${TORN}}
.perk .in{position:absolute;inset:0;padding:calc(32px*var(--k)) calc(30px*var(--k))}
.perk svg{width:calc(72px*var(--k));height:calc(72px*var(--k));color:var(--ink-2)}
.perk b{display:block;margin-top:calc(34px*var(--k));font-size:calc(38px*var(--k))}
.perk span{display:block;margin-top:calc(8px*var(--k));font-size:calc(22px*var(--k));color:var(--ink-2)}
.perk kbd{position:absolute;right:calc(26px*var(--k));top:calc(28px*var(--k));font:700 calc(40px*var(--k))/1 var(--fd);color:var(--ink-3)}
.perk:hover,.perk.sel{background:#cdbf98;transform:translateY(calc(-8px*var(--k)))}
.perk:hover *,.perk.sel *{color:var(--night);text-shadow:none}
.big{margin-top:calc(18px*var(--k));font-size:calc(124px*var(--k))!important;color:var(--ink)}
.stats{display:grid;grid-template-columns:repeat(6,auto);justify-content:space-between;margin:calc(38px*var(--k)) 0 calc(40px*var(--k))}
.stats b{display:block;font-size:calc(42px*var(--k))}
.stats span{color:var(--ink-2)}
.rank{margin-bottom:calc(28px*var(--k))}
.rank:empty{display:none}
.rank .you,.rank .score{position:static;width:auto!important}
.rank .score{color:var(--tape)}
.rank .arcade-board,.rank li{font-size:max(14px,calc(21px*var(--k)))}
@media (min-aspect-ratio:1/1){
  .mid:has(.arcade-board){display:grid;grid-template-columns:1fr max(258px,38%);column-gap:calc(40px*var(--k))}
  .mid:has(.arcade-board)>*{grid-column:1}
  .mid:has(.arcade-board) .big{white-space:nowrap;font-size:calc(104px*var(--k))!important}
  .mid>.arcade-board{grid-column:2;grid-row:1/span 4;align-self:center;margin:0}
  .mid:has(.arcade-board)>.go{grid-column:1/-1}
  .mid:has(.arcade-board) .stats{grid-template-columns:repeat(3,auto);gap:calc(16px*var(--k)) calc(20px*var(--k))}
}
.go{display:flex;gap:calc(16px*var(--k));flex-wrap:wrap;margin-top:calc(28px*var(--k))}
.go button{position:relative;padding:calc(13px*var(--k)) calc(38px*var(--k));font:700 calc(27px*var(--k))/1.2 var(--fd);background:#434b31;clip-path:${TORN};transition:background-color .12s}
.go button:hover,.go button.sel{background:#5d6845}
.go button.main{background:var(--tape);color:var(--night);text-shadow:none}
.go button.main:hover,.go button.main.sel{background:#f3e7c4}
.set{display:grid;grid-template-columns:1fr 1fr;gap:calc(14px*var(--k)) calc(70px*var(--k));margin-top:calc(28px*var(--k))}
.row{display:flex;align-items:center;justify-content:space-between;gap:calc(18px*var(--k));min-height:calc(48px*var(--k))}
.row>span:first-child{flex:none}
.seg{display:flex}
.seg button{padding:calc(8px*var(--k)) calc(15px*var(--k));background:#2c331f;color:var(--ink-2)}
.seg button.on{background:var(--tape);color:var(--night);text-shadow:none;font-weight:600}
.row input{width:calc(190px*var(--k));height:calc(28px*var(--k));accent-color:var(--tape)}
.row output{width:calc(48px*var(--k));text-align:right}
.keys{display:flex;flex-wrap:wrap;gap:calc(9px*var(--k)) calc(24px*var(--k));margin-top:calc(26px*var(--k));color:var(--ink-2)}
.keys kbd{margin-right:.45em}
@media (hover:none){.keys{display:none}}
[data-embed] .ow-hud{--exit:52px}
/* thumbs own the bottom corners, so your health goes up and the gun to the middle */
[data-touch] .ow-hud{--exit:calc(116px + env(safe-area-inset-right))}
[data-touch] .corner{--exit:64px}
[data-touch] .you{bottom:auto;top:calc(34px*var(--k));left:calc(var(--pad) + 190px*var(--k));width:calc(210px*var(--k))}
[data-touch] .gun{right:auto;left:50%;transform:translateX(-50%);bottom:calc(16px*var(--k));text-align:center}
[data-touch] .gun .tl{justify-content:center}
[data-touch] .gun .nm,[data-touch] .gun .orbs{display:none}
[data-touch] .od span{font-size:0}
[data-touch] .watch{bottom:calc(128px*var(--k))}
[data-touch] .feed{top:calc(150px*var(--k))}
@media (max-height:500px){.count{top:44%}}
@media (max-aspect-ratio:1/1){
  .shade{background:linear-gradient(180deg,rgba(12,16,7,.5) 0,rgba(12,16,7,.1) 34%,rgba(12,16,7,.88) 74%)}
  .cards{width:auto;right:calc(64px*var(--k))}
  .pitch{left:calc(70px*var(--k));right:calc(64px*var(--k));width:auto;bottom:calc(500px*var(--k))}
  .stats{grid-template-columns:repeat(3,auto);gap:calc(20px*var(--k))}.set{grid-template-columns:1fr}
  .perks{flex-direction:column;height:auto}.perk{min-height:calc(180px*var(--k))}
  .perk svg{position:absolute;right:calc(90px*var(--k));top:calc(40px*var(--k))}.perk b{margin-top:0}
  [data-touch] .top{top:calc(230px*var(--k))}
  .corner{top:calc(176px*var(--k));right:calc(64px*var(--k))}
  [data-touch] .watch{left:var(--pad);transform:none;text-align:left;bottom:calc(300px + env(safe-area-inset-bottom))}
  [data-touch] .gun{left:var(--pad);transform:none;bottom:calc(210px + env(safe-area-inset-bottom));text-align:left}
  [data-touch] .gun .tl{justify-content:flex-start}
}
@media (prefers-reduced-motion:reduce){.card,.card::before,.perk,.go button{transition:none}}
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
