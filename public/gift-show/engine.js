/**
 * Gift shows: the animation a tip gift plays over a live.
 *
 * One drawing routine for web and app. Every gift is drawn on a 2D canvas from
 * the time since it started, so the same code draws the same frame anywhere.
 * On a phone the small gifts fill the bottom half of the picture and fade out
 * towards the top; on a wide player they play big in the middle. The four
 * biggest take the whole screen.
 *
 * Sizes are written for a 390 wide phone and scaled to the canvas.
 */
let W=390,H=844,B=563,x=null,NAME='',TARGET={x:34,y:40},PADX=0,BOXED=false;
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),u=(t,a,b)=>cl((t-a)/(b-a));
const out=p=>1-Math.pow(1-cl(p),3),inn=p=>cl(p)**3,io=p=>{p=cl(p);return p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2};
const back=(p,c1=1.7)=>{p=cl(p);return 1+(c1+1)*Math.pow(p-1,3)+c1*Math.pow(p-1,2)};
const bounce=p=>{p=cl(p);const n=7.5625,d=2.75;return p<1/d?n*p*p:p<2/d?n*(p-=1.5/d)*p+.75:p<2.5/d?n*(p-=2.25/d)*p+.9375:n*(p-=2.625/d)*p+.984375};
const rnd=(i,s)=>{const v=Math.sin(i*12.9898+s*78.233)*43758.5453;return v-Math.floor(v)};
const lerp=(a,b,p)=>a+(b-a)*p,fd=(t,a,b,f=.35)=>cl(Math.min(u(t,a,a+f),1-u(t,b-f,b)));
const svg=(w,h,body)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w*3}" height="${h*3}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const flower=(p1,p2,ctr,n=6)=>{let s=`<defs><radialGradient id="p" cx=".5" cy=".9" r=".9"><stop offset="0" stop-color="${p2}"/><stop offset="1" stop-color="${p1}"/></radialGradient><radialGradient id="c"><stop offset="0" stop-color="#fff6c8"/><stop offset="1" stop-color="${ctr}"/></radialGradient></defs>`;
 for(let i=0;i<n;i++)s+=`<ellipse cx="50" cy="25" rx="15" ry="25" fill="url(#p)" stroke="rgba(0,0,0,.12)" stroke-width=".8" transform="rotate(${i*360/n} 50 50)"/>`;
 for(let i=0;i<n;i++)s+=`<ellipse cx="50" cy="33" rx="5" ry="13" fill="rgba(255,255,255,.28)" transform="rotate(${i*360/n} 50 50)"/>`;return s+`<circle cx="50" cy="50" r="11" fill="url(#c)"/><circle cx="47" cy="47" r="3.5" fill="rgba(255,255,255,.7)"/>`};
