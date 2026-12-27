/**
 * Styling for the multiplayer overlays. Reuses the HUD's own design tokens
 * (`--k` scale, ink levels, amber / enemy / friend accents, the two font
 * stacks) so nothing here reads as a second visual language.
 */
const CSS = `
.ow-net { position:absolute; inset:0; pointer-events:none; z-index:4;
  font-family: var(--ff); color: var(--ink); }
.ow-net * { box-sizing:border-box; }

/* ---- name over a rival's head ---- */
.ow-net-tag { position:absolute; left:0; top:0; white-space:nowrap;
  font-size: calc(17px * var(--k)); font-weight:600;
  color: var(--enemy); text-shadow: var(--sh-o1);
  padding-bottom: calc(6px * var(--k)); will-change: transform; }
.ow-net-tag::after { content:''; position:absolute; left:50%; bottom:0;
  width:0; height:0; transform:translateX(-50%);
  border-left: calc(4px * var(--k)) solid transparent;
  border-right: calc(4px * var(--k)) solid transparent;
  border-top: calc(5px * var(--k)) solid var(--enemy);
  filter: drop-shadow(0 1px 1px rgba(0,0,0,.9)); }

/* ---- live standings, under the radar ---- */
.ow-net-mini { position:absolute; left: var(--pad);
  top: calc(var(--pad) + 210px * var(--k));
  width: calc(230px * var(--k)); display:flex; flex-direction:column;
  gap: calc(2px * var(--k)); }
.ow-net-mini-row { display:flex; align-items:center; gap: calc(6px * var(--k));
  padding: calc(3px * var(--k)) calc(7px * var(--k));
  font-size: calc(16px * var(--k));
  background: linear-gradient(to right, rgba(12,7,24,.5), rgba(12,7,24,.12));
  border-left: calc(2px * var(--k)) solid var(--hair); text-shadow: var(--sh-hard); }
.ow-net-mini-row.me { border-left-color: var(--amber); color: var(--amber); }
.ow-net-mini-row .n { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ow-net-mini-row .r { color: var(--ink-2); width: calc(12px * var(--k)); }
.ow-net-mini-row .k { font-family: var(--fd); font-style:italic; font-size: calc(20px * var(--k));
  font-variant-numeric: tabular-nums; }
.ow-net-room { margin-top: calc(4px * var(--k)); font-size: calc(13px * var(--k)); color: var(--ink-2); text-shadow: var(--sh-hard); }

.ow-net-note { margin-top: calc(3px * var(--k)); font-size: calc(16px * var(--k)); color: var(--friend); text-shadow: var(--sh-hard); opacity:0; }

/* ---- eliminated ---- */
.ow-net-death { position:absolute; left:50%; top:62%; transform:translateX(-50%);
  text-align:center; }
.ow-net-death .t { font-family: var(--fd); font-style:italic; font-weight:800;
  font-size: calc(57px * var(--k)); color: var(--red);
  text-shadow: var(--sh-o2); }
.ow-net-death .s { margin-top: calc(4px * var(--k)); font-size: calc(20px * var(--k)); color: var(--ink); text-shadow: var(--sh-o1); }
.ow-net-death .s b { color: var(--enemy); font-weight:800; }
.ow-net-death .c { margin-top: calc(14px * var(--k)); font-size: calc(17px * var(--k)); color: var(--ink-2); text-shadow: var(--sh-o1); }
.ow-net-death .bar { margin: calc(8px * var(--k)) auto 0; width: calc(200px * var(--k));
  height: calc(2px * var(--k)); background: var(--hair); overflow:hidden; }
.ow-net-death .bar i { display:block; height:100%; width:100%; background: var(--amber);
  transform-origin:left center; }
.ow-net-vignette { position:absolute; inset:0;
  background: radial-gradient(ellipse at center, rgba(40,4,2,0) 35%, rgba(40,4,2,.72) 100%); }

/* ---- status (joining / lost) ---- */
.ow-net-status { position:absolute; inset:0; display:flex; flex-direction:column;
  align-items:center; justify-content:center; background: rgba(12,7,24,.55); }
.ow-net-status.hard { background: rgba(12,7,24,.86); }
.ow-net-status .t { font-family: var(--fd); font-style:italic; font-weight:800;
  font-size: calc(48px * var(--k)); text-shadow: var(--sh-o2); }
.ow-net-status .s { margin-top: calc(6px * var(--k)); font-size: calc(18px * var(--k)); color: var(--ink-2); text-shadow: var(--sh-o1); }

/* ---- scoreboard ---- */
.ow-net-board { position:absolute; inset:0; display:flex; align-items:center;
  justify-content:center; background: rgba(12,7,24,.42); }
.ow-net-board.final { background: rgba(12,7,24,.78); }
.ow-net-card { width: min(calc(620px * var(--k)), 92vw); max-height: 86vh;
  padding: calc(22px * var(--k)) calc(26px * var(--k));
  background: linear-gradient(to bottom, rgba(12,7,24,.94), rgba(12,7,24,.9));
  border-top: calc(2px * var(--k)) solid var(--amber);
  box-shadow: 0 calc(18px * var(--k)) calc(60px * var(--k)) rgba(0,0,0,.6),
    inset 0 0 0 1px var(--hair-2); }
.ow-net-card h2 { font-family: var(--fd); font-style:italic; font-weight:800;
  font-size: calc(43px * var(--k)); line-height:1; }
.ow-net-card .sub { margin-top: calc(5px * var(--k)); font-size: calc(16px * var(--k)); color: var(--ink-2); }
.ow-net-podium { display:flex; align-items:flex-end; justify-content:center;
  gap: calc(10px * var(--k)); margin: calc(18px * var(--k)) 0 calc(6px * var(--k)); }
.ow-net-podium div { flex:1; text-align:center; padding: calc(8px * var(--k));
  background: rgba(255,255,255,.045); border-bottom: calc(2px * var(--k)) solid var(--hair);
  overflow:hidden; }
.ow-net-podium .p1 { padding-top: calc(22px * var(--k)); border-bottom-color: var(--amber);
  background: linear-gradient(to top, rgba(255,192,61,.16), rgba(255,192,61,.03)); }
.ow-net-podium .p2 { padding-top: calc(14px * var(--k)); }
.ow-net-podium .pl { font-family: var(--fd); font-style:italic; font-size: calc(31px * var(--k));
  color: var(--ink-2); }
.ow-net-podium .p1 .pl { color: var(--amber); }
.ow-net-podium .pn { font-size: calc(18px * var(--k)); font-weight:600;
  overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ow-net-podium .pk { font-size: calc(15px * var(--k)); color: var(--ink-2); }
.ow-net-table { margin-top: calc(14px * var(--k)); display:flex; flex-direction:column;
  gap: calc(2px * var(--k)); }
.ow-net-tr { display:flex; align-items:center; gap: calc(10px * var(--k));
  padding: calc(6px * var(--k)) calc(10px * var(--k));
  font-size: calc(18px * var(--k)); background: rgba(255,255,255,.035); }
.ow-net-tr.head { background:none; font-size: calc(14px * var(--k));
  color: var(--ink-3); padding-bottom: calc(2px * var(--k)); }
.ow-net-tr.me { background: rgba(255,192,61,.13); color: var(--amber); }
.ow-net-tr .r { width: calc(20px * var(--k)); color: var(--ink-2); }
.ow-net-tr .n { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:600; }
.ow-net-tr .v { width: calc(52px * var(--k)); text-align:right;
  font-variant-numeric: tabular-nums; }
.ow-net-foot { margin-top: calc(14px * var(--k)); font-size: calc(16px * var(--k)); color: var(--ink-2); text-align:center; }

@media (max-width: 720px), (max-height: 480px) {
  .ow-net-mini { top: calc(var(--pad) + 196px * var(--k)); }
}
`;

let node = null;
export function installNetStyles() {
  if (node) return;
  node = document.createElement('style');
  node.dataset.ow = 'net';
  node.textContent = CSS;
  document.head.appendChild(node);
}