const truffle=(a,b,dr)=>`<defs><radialGradient id="g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><ellipse cx="50" cy="90" rx="34" ry="6" fill="rgba(0,0,0,.25)"/><path d="M12 62 Q50 84 88 62 L80 82 Q50 96 20 82Z" fill="#c9973a"/><circle cx="50" cy="48" r="38" fill="url(#g)"/><path d="M18 40 Q34 28 46 44 T74 38 T86 52" fill="none" stroke="${dr}" stroke-width="5" stroke-linecap="round"/><path d="M22 58 Q40 46 52 60 T82 60" fill="none" stroke="${dr}" stroke-width="4" stroke-linecap="round" opacity=".8"/><ellipse cx="36" cy="28" rx="11" ry="6" fill="rgba(255,255,255,.4)" transform="rotate(-25 36 28)"/>`;
const GOLD=`<linearGradient id="au" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".35" stop-color="#ffd24a"/><stop offset=".7" stop-color="#e09a12"/><stop offset="1" stop-color="#9a5b00"/></linearGradient><linearGradient id="au2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe38a"/><stop offset="1" stop-color="#b06c05"/></linearGradient>`;
const ART={
heart:svg(100,94,`<defs><radialGradient id="g" cx=".32" cy=".25" r=".95"><stop offset="0" stop-color="#ff9fb0"/><stop offset=".4" stop-color="#ff2d55"/><stop offset="1" stop-color="#9c0030"/></radialGradient><filter id="b"><feGaussianBlur stdDeviation="3"/></filter></defs><path d="M50 90C18 64 4 46 4 28C4 13 16 4 28 4c10 0 18 6 22 15C54 10 62 4 72 4c12 0 24 9 24 24 0 18-14 36-46 62Z" fill="url(#g)"/><path d="M50 84C24 62 12 46 11 31" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="28" cy="24" rx="14" ry="9" fill="rgba(255,255,255,.75)" filter="url(#b)" transform="rotate(-28 28 24)"/><circle cx="74" cy="20" r="3.5" fill="rgba(255,255,255,.8)"/>`),
box:svg(120,80,`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8703f"/><stop offset="1" stop-color="#6a3519"/></linearGradient>${GOLD}</defs><ellipse cx="60" cy="76" rx="56" ry="5" fill="rgba(0,0,0,.35)"/><rect x="6" y="14" width="108" height="60" rx="7" fill="url(#g)"/><rect x="6" y="14" width="108" height="10" rx="5" fill="#3d1c0d"/><rect x="6.5" y="14.500" width="107" height="59" rx="7" fill="none" stroke="rgba(255,220,170,.55)" stroke-width="1.2"/><rect x="52" y="14" width="16" height="60" fill="url(#au)"/><rect x="6" y="40" width="108" height="9" fill="url(#au)" opacity=".9"/><rect x="10" y="26" width="100" height="3" fill="rgba(255,255,255,.12)"/>`),
lid:svg(128,50,`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#93552f"/><stop offset="1" stop-color="#532a16"/></linearGradient>${GOLD}</defs><rect x="2" y="22" width="124" height="26" rx="7" fill="url(#g)"/><rect x="55" y="22" width="18" height="26" fill="url(#au)"/><path d="M64 22C44-2 22 4 30 18c5 8 22 6 34 4Z M64 22C84-2 106 4 98 18c-5 8-22 6-34 4Z" fill="url(#au)" stroke="#9a5b00" stroke-width="1"/><circle cx="64" cy="21" r="6" fill="url(#au2)"/><rect x="6" y="25" width="116" height="3" fill="rgba(255,255,255,.2)"/>`),
tr1:svg(100,100,truffle('#8a5230','#2e150a','#f1dcb4')),tr2:svg(100,100,truffle('#c98a55','#6b3a1c','#4a2412')),tr3:svg(100,100,truffle('#fff3df','#d9b98c','#e75a7c')),
f1:svg(100,100,flower('#ff5f8f','#ffc0d6','#ffb300')),f2:svg(100,100,flower('#ff3b3b','#ff9a8a','#7a1a00',8)),f3:svg(100,100,flower('#ffd23f','#fff2a8','#d97a00',10)),f4:svg(100,100,flower('#a78bfa','#e6dcff','#ffcf40',5)),f5:svg(100,100,flower('#ffffff','#ffe9f2','#ffb300',7)),
petal:svg(40,60,`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd3e2"/><stop offset="1" stop-color="#ff5f8f"/></linearGradient></defs><path d="M20 2C38 18 38 44 20 58 2 44 2 18 20 2Z" fill="url(#g)"/><path d="M20 8V52" stroke="rgba(255,255,255,.45)" stroke-width="1.5"/>`),
leaf:svg(40,70,`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8be28b"/><stop offset="1" stop-color="#1f7a3a"/></linearGradient></defs><path d="M20 2C40 22 36 52 20 68 4 52 0 22 20 2Z" fill="url(#g)"/><path d="M20 6V64" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/>`),
crown:svg(140,110,`<defs>${GOLD}<radialGradient id="r" cx=".35" cy=".3"><stop offset="0" stop-color="#ff9db0"/><stop offset="1" stop-color="#b8002e"/></radialGradient><radialGradient id="s" cx=".35" cy=".3"><stop offset="0" stop-color="#a8d8ff"/><stop offset="1" stop-color="#0d4fd1"/></radialGradient><radialGradient id="e" cx=".35" cy=".3"><stop offset="0" stop-color="#b6ffd6"/><stop offset="1" stop-color="#06935a"/></radialGradient></defs><path d="M12 84 4 26 38 56 70 8 102 56 136 26 128 84Z" fill="url(#au)" stroke="#8a5200" stroke-width="2" stroke-linejoin="round"/><path d="M20 78 14 40 38 62 70 20 102 62 126 40 120 78Z" fill="rgba(255,255,255,.18)"/><rect x="10" y="80" width="120" height="22" rx="6" fill="url(#au2)" stroke="#8a5200" stroke-width="2"/><rect x="14" y="83" width="112" height="4" rx="2" fill="rgba(255,255,255,.45)"/><circle cx="4" cy="24" r="6" fill="url(#au)" stroke="#8a5200"/><circle cx="136" cy="24" r="6" fill="url(#au)" stroke="#8a5200"/><circle cx="70" cy="7" r="7" fill="url(#au)" stroke="#8a5200"/><ellipse cx="70" cy="91" rx="9" ry="7" fill="url(#r)" stroke="#70001c"/><ellipse cx="38" cy="91" rx="6" ry="5.5" fill="url(#s)" stroke="#06307f"/><ellipse cx="102" cy="91" rx="6" ry="5.5" fill="url(#s)" stroke="#06307f"/><path d="M70 40 78 54 70 68 62 54Z" fill="url(#e)" stroke="#04603a"/><circle cx="67" cy="88" r="2" fill="#fff" opacity=".8"/>`),
cushion:svg(160,60,`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d0203c"/><stop offset="1" stop-color="#6d0718"/></linearGradient>${GOLD}</defs><ellipse cx="80" cy="54" rx="72" ry="6" fill="rgba(0,0,0,.4)"/><path d="M8 18Q80 2 152 18Q160 36 152 50Q80 58 8 50Q0 36 8 18Z" fill="url(#g)"/><path d="M14 22Q80 9 146 22" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="3"/><path d="M8 34Q80 44 152 34" fill="none" stroke="url(#au)" stroke-width="2.5"/><circle cx="9" cy="19" r="5" fill="url(#au)"/><circle cx="151" cy="19" r="5" fill="url(#au)"/><circle cx="9" cy="50" r="5" fill="url(#au)"/><circle cx="151" cy="50" r="5" fill="url(#au)"/>`),
ring:svg(100,130,`<defs>${GOLD}<linearGradient id="d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bfe9ff"/><stop offset="1" stop-color="#6fb7ff"/></linearGradient></defs><ellipse cx="50" cy="84" rx="38" ry="40" fill="none" stroke="url(#au)" stroke-width="11"/><ellipse cx="50" cy="84" rx="38" ry="40" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.5" stroke-dasharray="40 200" transform="rotate(-60 50 84)"/><ellipse cx="50" cy="84" rx="32.5" ry="34.5" fill="none" stroke="#8a5200" stroke-width="1"/><path d="M36 42h28l6 8H30Z" fill="url(#au2)" stroke="#8a5200"/><path d="M28 14h44l12 14-34 24L16 28Z" fill="url(#d)" stroke="#3d86d6" stroke-width="1.2" stroke-linejoin="round"/><path d="M16 28h68M28 14l8 14 14 24 14-24 8-14M36 28l14-14 14 14" fill="none" stroke="rgba(61,134,214,.7)" stroke-width="1"/><path d="M28 14h22l-14 14H16Z" fill="rgba(255,255,255,.7)"/>`),
shield:svg(100,100,`<defs><radialGradient id="g" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ffd9a0"/><stop offset=".45" stop-color="#c8863a"/><stop offset="1" stop-color="#5c3410"/></radialGradient><radialGradient id="h" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#e2a55c"/><stop offset="1" stop-color="#7a4718"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(#g)" stroke="#3a1f08" stroke-width="2"/><circle cx="50" cy="50" r="39" fill="url(#h)" stroke="#3a1f08" stroke-width="1.5"/><g transform="translate(24 25.500) scale(0.04298) translate(-351 -223)" fill="#fff7e6" stroke="#3a1f08" stroke-width="51" stroke-linejoin="round" paint-order="stroke"><path d="M868.0 1411.1C865.0 1410.1 850.4 1405.3 835.5 1400.5C805.2 1390.7 783.8 1382.8 771.1 1376.9C717.6 1351.7 677.9 1324.1 639.5 1285.6C609.6 1255.6 590.7 1231.4 568.8 1195.0C551.3 1165.8 533.4 1123.9 523.7 1089.0C515.5 1059.9 511.6 1039.4 508.5 1009.0C507.1 995.1 506.9 967.6 507.2 749.0L507.5 504.5L552.5 504.5C597.0 504.5 597.6 504.5 605.0 506.9C634.6 516.1 654.8 536.7 664.1 567.0L666.4 574.5L667.1 783.0C667.5 910.3 668.2 994.6 668.8 999.5C672.9 1032.5 683.8 1067.8 699.3 1098.5C706.9 1113.5 712.2 1122.1 723.1 1136.9C751.6 1175.7 783.2 1202.4 828.4 1226.0C838.4 1231.2 843.3 1234.6 850.6 1241.2C860.7 1250.5 869.9 1264.7 874.3 1278.0C878.3 1290.1 878.5 1293.7 878.5 1354.0L878.5 1412.5L876.0 1412.7C874.6 1412.9 871.0 1412.1 868.0 1411.1ZM1035.7 1412.3C1035.3 1412.0 1035.0 1385.5 1035.0 1353.6C1035.0 1300.8 1035.2 1294.7 1036.9 1286.4C1040.5 1269.2 1048.7 1254.3 1060.9 1242.7C1068.7 1235.4 1075.0 1231.1 1088.0 1224.2C1136.6 1198.6 1172.6 1165.5 1201.4 1120.1C1225.3 1082.4 1238.4 1044.7 1244.1 997.6C1245.9 982.2 1246.0 972.8 1246.0 780.3C1246.0 585.7 1246.1 578.9 1247.9 571.3C1250.4 561.2 1252.4 555.8 1256.2 549.0C1268.3 527.2 1287.4 512.3 1310.8 506.4C1320.0 504.1 1321.2 504.0 1362.4 504.0C1393.9 504.0 1404.9 504.3 1405.8 505.2C1407.4 506.8 1407.6 962.7 1406.0 988.5C1402.8 1041.2 1392.1 1089.5 1373.0 1137.5C1361.3 1167.0 1335.8 1211.7 1316.3 1237.0C1299.7 1258.6 1293.0 1266.1 1272.6 1286.5C1239.8 1319.1 1206.7 1343.6 1168.0 1363.7C1162.2 1366.8 1155.9 1370.1 1154.0 1371.1C1137.6 1379.8 1121.7 1385.9 1075.6 1401.1C1040.4 1412.7 1037.0 1413.7 1035.7 1412.3ZM883.1 836.6C882.3 835.6 882.0 765.2 882.2 564.9L882.5 294.5L885.5 286.0C892.9 265.5 909.0 250.5 932.5 242.5C944.5 238.4 950.0 238.0 998.1 238.0C1032.9 238.0 1044.9 238.3 1045.8 239.2C1046.7 240.1 1047.0 300.6 1047.0 505.5C1047.0 786.1 1047.1 779.4 1042.6 791.9C1036.3 809.4 1017.8 826.1 997.5 832.8C982.3 837.8 980.0 838.0 930.7 838.0C892.7 838.0 884.0 837.8 883.1 836.6Z"/></g><path d="M16 34A40 40 0 0 1 46 11" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="4" stroke-linecap="round"/>`),
helmet:svg(100,104,`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2ad"/><stop offset=".5" stop-color="#d0903f"/><stop offset="1" stop-color="#6b3d12"/></linearGradient><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a6b"/><stop offset="1" stop-color="#9c0d1e"/></linearGradient><radialGradient id="k" cx=".5" cy=".4"><stop offset="0" stop-color="#ffe0c2"/><stop offset="1" stop-color="#f0b48a"/></radialGradient></defs><path d="M22 40C14 4 58-10 84 12 92 20 90 34 80 36 66 16 40 20 36 44Z" fill="url(#r)" stroke="#5c0a14" stroke-width="2" stroke-linejoin="round"/><path d="M30 34C36 14 58 12 70 22" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="62" r="32" fill="url(#k)"/><path d="M14 66C12 38 30 26 50 26s38 12 36 40c0 10-2 20-6 28H68V70c0-4-3-8-8-8H40c-5 0-8 4-8 8v24H20c-4-8-6-18-6-28Z" fill="url(#g)" stroke="#3a1f08" stroke-width="2.5" stroke-linejoin="round"/><path d="M50 62v20" stroke="#3a1f08" stroke-width="7" stroke-linecap="round"/><path d="M50 62v20" stroke="url(#g)" stroke-width="4" stroke-linecap="round"/><path d="M22 60C22 42 34 33 48 32" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="40" cy="72" rx="4.200" ry="5.200" fill="#2a1608"/><ellipse cx="60" cy="72" rx="4.200" ry="5.200" fill="#2a1608"/><circle cx="41.500" cy="70" r="1.600" fill="#fff"/><circle cx="61.500" cy="70" r="1.600" fill="#fff"/><ellipse cx="34" cy="80" rx="4" ry="2.500" fill="rgba(255,110,120,.55)"/><ellipse cx="66" cy="80" rx="4" ry="2.500" fill="rgba(255,110,120,.55)"/>`),
trophy:svg(140,160,`<defs>${GOLD}<linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a44"/><stop offset="1" stop-color="#101014"/></linearGradient></defs><path d="M30 22C4 20 2 58 36 66" fill="none" stroke="url(#au)" stroke-width="9" stroke-linecap="round"/><path d="M110 22C136 20 138 58 104 66" fill="none" stroke="url(#au)" stroke-width="9" stroke-linecap="round"/><path d="M26 8H114C114 54 100 84 70 90 40 84 26 54 26 8Z" fill="url(#au)" stroke="#8a5200" stroke-width="2"/><path d="M34 14H56C54 46 58 70 68 84 46 76 36 50 34 14Z" fill="rgba(255,255,255,.4)"/><rect x="22" y="4" width="96" height="10" rx="5" fill="url(#au2)" stroke="#8a5200" stroke-width="1.5"/><path d="M70 30l6 13 14 1.6-10.5 9.4 3 14L70 61l-12.500 7 3-14L50 44.600 64 43Z" fill="#fff6c8" stroke="#b06c05" stroke-width="1.2"/><path d="M60 90h20l4 24H56Z" fill="url(#au2)" stroke="#8a5200" stroke-width="1.5"/><rect x="42" y="112" width="56" height="12" rx="4" fill="url(#au)" stroke="#8a5200" stroke-width="1.5"/><rect x="30" y="124" width="80" height="30" rx="5" fill="url(#k)" stroke="#000"/><rect x="44" y="132" width="52" height="14" rx="3" fill="url(#au)"/>`),
coin:new URL('./coin.png',import.meta.url).href};
const IM={},SMALL={};let loading=null;
/** Widest a small copy is drawn at, in screen pixels. */
const SMALL_W=224;
/**
 * A drawing is redrawn from its shapes every time it is painted, and a gift can
 * paint dozens of small ones in a frame (the hearts that fly out of the Love
 * Heart). Each gets one small painted copy, so the end of a gift runs as
 * smoothly as its start. Bigger ones keep the sharp original.
 */
function smallCopy(k,i){try{const c=document.createElement('canvas');c.width=SMALL_W;c.height=Math.max(1,Math.round(SMALL_W*i.height/i.width));const g=c.getContext('2d');g.drawImage(i,0,0,c.width,c.height);SMALL[k]=c}catch{/* the original is drawn instead */}}
function art(k,w){const s=SMALL[k];if(!s||!x.getTransform)return IM[k];const m=x.getTransform();return w*Math.hypot(m.a,m.b)<=SMALL_W?s:IM[k]}
/** Decodes the art once. Resolves when every picture is ready to draw. */
export function loadGiftArt(){return loading||(loading=Promise.all(Object.entries(ART).map(([k,s])=>new Promise(r=>{const i=new Image();i.onload=()=>{IM[k]=i;smallCopy(k,i);r()};i.onerror=()=>r();i.src=s}))))}
// ---- drawing kit
function im(k,cx,cy,w,o=1,rot=0,sx=1,sy=1){if(o<=0||!IM[k])return;const i=art(k,w*Math.max(1,Math.abs(sx),Math.abs(sy))),h=w*IM[k].height/IM[k].width;x.save();x.globalAlpha*=cl(o);x.translate(cx,cy);if(rot)x.rotate(rot*Math.PI/180);x.scale(sx,sy);x.drawImage(i,-w/2,-h/2,w,h);x.restore()}
function glow(cx,cy,r,col,o=1){if(o<=0||r<=0)return;x.save();x.globalCompositeOperation='lighter';x.globalAlpha=cl(o);const g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(cx-r,cy-r,r*2,r*2);x.restore()}
function ell(cx,cy,rx,ry,col,o,lw=2){if(o<=0)return;x.save();x.globalCompositeOperation='lighter';x.globalAlpha=cl(o);x.strokeStyle=col;x.lineWidth=lw;x.beginPath();x.ellipse(cx,cy,rx,ry,0,0,7);x.stroke();x.restore()}
function glint(cx,cy,s,o,rot=0,col='#fff'){if(o<=0||s<=0)return;x.save();x.globalCompositeOperation='lighter';x.globalAlpha=cl(o);x.translate(cx,cy);x.rotate(rot);x.fillStyle=col;for(let k=0;k<2;k++){x.beginPath();x.moveTo(0,-s);x.quadraticCurveTo(s*.08,-s*.08,s,0);x.quadraticCurveTo(s*.08,s*.08,0,s);x.quadraticCurveTo(-s*.08,s*.08,-s,0);x.quadraticCurveTo(-s*.08,-s*.08,0,-s);x.fill();x.rotate(Math.PI/4);x.scale(.5,.5)}x.restore();glow(cx,cy,s*1.2,'rgba(255,255,255,.7)',o*.6)}
function rays(cx,cy,r,rot,col,o,n=14){if(o<=0)return;x.save();x.globalCompositeOperation='lighter';x.translate(cx,cy);x.rotate(rot);const g=x.createRadialGradient(0,0,r*.08,0,0,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.globalAlpha=cl(o);for(let i=0;i<n;i++){const a=i/n*Math.PI*2,w=Math.PI/n*(.35+.3*rnd(i,9));x.beginPath();x.moveTo(0,0);x.arc(0,0,r,a-w,a+w);x.fill()}x.restore()}
function scrim(o,col='0,0,0',top=B-90){if(o<=0||BOXED)return;const g=x.createLinearGradient(0,top,0,H);g.addColorStop(0,`rgba(${col},0)`);g.addColorStop(.45,`rgba(${col},${.5*o})`);g.addColorStop(1,`rgba(${col},${.78*o})`);x.fillStyle=g;x.fillRect(-PADX,top,W+PADX*2,H-top)}
function dust(t,n,col,o,y0=B,y1=H,seed=0){x.save();x.globalCompositeOperation='lighter';for(let i=0;i<n;i++){const px=(rnd(i+seed,1)*W+t*(8+rnd(i,2)*14))%W,py=y1-((rnd(i+seed,3)*(y1-y0)+t*(10+rnd(i,4)*22))%(y1-y0)),r=1+rnd(i,5)*2.4,tw=.5+.5*Math.sin(t*(2+rnd(i,6)*4)+i);x.globalAlpha=cl(o*tw*.8);x.fillStyle=col;x.beginPath();x.arc(px,py,r,0,7);x.fill()}x.restore()}
function coin(cx,cy,w,o,spin,rot=0){const s=Math.abs(spin)<.12?.12*(spin<0?-1:1):spin;if(Math.abs(spin)<.35){x.save();x.globalAlpha=cl(o);x.fillStyle='#a86a08';x.translate(cx,cy);x.rotate(rot*Math.PI/180);x.fillRect(-w*.07,-w/2,w*.14,w);x.restore()}im('coin',cx,cy,w,o,rot,s,1)}
const CONF=['#ff5d8f','#ffd23f','#3ddc97','#4cc9f0','#b388ff','#ffffff','#ff8a3d'];
function confetti(t,t0,ox,oy,dir,n,seed,spreadDeg=55,power=1){const q=t-t0;if(q<0||q>4.2)return;for(let i=0;i<n;i++){const k=i+seed*31,dep=.45+rnd(k,8)*.9,a=(-90+dir*(8+rnd(k,1)*spreadDeg))*Math.PI/180,v=(520+rnd(k,2)*620)*power,dr=1.5,e=(1-Math.exp(-dr*q))/dr;const px=ox+Math.cos(a)*v*e+Math.sin(q*3+k)*10*dep,py=oy+Math.sin(a)*v*e+(110*q*q+60*q)*dep;if(py>H+20)continue;const w=(5+rnd(k,5)*6)*dep,h=(8+rnd(k,6)*8)*dep;x.save();x.globalAlpha=cl(1-u(q,3.2,4.2))*(dep<.7?.7:1);x.translate(px,py);x.rotate(q*(2+rnd(k,7)*5)+k);x.scale(1,Math.cos(q*(5+rnd(k,3)*7)+k));x.fillStyle=CONF[k%7];if(k%5==0){x.beginPath();x.arc(0,0,w*.55,0,7);x.fill()}else x.fillRect(-w/2,-h/2,w,h);x.restore()}}
function firework(t,t0,cx,cy,col,n=44,R=120){const q=t-t0;if(q<-.5||q>1.9)return;if(q<0){const p=1+q/.5;x.save();x.globalCompositeOperation='lighter';x.strokeStyle='rgba(255,240,200,.9)';x.lineWidth=2;x.beginPath();x.moveTo(cx,lerp(H*.75,cy,out(p)));x.lineTo(cx,lerp(H*.75,cy,out(Math.max(0,p-.18))));x.stroke();x.restore();return}
 glow(cx,cy,R*1.5,col,(1-u(q,0,.35))*.9);x.save();x.globalCompositeOperation='lighter';x.lineCap='round';for(let i=0;i<n;i++){const a=i/n*Math.PI*2+rnd(i,1)*.3,sp=R*(.55+rnd(i,2)*.6),e=p=>1-Math.exp(-3.2*p),d1=sp*e(q),d0=sp*e(Math.max(0,q-.12));const g=q*q*46;x.globalAlpha=cl(1-u(q,.9,1.9))*(.6+.4*Math.sin(q*30+i));x.strokeStyle=i%3?col:'#fff';x.lineWidth=2.2;x.beginPath();x.moveTo(cx+Math.cos(a)*d0,cy+Math.sin(a)*d0+g*.8);x.lineTo(cx+Math.cos(a)*d1,cy+Math.sin(a)*d1+g);x.stroke()}x.restore()}
function disco(t,cx,cy,r,o){if(o<=0)return;x.save();x.globalAlpha=o;x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=1.5;x.beginPath();x.moveTo(cx,-10);x.lineTo(cx,cy-r);x.stroke();x.beginPath();x.arc(cx,cy,r,0,7);x.clip();const g=x.createRadialGradient(cx-r*.35,cy-r*.4,r*.1,cx,cy,r);g.addColorStop(0,'#f4fbff');g.addColorStop(.5,'#8fb6e8');g.addColorStop(1,'#243a66');x.fillStyle=g;x.fillRect(cx-r,cy-r,2*r,2*r);
 const rows=9;for(let j=0;j<rows;j++){const la=(j+.5)/rows*Math.PI,yy=cy-Math.cos(la)*r,rr=Math.sin(la)*r,cols=Math.max(4,Math.round(14*Math.sin(la)));for(let i=0;i<cols;i++){const lo=((i/cols)*Math.PI*2+t*1.3)%(Math.PI*2);if(lo>Math.PI)continue;const xx=cx-Math.cos(lo)*rr,b=rnd(i*13+j,3),fl=Math.pow(Math.max(0,Math.sin(t*5+b*30)),6);x.fillStyle=`rgba(${fl>.4?'255,255,255':b>.5?'190,225,255':'90,140,220'},${.25+fl*.75})`;const tw=Math.abs(Math.sin(lo))*rr*5/cols,th=r*2.6/rows;x.fillRect(xx-tw/2,yy-th/2,tw*.86,th*.84)}}x.restore();
 glow(cx-r*.3,cy-r*.35,r*.9,'rgba(255,255,255,.55)',o*.7);
 x.save();x.globalCompositeOperation='lighter';for(let i=0;i<16;i++){const a=i/16*Math.PI*2+t*.7,d=120+rnd(i,1)*330,px=cx+Math.cos(a)*d,py=cy+60+Math.sin(a)*d*.9;x.globalAlpha=o*.22;x.fillStyle=['#ffd6f0','#d6f0ff','#fff3c2'][i%3];x.beginPath();x.ellipse(px,py,16,9,a,0,7);x.fill()}x.restore()}
function bokeh(t,col,o,full){x.save();x.globalCompositeOperation='lighter';const y0=full?0:B-120;for(let i=0;i<(full?16:11);i++){const r=14+rnd(i,21)*34,px=((rnd(i,22)*W*1.4+t*(14+rnd(i,23)*26)*(i%2?1:-1))%(W+160)+W+160)%(W+160)-80,py=y0+rnd(i,24)*(H-y0)-Math.sin(t*.8+i)*14,a=o*(.10+.12*rnd(i,25))*(.6+.4*Math.sin(t*1.7+i*2));const g=x.createRadialGradient(px,py,r*.55,px,py,r);g.addColorStop(0,`rgba(${col},${a})`);g.addColorStop(.85,`rgba(${col},${a*1.25})`);g.addColorStop(1,`rgba(${col},0)`);x.fillStyle=g;x.beginPath();x.arc(px,py,r,0,7);x.fill()}x.restore()}
function floorLight(cx,y,rx,col,o){if(o<=0)return;x.save();x.globalCompositeOperation='lighter';x.translate(cx,y);x.scale(1,.22);const g=x.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,`rgba(${col},${.75*o})`);g.addColorStop(1,`rgba(${col},0)`);x.fillStyle=g;x.beginPath();x.arc(0,0,rx,0,7);x.fill();x.restore()}
function refl(k,cx,fy,w,o,sx=1){const i=IM[k];if(!i||o<=0)return;const h=w*i.height/i.width;x.save();x.globalAlpha=cl(o*.22);x.translate(cx,fy+h*.36);x.scale(sx,-.72);x.drawImage(i,-w/2,-h/2,w,h);x.restore()}
function vign(o){if(BOXED)return;const g=x.createRadialGradient(W/2,H*.45,180,W/2,H*.45,560);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${.5*o})`);x.fillStyle=g;x.fillRect(0,0,W,H)}
const FX={heart:['255,90,130',[.5,1.6]],chocolate:['255,190,110',[1.1]],bouquet:['255,170,205',[1.2]],crown:['255,215,110',[.7,3.35]],magicRing:['190,150,255',[1.5]],spartans:['255,140,80',[1.89,2.74,3.59]],party:['170,150,255',[.7,.95,2.3,2.55,3.6]],gold3:['255,215,110',[.5]],gold10:['255,215,110',[.5]],ultimate:['255,215,110',[1.02]]};
// ---- the ten gifts
const G={
heart:{D:3.8,amt:1000,name:'Love Heart',tint:'90,0,30',f(t,o){const cx=W-128,cy=H-176;scrim(o,'60,0,22');dust(t,26,'#ff8fa8',o*.8);
 const b1=Math.sin(u(t,.55,.85)*Math.PI),b2=Math.sin(u(t,1,1.3)*Math.PI),beat=1+.2*(b1+b2);
 const drop=bounce(u(t,0,.55)),gone=u(t,1.55,1.85),s=beat*(1+gone*.9),a=1-gone,y=lerp(B-140,cy,drop);
 glow(cx,cy,170,'rgba(255,45,85,.55)',o*(.45+.5*(b1+b2))*a+ (gone>0&&gone<1?.9*(1-gone):0));
 for(const[t0]of[[.6],[1.05],[1.6]]){const p=u(t,t0,t0+.9);if(p>0&&p<1)ell(cx,cy+8,40+out(p)*200,(40+out(p)*200)*.42,'#ff7a98',(1-p)*.8,3)}
 floorLight(cx,cy+64,190,'255,70,110',o*a*drop);rays(cx,cy,230,t*.3,'rgba(255,80,120,.28)',o*a*u(t,.5,.9),12);if(a>0){refl('heart',cx,cy+62,104*s,a*drop);x.save();x.globalAlpha=.35*a*drop;x.fillStyle='#000';x.beginPath();x.ellipse(cx,cy+62,46*beat,8,0,0,7);x.fill();x.restore();im('heart',cx,y,104,a,0,s*(t<.55?1:1),s)}
 for(let i=0;i<26;i++){const p=u(t,1.55+rnd(i,1)*.25,2.9+rnd(i,2)*.8);if(p<=0||p>=1)continue;const a2=rnd(i,3)*Math.PI*2,d=out(u(p,0,.3))*(40+rnd(i,4)*95),px=cx+Math.cos(a2)*d*1.5+Math.sin(p*6+i)*10,py=cy+Math.sin(a2)*d*.7-p*p*150;const sz=14+rnd(i,5)*24;for(let k=2;k>=0;k--){const pk=Math.max(0,p-k*.035);const dk=out(u(pk,0,.3))*(40+rnd(i,4)*95);im('heart',cx+Math.cos(a2)*dk*1.5+Math.sin(pk*6+i)*10,cy+Math.sin(a2)*dk*.7-pk*pk*150,sz*(1-k*.15),(p>.65?(1-p)/.35:1)*(k?.22:1)*(py<B-60?.5:1),(rnd(i,6)-.5)*40)}}
 for(let i=0;i<7;i++)glint(cx+(rnd(i,7)-.5)*240,cy+(rnd(i,8)-.5)*130,9+rnd(i,9)*9,o*Math.max(0,Math.sin((t-1.5-i*.13)*3.2))*(t>1.5),t+i)}},
chocolate:{D:4.2,amt:10000,name:'Box of Chocolate',f(t,o){const cx=W-128,by=H-128;scrim(o,'40,18,6');dust(t,22,'#ffd58a',o*.7);
 const inP=back(u(t,0,.5),1.2),bx=lerp(W+90,cx,inP),sq=1+.12*Math.sin(u(t,.9,1.15)*Math.PI);glow(cx,by-30,180,'rgba(255,190,90,.45)',o*u(t,.9,1.4));
 const lp=u(t,1.05,2.2);const lx=bx+lp*120,ly=by-40-Math.sin(lp*Math.PI)*190+lp*60,lr=lp*290;
 floorLight(cx,by+38,210,'255,180,90',o*inP);rays(cx,by-20,240,t*.25,'rgba(255,200,110,.26)',o*u(t,1.05,1.5),12);refl('box',bx,by+36,150,o);
 im('box',bx,by,150,o,Math.sin(u(t,.5,1)*Math.PI*5)*4*(1-u(t,.5,1)),1/sq,sq);
 const T=['tr1','tr2','tr3'];for(let i=0;i<14;i++){const q=t-1.1-i*.07;if(q<0)continue;const vx=(rnd(i,1)-.62)*330,vy=-(330+rnd(i,2)*190),g=780,fl=by+18+rnd(i,3)*26;let px=bx+vx*q,py=by-30+vy*q+g/2*q*q,r=q*(rnd(i,4)-.5)*700;const tl=(-vy+Math.sqrt(vy*vy+2*g*(fl-by+30)))/g;if(q>tl){const q2=q-tl,bh=Math.abs(Math.sin(Math.min(q2,1.1)*Math.PI/.55))*34*Math.exp(-q2*2.6);px=bx+vx*tl+vx*.25*(1-Math.exp(-q2*3))/3*3;py=fl-bh;r=tl*(rnd(i,4)-.5)*700}
  px=cl(px,24,W-24);const sz=30+rnd(i,5)*14;if(q<=tl)for(let k=2;k>0;k--)im(T[i%3],bx+vx*(q-k*.03),by-30+vy*(q-k*.03)+g/2*(q-k*.03)**2,sz,o*.18,r);im(T[i%3],px,py,sz,o,r)}
 if(lp<1)im('lid',lx,ly,158,o*(lp>.75?(1-lp)/.25:1),lr);else if(t<1.05)im('lid',bx,by-44,158,o,0,1,1);
 if(t<1.05)im('lid',bx,by-44+ (t>.9?-6*Math.sin(u(t,.9,1.05)*Math.PI/2):0),158,o);
 for(let i=0;i<9;i++)glint(bx+(rnd(i,7)-.5)*210,by-60-rnd(i,8)*120,7+rnd(i,9)*8,o*Math.max(0,Math.sin((t-1.1-i*.17)*3.6))*(t>1.1),t*.8+i,'#ffe2a0')}},
bouquet:{D:4.6,amt:25000,name:'Bouquet of Flowers',f(t,o){scrim(o,'8,40,24');dust(t,24,'#ffd1e3',o*.8);glow(W/2,H,260,'rgba(255,150,190,.4)',o*u(t,.3,1.2));
 const F=['f1','f2','f3','f4','f5'],N=13;const fl=[];for(let i=0;i<N;i++){const fx=18+i*(W-36)/(N-1)+(rnd(i,1)-.5)*14,hh=70+rnd(i,2)*120+(i%2)*26,t0=.15+Math.abs(i-(N-1)/2)*.07+rnd(i,3)*.12;fl.push({fx,hh,t0,i})}
 fl.sort((a,b)=>b.hh-a.hh);for(const {fx,hh,t0,i} of fl){const g=out(u(t,t0,t0+.9)),sw=Math.sin(t*1.6+i)*5*g,topx=fx+sw,topy=H-74-hh*g;if(g<=0)continue;x.save();x.globalAlpha=o;x.strokeStyle='#2f9a4c';x.lineWidth=3;x.lineCap='round';x.beginPath();x.moveTo(fx,H-66);x.quadraticCurveTo(fx-12+rnd(i,4)*24,H-70-hh*g*.5,topx,topy);x.stroke();x.strokeStyle='rgba(180,255,190,.35)';x.lineWidth=1;x.stroke();x.restore();
  im('leaf',lerp(fx,topx,.45)+9,H-70-hh*g*.45,15*g,o,55+sw);im('leaf',lerp(fx,topx,.25)-9,H-70-hh*g*.25,13*g,o,-60+sw);
  const b=back(u(t,t0+.55,t0+1.15),2.4);im(F[i%5],topx,topy,(36+rnd(i,5)*26)*b,o,t*14+i*40+sw*2);if(b>0&&b<1.02)glow(topx,topy,40,'rgba(255,220,235,.8)',o*(1-u(t,t0+.55,t0+1.3)))}
 for(let i=0;i<22;i++){const p=((t*.33+rnd(i,6))%1),st=u(t,1.1,1.6);const px=rnd(i,7)*W+Math.sin(p*7+i)*26,py=H-60-p*(H-B+70);im('petal',px,py,10+rnd(i,8)*8,o*st*(p>.75?(1-p)/.25:Math.min(1,p*6))*.95,p*500+i*30,1,Math.cos(p*9+i))}
 for(let i=0;i<8;i++)glint(20+rnd(i,9)*(W-40),H-80-rnd(i,10)*150,6+rnd(i,11)*8,o*Math.max(0,Math.sin((t-1.2-i*.21)*3))*(t>1.2),t+i,'#fff0f6')}},
crown:{D:4.8,amt:50000,name:'Crown',f(t,o){const cx=W-128,cy0=H-150;scrim(o,'40,26,0');dust(t,24,'#ffe08a',o*.8);
 const up=back(u(t,.1,.7),1.3),cy=lerp(H+80,cy0,up),lift=io(u(t,1.9,2.5)),fly=io(u(t,2.5,3.35));
 // spotlight cone
 const so=o*u(t,.5,.9)*(1-u(t,2.5,2.9));if(so>0){x.save();x.globalCompositeOperation='lighter';x.globalAlpha=so*.5;const g=x.createLinearGradient(0,B-80,0,H);g.addColorStop(0,'rgba(255,230,150,0)');g.addColorStop(1,'rgba(255,220,120,.9)');x.fillStyle=g;x.beginPath();x.moveTo(cx-22,B-80);x.lineTo(cx+22,B-80);x.lineTo(cx+120,H);x.lineTo(cx-120,H);x.fill();x.restore()}
 glow(cx,cy0-30,170,'rgba(255,200,70,.5)',o*u(t,.5,1)*(1-fly));
 floorLight(cx,cy0+58,220,'255,210,100',o*up*(1-fly));refl('cushion',cx,cy+60+u(t,2.6,3.4)*160,170,o*up);
 im('cushion',cx,cy+34+u(t,2.6,3.4)*160,170,o);
 const kx=lerp(cx,TARGET.x,fly),ky=lerp(cy-22-lift*46,TARGET.y-14,fly)-Math.sin(fly*Math.PI)*70,kw=lerp(128,46,fly),hover=Math.sin(t*3)*3*(1-fly);
 if(fly>0&&fly<1)for(let k=4;k>0;k--){const f2=Math.max(0,fly-k*.04);im('crown',lerp(cx,TARGET.x,f2),lerp(cy-22-lift*46,TARGET.y-14,f2)-Math.sin(f2*Math.PI)*70,lerp(128,46,f2),o*.12)}
 rays(kx,ky,lerp(150,60,fly),t*.5,'rgba(255,220,110,.5)',o*u(t,1.9,2.4)*(1-u(t,4,4.6)),12);
 im('crown',kx,ky+hover,kw,o*(1-u(t,4.3,4.75)),Math.sin(t*2.2)*2*(1-fly)+ (fly>=1?Math.sin(u(t,3.35,3.7)*Math.PI*2)*6*(1-u(t,3.35,3.7)):0));
 const sw=u(t,.9,1.6);if(sw>0&&sw<1){x.save();x.globalCompositeOperation='lighter';x.globalAlpha=Math.sin(sw*Math.PI)*.8*o;x.translate(lerp(cx-80,cx+80,sw),cy-22);x.rotate(.35);const g=x.createLinearGradient(-14,0,14,0);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.5,'rgba(255,250,210,.9)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(-14,-60,28,120);x.restore()}
 for(let i=0;i<6;i++)glint(kx+(rnd(i,1)-.5)*kw*.9,ky+(rnd(i,2)-.5)*kw*.6,(6+rnd(i,3)*9)*(1-fly*.5),o*Math.max(0,Math.sin(t*4+i*1.7))**3*u(t,.8,1.1)*(1-u(t,4,4.5)),t+i,'#fff6c8');
 for(let k=0;k<3;k++){const p=u(t,3.35+k*.22,4.15+k*.22);if(p>0&&p<1)ell(TARGET.x,TARGET.y+18,26+out(p)*60,26+out(p)*60,'#ffd24a',(1-p)*.9,2.5)}glow(TARGET.x,TARGET.y+8,70,'rgba(255,210,80,.7)',o*Math.sin(u(t,3.3,3.9)*Math.PI))}},
magicRing:{D:5,amt:100000,name:'Magic Ring',f(t,o){const cx=W-135,cy=H-180;scrim(o,'26,10,60');dust(t,30,'#d9c4ff',o*.9);
 const roll=out(u(t,0,1)),rx=lerp(-60,cx,roll),stand=u(t,1,1.5),fl=Math.sin(u(t,1.45,2.3)*Math.PI);
 glow(cx,cy,200,'rgba(170,120,255,.5)',o*u(t,.8,1.5));
 for(let k=0;k<4;k++){const p=((t-1.5)*.55+k*.25)%1;if(t>1.5)ell(cx,cy+66,30+p*210,(30+p*210)*.2,'#c9a8ff',(1-p)*.75*o*(1-u(t,4.2,4.8)),2)}
 floorLight(cx,cy+66,230,'170,120,255',o*u(t,.8,1.5));rays(cx,cy-10,250,t*.3,'rgba(190,150,255,.25)',o*u(t,1.5,2),12);x.save();x.globalAlpha=.4*o;x.fillStyle='#000';x.beginPath();x.ellipse(rx,cy+66,40,7,0,0,7);x.fill();x.restore();refl('ring',rx,cy+60,96,o*stand);
 const spin=t<1?Math.cos(t*14):lerp(Math.cos(14),1,out(stand)),sc=1+.1*Math.sin(u(t,1.4,1.75)*Math.PI),float=t>1.5?Math.sin((t-1.5)*2.4)*5:0;
 im('ring',rx,cy-10-out(stand)*8+float,96*sc,o,t<1?roll*40-40:0,Math.abs(spin)<.14?.14:spin,1);
 const dx=rx,dy=cy-10-out(stand)*8+float-46;if(fl>0){x.save();x.globalCompositeOperation='lighter';x.globalAlpha=fl*o;const g=x.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(190,220,255,0)');g.addColorStop(dx/W,'rgba(255,255,255,1)');g.addColorStop(1,'rgba(190,220,255,0)');x.fillStyle=g;x.fillRect(0,dy-1.5-fl*2,W,3+fl*4);x.restore();glow(dx,dy,110*fl,'rgba(220,235,255,.95)',o);glint(dx,dy,46*fl,o,t*.6)}
 glint(dx,dy,10+4*Math.sin(t*5),o*u(t,2.2,2.5)*(1-u(t,4.3,4.8)),t*.9,'#eaf4ff');
 for(let i=0;i<14;i++){const a=i/14*Math.PI*2+t*1.1,d=86+Math.sin(t*2+i)*10,px=cx+Math.cos(a)*d*1.25,py=cy+10+Math.sin(a)*d*.42;const front=Math.sin(a)>0;glint(px,py,(front?7:4)+2*Math.sin(t*6+i),o*u(t,1.6,2.2)*(front?1:.45)*(1-u(t,4.2,4.8)),t+i,i%2?'#e9dcff':'#fff')}}},
spartans:{D:6,amt:200000,name:'Spartans Army',f(t,o){scrim(o,'50,12,6');const NS=Math.ceil(W/56),y=H-136,inP=out(u(t,0,1.2)),outP=inn(u(t,4.8,5.9)),base=lerp(-NS*56-40,(W-NS*56)/2,inP)+outP*(W+80),walk=(inP<1||outP>0)?1:0;
 const TT=[1.75,2.6,3.45];let hit=0,sh=0;for(const T of TT){hit=Math.max(hit,Math.sin(out(u(t,T,T+.22))*Math.PI/2)*(1-io(u(t,T+.3,T+.62))));if(t>T+.14&&t<T+.5)sh=1-u(t,T+.14,T+.5)}
 x.save();x.translate(Math.sin(t*90)*5*sh,Math.cos(t*70)*3*sh);
 glow(W/2,H,280,'rgba(255,90,40,.5)',o*(.4+hit*.6));floorLight(W/2,y+40,330,'255,150,80',o*(.5+hit*.5));dust(t,20,'#ffb37a',o*.7);
 for(const s of TT.map(v=>v+.14)){const p=u(t,s,s+.8);if(p>0&&p<1){ell(W/2,y+20,60+out(p)*330,(60+out(p)*330)*.22,'#ffd0a0',(1-p)*.9,3);glow(W/2,y,240,'rgba(255,200,140,.7)',(1-u(t,s,s+.25)))}}
 for(const row of[1,0]){x.save();if(row){x.translate(W/2,y+36);x.scale(.74,.74);x.translate(-W/2+26,-(y+36)-30);}
 for(let i=row?-1:0;i<(row?NS+2:NS);i++){const sx=base+i*56+30,bob=walk?Math.abs(Math.sin(t*8+i*1.1))*8:0,lean=walk?Math.sin(t*8+i*1.1)*3:0,push=hit*16;
  x.save();x.globalAlpha=o;x.strokeStyle='#d8b27a';x.lineWidth=3;x.lineCap='round';x.beginPath();const ang=-Math.PI/2+ (walk?Math.sin(t*8+i*1.1)*.04:0);const hx=sx+14,hy=y-20-bob-hit*26;x.moveTo(hx-Math.cos(ang)*30,hy-Math.sin(ang)*30);x.lineTo(hx+Math.cos(ang)*(110+push),hy+Math.sin(ang)*(110+push));x.stroke();x.fillStyle='#e8eef5';x.beginPath();const tx2=hx+Math.cos(ang)*(110+push),ty2=hy+Math.sin(ang)*(110+push);x.moveTo(tx2+Math.cos(ang)*16,ty2+Math.sin(ang)*16);x.lineTo(tx2+Math.cos(ang+1.57)*4,ty2+Math.sin(ang+1.57)*4);x.lineTo(tx2-Math.cos(ang+1.57)*4,ty2-Math.sin(ang+1.57)*4);x.fill();x.restore();
  const ph=t*8+i*1.1,st=walk?Math.sin(ph):0,fy=y+36,by=y-2-bob-hit*10;x.save();x.globalAlpha=.4*o;x.fillStyle='#000';x.beginPath();x.ellipse(sx,fy+2,22,4.5,0,0,7);x.fill();x.restore();
  x.save();x.globalAlpha=o;x.lineCap='round';x.lineJoin='round';
  const cg=x.createLinearGradient(0,by-14,0,by+34);cg.addColorStop(0,'#e23246');cg.addColorStop(1,'#8c0b1a');x.fillStyle=cg;x.strokeStyle='#5c0a14';x.lineWidth=1.5;x.beginPath();x.moveTo(sx-9,by-12);x.quadraticCurveTo(sx-26-st*4,by+10,sx-20-st*6+Math.sin(t*5+i)*2,by+32);x.lineTo(sx+4,by+28);x.lineTo(sx+9,by-12);x.closePath();x.fill();x.stroke();
  for(const d of[-1,1]){const lx=sx+d*6,sw=d*st*7,lift=walk?Math.max(0,d*Math.cos(ph))*5:0;x.strokeStyle='#3a1f08';x.lineWidth=8.5;x.beginPath();x.moveTo(lx,by+18);x.lineTo(lx+sw,fy-3-lift);x.stroke();x.strokeStyle='#f0b48a';x.lineWidth=6;x.beginPath();x.moveTo(lx,by+18);x.lineTo(lx+sw,fy-3-lift);x.stroke();x.fillStyle='#7a4718';x.strokeStyle='#3a1f08';x.lineWidth=1.2;x.beginPath();x.ellipse(lx+sw+2,fy-1-lift,6,3.4,0,0,7);x.fill();x.stroke()}
  const tg=x.createLinearGradient(sx-12,by-12,sx+12,by+16);tg.addColorStop(0,'#ffe2ad');tg.addColorStop(.5,'#d0903f');tg.addColorStop(1,'#7a4718');x.fillStyle=tg;x.strokeStyle='#3a1f08';x.lineWidth=1.8;x.beginPath();x.roundRect(sx-12,by-13,24,27,8);x.fill();x.stroke();
  x.fillStyle='#c2182b';x.beginPath();x.roundRect(sx-13,by+10,26,11,[2,2,6,6]);x.fill();x.stroke();x.strokeStyle='rgba(255,220,150,.8)';x.lineWidth=1;for(let k=-1;k<=1;k++){x.beginPath();x.moveTo(sx+k*7,by+12);x.lineTo(sx+k*7,by+20);x.stroke()}
  x.restore();
  im('helmet',sx,by-34,50,o,lean*1.5+st*2);
  x.save();x.globalAlpha=o;x.fillStyle='#f0b48a';x.strokeStyle='#3a1f08';x.lineWidth=1.5;x.beginPath();x.arc(sx+14,y-20-bob-hit*26,4.5,0,7);x.fill();x.stroke();if(hit>.15){x.fillStyle='#4a1408';x.beginPath();x.ellipse(sx,by-15,3.6,1+hit*3.4,0,0,7);x.fill()}x.restore();
  im('shield',sx-9,by+8,40*(1+hit*.08),o,lean);}
 x.restore()}
 if(hit>.02){const T=TT.filter(v=>t>=v).pop(),pp=back(u(t,T,T+.2),3),fo=1-u(t,T+.4,T+.7);x.save();x.globalAlpha=o*fo;x.translate(W-98,B+35);x.rotate(-.07+TT.indexOf(T)*.05);x.scale(pp,pp);x.font='800 34px Manrope, system-ui, sans-serif';x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';x.lineWidth=7;x.strokeStyle='#4a1408';x.strokeText('AWOO!',0,0);const g=x.createLinearGradient(0,-18,0,18);g.addColorStop(0,'#fff3b0');g.addColorStop(1,'#ff9a2e');x.fillStyle=g;x.fillText('AWOO!',0,0);x.restore();glow(W-98,B+35,130,'rgba(255,170,70,.6)',o*fo*.6)}
 for(let i=0;i<16;i++){const q=Math.min(...TT.map(v=>t-v-.14<0?9:t-v-.14));if(q>1.2)continue;const a=-Math.PI*rnd(i,1),v=120+rnd(i,2)*240;glint(W/2+(rnd(i,5)-.5)*340+Math.cos(a)*v*q*.3,y-130+Math.sin(a)*v*q*.5+160*q*q,5+rnd(i,3)*5,o*(1-q/1.2),q*8+i,'#ffcf8a')}
 x.restore()}},
party:{D:5.8,amt:300000,name:'Party Celebration',full:1,f(t,o){x.save();x.fillStyle=`rgba(10,6,30,${.42*o})`;x.fillRect(0,0,W,H);x.restore();
 x.save();x.globalCompositeOperation='lighter';const cols=['255,70,160','70,200,255','255,210,70','150,110,255'];for(let i=0;i<4;i++){const a=Math.sin(t*1.2+i*1.7)*.5+(i-1.5)*.32;x.globalAlpha=o*.3*u(t,.5,1.1);const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,`rgba(${cols[i]},.9)`);g.addColorStop(1,`rgba(${cols[i]},0)`);x.fillStyle=g;x.beginPath();x.moveTo(W/2,150);x.lineTo(W/2+Math.sin(a)*H-70,H);x.lineTo(W/2+Math.sin(a)*H+70,H);x.fill()}x.restore();
 const dy=lerp(-70,150,back(u(t,.15,.9),1.1))-inn(u(t,5,5.7))*260;disco(t,W/2,dy,44,o);
 for(const[px,dir,t0,s]of[[10,1,.7,1],[W-10,-1,.95,2],[10,1,2.3,3],[W-10,-1,2.55,4],[W/2,0,3.6,5]]){confetti(t,t0,px,dir?H-60:H-20,dir||(.0),dir?64:70,s,dir?58:1,dir?1.15:1.3);if(!dir)confetti(t,t0,px,H-20,-1,36,s+9,40,1.3),confetti(t,t0,px,H-20,1,36,s+19,40,1.3);glow(px,dir?H-70:H-30,200,'rgba(255,240,200,.9)',(1-u(t,t0,t0+.3))*(t>=t0))}
 for(let i=0;i<10;i++)glint(rnd(i,1)*W,80+rnd(i,2)*500,8+rnd(i,3)*10,o*Math.max(0,Math.sin(t*3+i*2.1))**4,t+i)}},
gold3:{D:4.4,amt:500000,name:'Golden Screen',full:1,f(t,o){pile(t,o,34,.6,3.4,4.4,0)}},
gold10:{D:7.5,amt:750000,name:'Golden Screen',full:1,f(t,o){pile(t,o,96,.6,6.2,7.5,1)}},
ultimate:{D:8.5,amt:1000000,name:'Ultimate Celebration',full:1,f(t,o){const cx=W/2,cy=H*.474;x.fillStyle=`rgba(4,3,12,${.62*o})`;x.fillRect(0,0,W,H);
 const land=u(t,.2,1.05),ty=lerp(H+150,cy,back(land,1.1)),sh=t>1&&t<1.4?(1-u(t,1,1.4)):0;x.save();x.translate(Math.sin(t*95)*6*sh,Math.cos(t*80)*4*sh);
 for(const[t0,fx,fy,col]of[[1.5,80,190,'#ff6fa3'],[2,310,150,'#6fd0ff'],[2.6,195,110,'#ffd24a'],[3.3,70,300,'#a78bfa'],[3.9,325,290,'#3ddc97'],[4.6,195,170,'#ff8a3d'],[5.3,95,140,'#6fd0ff'],[5.9,300,210,'#ff6fa3']])firework(t,t0,fx*W/390,fy*H/844,col,46,125);
 rays(cx,cy-10,430,t*.35,'rgba(255,215,110,.5)',o*u(t,.9,1.5),16);rays(cx,cy-10,300,-t*.5,'rgba(255,240,190,.4)',o*u(t,.9,1.5),10);glow(cx,cy,260,'rgba(255,200,80,.7)',o*u(t,.8,1.3));
 for(let i=0;i<30;i++){const st=1.2+rnd(i,1)*4.4,p=(t-st)/(1.4+rnd(i,2)*.6);if(p<0||p>1)continue;coin(18+rnd(i,3)*(W-36)+Math.sin(p*5+i)*10,-30+p*p*(H+60)*.6+p*(H+60)*.4,(16+rnd(i,4)*18),o*(rnd(i,4)<.3?.6:1),Math.cos(p*13+i),p*200)}
 for(const s of[1.05]){const p=u(t,s,s+.9);if(p>0&&p<1)ell(cx,cy+96,60+out(p)*300,(60+out(p)*300)*.25,'#ffe08a',(1-p),4)}
 x.save();x.globalAlpha=.5*o*land;x.fillStyle='#000';x.beginPath();x.ellipse(cx,cy+104,70,10,0,0,7);x.fill();x.restore();
 floorLight(cx,cy+106,260,'255,215,110',o*land);refl('trophy',cx,cy+104,178,o*u(t,1,1.3));
 im('trophy',cx,ty+Math.sin(t*2)*3*(t>1.2),178,o,0,1+.05*Math.sin(u(t,1,1.3)*Math.PI),1-.05*Math.sin(u(t,1,1.3)*Math.PI));
 const sw=((t-1.4)%2.2)/.8;if(t>1.4&&sw<1){x.save();x.globalCompositeOperation='lighter';x.globalAlpha=Math.sin(sw*Math.PI)*.75*o;x.translate(lerp(cx-70,cx+70,sw),ty-30);x.rotate(.35);const g=x.createLinearGradient(-12,0,12,0);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.5,'rgba(255,252,220,.95)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(-12,-70,24,120);x.restore()}
 for(let i=0;i<9;i++)glint(cx+(rnd(i,5)-.5)*170,ty-40+(rnd(i,6)-.5)*150,8+rnd(i,7)*12,o*Math.max(0,Math.sin(t*3.4+i*1.9))**3*u(t,1.1,1.4),t+i,'#fff6c8');
 for(const[px,dir,t0,s]of[[10,1,1.1,1],[W-10,-1,1.25,2],[10,1,3.4,3],[W-10,-1,3.6,4],[10,1,5.6,5],[W-10,-1,5.75,6]])confetti(t,t0,px,H-60,dir,44,s,58,1.2);
 // ribbon
 const rb=back(u(t,1.3,1.9),1.2)*(1-u(t,7.6,8.1));if(rb>0){x.save();x.translate(cx,cy+122);x.scale(rb,1);x.globalAlpha=o;const g=x.createLinearGradient(0,-16,0,16);g.addColorStop(0,'#ffe38a');g.addColorStop(1,'#c7830a');x.fillStyle='#8a5200';x.beginPath();x.moveTo(-150,-10);x.lineTo(-128,6);x.lineTo(-150,22);x.lineTo(-108,22);x.lineTo(-108,-10);x.fill();x.beginPath();x.moveTo(150,-10);x.lineTo(128,6);x.lineTo(150,22);x.lineTo(108,22);x.lineTo(108,-10);x.fill();x.fillStyle=g;x.beginPath();x.roundRect(-122,-17,244,34,6);x.fill();x.fillStyle='#3a2200';x.font='800 15px Manrope, system-ui, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(NAME?'ULTIMATE  ·  '+NAME:'ULTIMATE',0,1);x.restore()}
 x.restore();if(t>1&&t<1.25){x.fillStyle=`rgba(255,245,210,${.5*(1-u(t,1,1.25))})`;x.fillRect(0,0,W,H)}}}};
function pile(t,o,N,t0,t1,D,heavy){x.fillStyle=`rgba(255,186,30,${(.2+.05*Math.sin(t*4))*o})`;x.fillRect(0,0,W,H);
 const v=x.createRadialGradient(W/2,H*.45,120,W/2,H*.45,520);v.addColorStop(0,'rgba(255,220,120,0)');v.addColorStop(1,`rgba(120,70,0,${.55*o})`);x.fillStyle=v;x.fillRect(0,0,W,H);
 const sw=u(t,0,.9);if(sw<1){x.save();x.globalCompositeOperation='lighter';x.globalAlpha=Math.sin(sw*Math.PI)*.8;x.translate(lerp(-160,W+160,sw),H/2);x.rotate(.32);const g=x.createLinearGradient(-90,0,90,0);g.addColorStop(0,'rgba(255,230,140,0)');g.addColorStop(.5,'rgba(255,244,200,.95)');g.addColorStop(1,'rgba(255,230,140,0)');x.fillStyle=g;x.fillRect(-90,-H,180,H*2);x.restore()}
 if(heavy){x.save();x.globalAlpha=o;x.lineWidth=5;const g=x.createLinearGradient((t*220)%780-390,0,(t*220)%780,H);g.addColorStop(0,'#b87400');g.addColorStop(.5,'#fff3b0');g.addColorStop(1,'#b87400');x.strokeStyle=g;x.strokeRect(2.5,2.5,W-5,H-5);x.restore();x.save();x.globalCompositeOperation='lighter';x.globalAlpha=o*(.35+.15*Math.sin(t*4));x.lineWidth=18;x.strokeStyle='rgba(255,200,60,.35)';x.strokeRect(0,0,W,H);x.restore()}
 const cx=W/2,cy=H*.39,ms=back(u(t,.25,.85),1.4)*(1-inn(u(t,heavy?3:2,heavy?3.5:2.45)));if(ms>0){rays(cx,cy,260,t*.6,'rgba(255,225,130,.55)',o*ms,14);glow(cx,cy,190,'rgba(255,210,90,.8)',o*ms);const sp=Math.cos(t*5.5);coin(cx,cy,150*ms,o,sp);glint(cx-40*sp,cy-44,22,o*Math.max(0,sp)**4,t)}
 const cols=Math.max(11,Math.round(W/35)),cw=W/cols;N=Math.round(N*cols/11);const hts=new Array(cols).fill(0),items=[];for(let i=0;i<N;i++){const col=Math.floor(rnd(i,1)*cols),land=t0+(i/N)*(t1-t0-.9)+rnd(i,2)*.3,fall=.75+rnd(i,3)*.25;const lvl=hts[col]++;items.push({i,col,land,fall,px:col*cw+cw/2+(rnd(i,4)-.5)*14,py:H-90-lvl*(heavy?13:13)-rnd(i,5)*6})}
 const leave=inn(u(t,D-.7,D-.05));for(const c of items){const p=(t-(c.land-c.fall))/c.fall;if(p<0)continue;const sz=34+rnd(c.i,6)*8;if(p<1){const yy=lerp(-40,c.py,p*p);for(let k=2;k>0;k--)coin(c.px,lerp(-40,c.py,Math.max(0,p-k*.04)**2),sz,o*.2,Math.cos(p*16+c.i));coin(c.px,yy,sz,o,Math.cos(p*16+c.i),p*120)}else{const q=t-c.land,bh=Math.abs(Math.sin(Math.min(q,.5)*Math.PI/.25))*10*Math.exp(-q*7);x.save();x.translate(c.px,c.py-bh+leave*(H-c.py+60));x.scale(1,.58);x.rotate((rnd(c.i,7)-.5)*.5);x.globalAlpha=o;x.fillStyle='#8f5a06';x.beginPath();x.arc(0,5,sz/2,0,7);x.fill();x.drawImage(IM.coin,-sz/2,-sz/2,sz,sz);x.restore();if(q<.25)glow(c.px,c.py,26,'rgba(255,240,180,.9)',(1-q/.25)*.8)}}
 for(let i=0;i<12;i++)glint(rnd(i,8)*W,H-20-rnd(i,9)*(heavy?170:90),7+rnd(i,10)*9,o*Math.max(0,Math.sin(t*3.2+i*1.3))**4*u(t,t0+.8,t0+1.6)*(1-leave),t+i,'#fff6c8')}

/** Seconds each gift plays for. */
export const GIFT_SECONDS=Object.fromEntries(Object.entries(G).map(([k,g])=>[k,g.D]));
export const GIFT_KEYS=Object.keys(G);

/**
 * Draws gift `key`, `t` seconds in, onto `ctx` for a canvas `w` x `h` CSS px.
 * `opts.name` is the sender (shown on the Ultimate ribbon); `opts.target` is
 * the middle of the streamer's picture in canvas CSS px (where the crown lands);
 * `opts.lift` is how much of the foot is covered, which the small gifts clear.
 * `opts.boxed` is for a box inside a bigger picture (a stream overlay): the
 * picture under it is not dimmed and the drawing fades out at the box's edges.
 */
/** Small gifts drawn with their anchor here, in design units (the rest sit at the right). */
const CENTRED={bouquet:1,spartans:1};
/**
 * Centre stage, for a wide player: a small gift plays big in the middle of the
 * picture over a dimmed frame. The four full-screen gifts are unchanged.
 */
function drawStage(g,key,t,w,h,opts){const k=opts.boxed?Math.min(h/270,w/300):h/270;W=w/k;H=h*.6/k+160;B=H-281;
 const fx=CENTRED[key]?W/2:W-130,tx=w/2-fx*k;PADX=Math.abs(tx)/k+40;
 NAME=String(opts.name||'').toUpperCase().slice(0,14);TARGET=opts.target?{x:(opts.target.x-tx)/k,y:opts.target.y/k}:{x:(34-tx)/k,y:40/k};
 x.save();x.clearRect(0,0,w,h);
 const o=fd(t,0,g.D-.02,.4);const [tint,hits]=FX[key];let pn=0;for(const hh of hits)if(t>=hh)pn=Math.max(pn,1-out(u(t,hh,hh+.45)));
 if(!BOXED){x.fillStyle=`rgba(0,0,0,${.42*o})`;x.fillRect(0,0,w,h);  const v=x.createRadialGradient(w/2,h*.5,h*.2,w/2,h*.5,Math.max(w,h)*.75);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,`rgba(0,0,0,${.4*o})`);x.fillStyle=v;x.fillRect(0,0,w,h);}
 const c=x.createRadialGradient(w/2,h*.55,0,w/2,h*.55,h*.7);c.addColorStop(0,`rgba(${tint},${.22*o})`);c.addColorStop(1,`rgba(${tint},0)`);x.fillStyle=c;x.fillRect(0,0,w,h);
 x.save();x.translate(tx,0);x.scale(k,k);const pz=1+pn*.03,py0=H-160;x.translate(fx,py0);x.scale(pz,pz);x.translate(-fx,-py0);g.f(t,o);x.restore();
 x.save();x.scale(k,k);const W0=W;W=w/k;const H0=H;H=h/k;bokeh(t,tint,o*.7,true);W=W0;H=H0;x.restore();
 if(!BOXED)for(const hh of hits)if(t>=hh&&t<hh+.22){x.fillStyle=`rgba(${tint},${.14*(1-u(t,hh,hh+.22))})`;x.fillRect(0,0,w,h)}
 PADX=0;x.restore()}

/** Fades the finished drawing out towards the edges of its box. */
function feather(w,h){x.save();x.globalAlpha=1;x.globalCompositeOperation='destination-in';for(const[a,b]of[[w,0],[0,h]]){const g=x.createLinearGradient(0,0,a,b);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.08,'#000');g.addColorStop(.92,'#000');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,w,h)}x.restore()}

/** Fades everything on the canvas out together, so nothing is still bright when the gift is taken away. */
const FADE_OUT=.4;
function fadeOut(p,w,h){if(p>=1)return;x.save();x.globalAlpha=1;x.globalCompositeOperation='destination-in';x.fillStyle=`rgba(0,0,0,${cl(p)})`;x.fillRect(0,0,w,h);x.restore()}

export function drawGift(ctx,key,t,w,h,opts={}){const g=G[key];if(!g)return;x=ctx;BOXED=!!opts.boxed;try{if(g.full)drawFull(g,key,t,w,h,opts);else if(BOXED||w>h)drawStage(g,key,t,w,h,opts);else drawHalf(g,key,t,w,h,opts);fadeOut((g.D-.02-t)/FADE_OUT,w,h);if(BOXED)feather(w,h)}finally{BOXED=false}}

/** Clear floor under a small gift, in design units: a chat box or button row fits there. */
const FLOOR=62;
/**
 * A tall picture (a phone): a small gift fills the bottom half, centred. The
 * dark behind it is deepest at the foot and gone by the middle, so the top of
 * the live stays clear. It rises into place as it fades in.
 */
function drawHalf(g,key,t,w,h,opts){const k=Math.min(h*.5/270,w/250);W=w/k;H=h/k-Math.max(0,(opts.lift||0)/k-FLOOR)+18;B=H-281;
 const fx=CENTRED[key]?W/2:W-130,tx=w/2-fx*k;PADX=Math.abs(tx)/k+40;
 NAME=String(opts.name||'').toUpperCase().slice(0,14);TARGET=opts.target?{x:(opts.target.x-tx)/k,y:opts.target.y/k}:{x:(34-tx)/k,y:40/k};
 x.save();x.clearRect(0,0,w,h);
 const o=fd(t,0,g.D-.02,.4);const [tint,hits]=FX[key];let pn=0;for(const hh of hits)if(t>=hh)pn=Math.max(pn,1-out(u(t,hh,hh+.45)));
 const shade=(col,a,from=.4)=>{const v=x.createLinearGradient(0,h*from,0,h);v.addColorStop(0,`rgba(${col},0)`);v.addColorStop(.35,`rgba(${col},${a*.45})`);v.addColorStop(1,`rgba(${col},${a})`);x.fillStyle=v;x.fillRect(0,h*from,w,h*(1-from))};
 shade('0,0,0',.4*o);shade(tint,.2*o,.45);
 x.save();x.translate(tx,(1-out(u(t,0,.5)))*h*.05);x.scale(k,k);const pz=1+pn*.03,py0=H-120;x.translate(fx,py0);x.scale(pz,pz);x.translate(-fx,-py0);g.f(t,o);x.restore();
 x.save();x.scale(k,k);B+=100;bokeh(t,tint,o*.8,false);x.restore();
 for(const hh of hits)if(t>=hh&&t<hh+.22)shade(tint,.3*(1-u(t,hh,hh+.22)));
 PADX=0;x.restore()}

/** The biggest four, over everything. */
function drawFull(g,key,t,w,h,opts){const s=Math.min(w/390,h/620);W=w/s;H=h/s;B=H-281;
 NAME=String(opts.name||'').toUpperCase().slice(0,14);
 x.save();x.scale(s,s);x.clearRect(0,0,W,H);
 const o=fd(t,0,g.D-.02,.4);const [tint,hits]=FX[key];let pn=0;for(const hh of hits)if(t>=hh)pn=Math.max(pn,1-out(u(t,hh,hh+.45)));
 vign(o);
 x.save();const pz=1+pn*.035;x.translate(W/2,H/2);x.scale(pz,pz);x.translate(-W/2,-H/2);g.f(t,o);x.restore();
 bokeh(t,tint,o,true);for(const hh of hits)if(t>=hh&&t<hh+.22){x.fillStyle=`rgba(${tint},${.16*(1-u(t,hh,hh+.22))})`;x.fillRect(0,0,W,H)}
 x.restore()}

/** For anyone who asked for less motion: the moment of each gift that is held as a still picture. */
const STILL={heart:1.4,chocolate:2,bouquet:2.1,crown:1.6,magicRing:2.4,spartans:2.8,party:1.9,gold3:1.4,gold10:1.4,ultimate:1.9};
/** The most one frame moves a gift on, and the gap between frames that means the page was put away. */
const STEP_MS=100,AWAY_MS=4000;
/** How long that still picture stays, fades included. */
export const GIFT_STILL_SECONDS=2.8;

/**
 * Plays gift `key` on `canvas` and resolves when it has finished. The canvas
 * is sized to its own box. Returns `{ done, stop, seconds }`.
 *
 * A gift plays in full for everyone, also on a device set to show less
 * motion: it is the whole point of sending one, and with nothing on screen a
 * paid gift reads as broken. `opts.calm` is there for a caller that wants one
 * still picture that fades in and out instead.
 */
export function playGift(canvas,key,opts={}){let raf=0,stopped=false,finish;const done=new Promise(r=>{finish=r});const g=G[key];
 if(!g||!canvas.getContext){finish();return{done,stop(){},seconds:0}}
 const calm=opts.calm===true;
 const seconds=calm?GIFT_STILL_SECONDS:g.D;
 // The drawing is let go once the gift ends, so a full-screen canvas does not sit in memory between gifts.
 const ctx=canvas.getContext('2d');const end=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(raf);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);if(calm)canvas.style.opacity='';canvas.width=canvas.height=1;finish()};
 // The gift's own clock: it starts with the first frame that is drawn and never jumps. A busy
 // moment (a sheet closing, a slow phone) holds the gift for that moment instead of eating its
 // opening or skipping it. Only a long gap (the page was put away) ends it.
 loadGiftArt().then(()=>{if(stopped)return;let t=0,last=0,drawn='';const frame=now=>{if(stopped)return;const gap=last?now-last:0;last=now;if(gap>AWAY_MS)return end();t+=Math.min(gap,STEP_MS)/1000;if(t>=seconds)return end();
  const box=canvas.getBoundingClientRect(),w=box.width||canvas.clientWidth,h=box.height||canvas.clientHeight;if(w>0&&h>0){const dpr=Math.min(2,window.devicePixelRatio||1),pw=Math.round(w*dpr),ph=Math.round(h*dpr);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
   if(calm){canvas.style.opacity=String(fd(t,0,seconds,.5));if(drawn!==pw+'x'+ph){drawn=pw+'x'+ph;ctx.setTransform(dpr,0,0,dpr,0,0);drawGift(ctx,key,STILL[key]??g.D/2,w,h,opts)}}
   else{ctx.setTransform(dpr,0,0,dpr,0,0);drawGift(ctx,key,t,w,h,opts)}}raf=requestAnimationFrame(frame)};raf=requestAnimationFrame(frame)});
 return{done,stop:end,seconds}}
