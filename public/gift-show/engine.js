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
import {SMALL_KEYS,SMALL_SECONDS,drawSmall,flySmall,loadSmallArt} from './small.js?v=3';
export {flySmall,flyInto,giftPicture} from './small.js?v=3';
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
diamond:svg(100,84,`<defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".5" stop-color="#ffffff" stop-opacity="0"/></linearGradient></defs><path d="M22 2 2 28H26Z" fill="#bfe6ff"/><path d="M22 2H41L26 28Z" fill="#ffffff"/><path d="M41 2 26 28H50Z" fill="#d6efff"/><path d="M41 2H59L50 28Z" fill="#f6fcff"/><path d="M59 2 50 28H74Z" fill="#c4e8ff"/><path d="M59 2H78L74 28Z" fill="#ffffff"/><path d="M78 2 74 28H98Z" fill="#93d0ff"/><path d="M2 28H26L50 82Z" fill="#74bff5"/><path d="M26 28H50V82Z" fill="#b5e0ff"/><path d="M50 28H74L50 82Z" fill="#58a9ea"/><path d="M74 28H98L50 82Z" fill="#3a8bd8"/><path d="M22 2H78L98 28 50 82 2 28Z" fill="url(#s)" opacity=".35"/><path d="M22 2H78L98 28 50 82 2 28ZM2 28H98M26 28 50 82 74 28M22 2 26 28 41 2 50 28 59 2 74 28 78 2" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="1.1" stroke-linejoin="round"/>`),
bottle:svg(60,170,`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c3a23"/><stop offset=".35" stop-color="#22824f"/><stop offset=".62" stop-color="#0f4a2c"/><stop offset="1" stop-color="#051d12"/></linearGradient>${GOLD}</defs><path d="M22 4H38V44C38 62 54 70 54 92V158Q54 168 44 168H16Q6 168 6 158V92C6 70 22 62 22 44Z" fill="url(#g)"/><path d="M21 6H39V42C39 50 36 54 34 58H26C24 54 21 50 21 42Z" fill="url(#au)"/><rect x="19" y="2" width="22" height="8" rx="2.5" fill="url(#au2)"/><rect x="9" y="98" width="42" height="42" rx="4" fill="#f7eed6"/><rect x="9" y="98" width="42" height="42" rx="4" fill="none" stroke="#c9973a" stroke-width="1.5"/><path d="M30.0 108.0L32.7 115.3L40.5 115.6L34.4 120.4L36.5 127.9L30.0 123.6L23.5 127.9L25.6 120.4L19.5 115.6L27.3 115.3Z" fill="#b07a12"/><path d="M13 150V92C13 78 23 72 26 60" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="3" stroke-linecap="round"/>`),
cork:svg(40,46,`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f0cf96"/><stop offset=".5" stop-color="#d9a865"/><stop offset="1" stop-color="#9c6a2e"/></linearGradient></defs><path d="M5 16C5 5 35 5 35 16C35 22 30 24 28 27V41Q28 45 24 45H16Q12 45 12 41V27C10 24 5 22 5 16Z" fill="url(#g)" stroke="#7a4d1c" stroke-width="1.2"/><path d="M12 31H28M12 37H28" stroke="rgba(122,77,28,.5)" stroke-width="1.2"/><path d="M10 13Q20 7 30 13" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="2" stroke-linecap="round"/>`),
flute:svg(50,130,`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="1" stop-color="#f0b02c"/></linearGradient></defs><path d="M12 24H38C37 46 32 59 25 63C18 59 13 46 12 24Z" fill="url(#g)"/><path d="M10 4H40C40 44 34 62 25 66C16 62 10 44 10 4Z" fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.85)" stroke-width="1.6"/><rect x="23.800" y="66" width="2.400" height="48" fill="rgba(255,255,255,.85)"/><ellipse cx="25" cy="117" rx="16" ry="4" fill="rgba(255,255,255,.3)" stroke="rgba(255,255,255,.85)" stroke-width="1.6"/><path d="M15 10C15 34 18 48 22 56" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="40" r="1.600" fill="#fff"/><circle cx="28" cy="48" r="1.300" fill="#fff"/><circle cx="30" cy="32" r="1.500" fill="#fff"/><circle cx="23" cy="30" r="1.200" fill="#fff"/>`),
car:svg(220,70,`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a4a"/><stop offset=".5" stop-color="#e0141f"/><stop offset="1" stop-color="#7a0510"/></linearGradient><linearGradient id="w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fd8ff"/><stop offset=".5" stop-color="#16263a"/><stop offset="1" stop-color="#05080e"/></linearGradient>${GOLD}</defs><path d="M6 20H38V25.500H14Z" fill="#12121a"/><rect x="20" y="24" width="4.500" height="12" fill="#12121a"/><path d="M6 46C8 38 22 35 46 33L88 19Q94 16 106 16H130Q146 17 160 28L200 33Q214 36 214 46V50Q214 54 208 54H186A20 20 0 0 0 146 54H74A20 20 0 0 0 34 54H12Q6 54 6 50Z" fill="url(#g)"/><path d="M92 21.500Q96 19.500 106 19.500H128Q140 20.500 150 28.500L88 31Z" fill="url(#w)"/><path d="M46 33L88 19Q94 16 106 16H130Q146 17 160 28" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.600"/><path d="M124 37L150 35L146 45H122Z" fill="#3a0308"/><path d="M40 41H176" stroke="rgba(0,0,0,.28)" stroke-width="1.400"/><path d="M196 34L212 38.500L206 43L192 39.500Z" fill="#fff6c8"/><path d="M6 40H14V46H6Z" fill="#ff9a2e"/><path d="M12 54H34M74 54H146M186 54H208" stroke="#12121a" stroke-width="4"/><path d="M96 34H120" stroke="url(#au)" stroke-width="3" stroke-linecap="round"/>`),
pizza:svg(80,80,`<path d="M8 16Q40 0 72 16L40 77Z" fill="#f8c64e"/><path d="M8 16Q40 0 72 16" fill="none" stroke="#c98a3a" stroke-width="9" stroke-linecap="round"/><circle cx="30" cy="27" r="7" fill="#c0392b"/><circle cx="50" cy="31" r="7" fill="#c0392b"/><circle cx="40" cy="49" r="6.500" fill="#c0392b"/><circle cx="28" cy="25" r="2" fill="rgba(255,255,255,.4)"/><circle cx="48" cy="29" r="2" fill="rgba(255,255,255,.4)"/><path d="M38 36l4 3M44 58l-3 3M26 38l3-2" stroke="#2e8b3d" stroke-width="2.400" stroke-linecap="round"/>`),
donut:svg(80,80,`<circle cx="40" cy="40" r="24" fill="none" stroke="#e2a868" stroke-width="27"/><circle cx="40" cy="39" r="24" fill="none" stroke="#ff6fae" stroke-width="20"/><path d="M22 26a24 24 0 0 1 22-10" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3" stroke-linecap="round"/><path d="M30 20l4 3M52 21l-2 4M62 36l-4 1M58 54l-3-3M40 63l1-4M22 52l4-1M19 36l4 2M46 17l1 3" stroke-width="2.600" stroke-linecap="round" stroke="#fff"/><path d="M36 18l1 4M60 44l-4-1M50 60l-1-4M26 58l3-3M18 44l4 0" stroke-width="2.600" stroke-linecap="round" stroke="#5ce1ff"/>`),
cookie:svg(80,80,`<defs><radialGradient id="g" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#e6b06e"/><stop offset="1" stop-color="#a86a2c"/></radialGradient></defs><circle cx="40" cy="40" r="35" fill="url(#g)"/><circle cx="27" cy="28" r="5.500" fill="#3f2110"/><circle cx="50" cy="24" r="4.500" fill="#3f2110"/><circle cx="55" cy="46" r="6" fill="#3f2110"/><circle cx="34" cy="52" r="5" fill="#3f2110"/><circle cx="22" cy="44" r="3.500" fill="#3f2110"/><circle cx="46" cy="60" r="3.500" fill="#3f2110"/><circle cx="40" cy="38" r="3" fill="#3f2110"/>`),
rocket:svg(60,120,`<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c3cde4"/><stop offset=".42" stop-color="#ffffff"/><stop offset="1" stop-color="#8f9bbb"/></linearGradient><linearGradient id="r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff5a4d"/><stop offset=".45" stop-color="#ff8f70"/><stop offset="1" stop-color="#b3192c"/></linearGradient></defs><path d="M13 74L1 110L16 100Z" fill="url(#r)"/><path d="M47 74L59 110L44 100Z" fill="url(#r)"/><path d="M30 2C44 18 48 44 48 70L46 100H14L12 70C12 44 16 18 30 2Z" fill="url(#b)"/><path d="M30 2C37 10 41.5 20 44.3 32H15.7C18.5 20 23 10 30 2Z" fill="url(#r)"/><circle cx="30" cy="52" r="10" fill="#27304d"/><circle cx="30" cy="52" r="7.2" fill="#58c8ff"/><path d="M25 50.5A6 6 0 0 1 31 46" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="1.8" stroke-linecap="round"/><path d="M27 72H33L34.5 104H25.5Z" fill="url(#r)"/><path d="M14 86H46" stroke="rgba(40,50,80,.35)" stroke-width="1.2"/><path d="M18 100H42L39 113H21Z" fill="#353c5a"/>`),
moon:svg(200,200,`<defs><radialGradient id="m" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#d9deea"/><stop offset="1" stop-color="#7b8399"/></radialGradient><radialGradient id="c" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#8a92a8"/><stop offset="1" stop-color="#b9c0d0"/></radialGradient></defs><circle cx="100" cy="100" r="98" fill="url(#m)"/><g fill="url(#c)" stroke="rgba(255,255,255,.55)" stroke-width="1.5"><circle cx="66" cy="70" r="20"/><circle cx="132" cy="56" r="11"/><circle cx="140" cy="122" r="24"/><circle cx="84" cy="138" r="13"/><circle cx="42" cy="118" r="8"/><circle cx="108" cy="92" r="6"/><circle cx="162" cy="84" r="6"/><circle cx="112" cy="168" r="9"/></g>`),
earth:svg(100,100,`<defs><radialGradient id="e" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="#9fdcff"/><stop offset=".5" stop-color="#3d8dff"/><stop offset="1" stop-color="#143c9e"/></radialGradient><clipPath id="k"><circle cx="50" cy="50" r="48"/></clipPath></defs><circle cx="50" cy="50" r="48" fill="url(#e)"/><g clip-path="url(#k)"><path d="M18 30C28 18 44 20 46 30C48 40 38 42 36 52C34 62 22 58 16 50C12 44 12 36 18 30Z" fill="#4fd08a"/><path d="M58 52C68 46 84 50 86 60C88 72 76 84 66 82C58 80 52 62 58 52Z" fill="#4fd08a"/><path d="M60 14C68 12 78 18 76 24C74 30 62 28 58 22C56 18 57 15 60 14Z" fill="#4fd08a"/><path d="M4 62C24 56 40 70 58 66" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="5" stroke-linecap="round"/><path d="M40 40C56 34 72 42 92 36" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="4" stroke-linecap="round"/><circle cx="78" cy="74" r="62" fill="none" stroke="rgba(4,10,40,.38)" stroke-width="40"/></g>`),
lips:svg(100,62,`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6aa2"/><stop offset=".55" stop-color="#f0206c"/><stop offset="1" stop-color="#a80f4a"/></linearGradient></defs><path d="M4 30C20 8 36 4 50 16C64 4 80 8 96 30C80 26 64 28 50 30C36 28 20 26 4 30Z" fill="url(#g)"/><path d="M4 30C20 34 36 34 50 32C64 34 80 34 96 30C84 52 66 59 50 59C34 59 16 52 4 30Z" fill="url(#g)"/><path d="M10 30C30 33 40 33 50 31C60 33 70 33 90 30" fill="none" stroke="#7a0a36" stroke-width="1.600"/><ellipse cx="38" cy="45" rx="14" ry="4.500" fill="rgba(255,255,255,.38)" transform="rotate(-6 38 45)"/><path d="M28 16Q34 11 42 14" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2.400" stroke-linecap="round"/>`),
coin:new URL('./coin.png',import.meta.url).href};
const IM={},COPY={};let loading=null;
/**
 * The 3D cut-outs: the same pieces as each gift's picture in the tip sheet, one
 * small file per piece, laid out in the frame of the drawing it replaces. They
 * are fetched after the drawings above, a gift at a time, so nothing waits for
 * them: a gift that lands before its cut-outs have arrived plays with the
 * drawings, as it always did. A gift's pieces go in together and only between
 * gifts, so no piece changes look in the middle of a show.
 */
const CUT=[['heart'],['box','lid','tr1','tr2','tr3'],['f1','f2','f3','f4','f5','bouquet'],['crown','cushion'],['bottle','cork','flute'],['ring'],['shield','helmet'],['car'],['popper','balloonA','balloonB','balloonC'],['pizza','donut','cookie'],['rocket','moon'],['diamond'],['lips'],['bars'],['trophy']];
const CUT_V=3;let drew=0,cuts=false;
const now=()=>typeof performance==='undefined'?0:performance.now();
function fetchCuts(){if(cuts||typeof Image==='undefined'||typeof navigator!=='undefined'&&navigator.connection?.saveData)return;cuts=true;let n=0;
 const next=()=>{const set=CUT[n++];if(!set)return;
  Promise.all(set.map(k=>new Promise(r=>{const i=new Image();i.onload=()=>r([k,i]);i.onerror=()=>r(null);i.src=new URL(`./art/${k}.webp?v=${CUT_V}`,import.meta.url).href}))).then(got=>{
   const put=()=>{if(now()-drew<500)return setTimeout(put,400);if(got.every(Boolean))for(const[k,i]of got){IM[k]=i;COPY[k]=[];copy(k,0)}next()};put()})};
 next()}
/** Widths a drawing is painted at ahead of use, in screen pixels. */
const COPY_W=[224,448,896];
/**
 * A drawing is redrawn from its shapes every time it is painted, which is what
 * made a gift stutter while its big piece moved. Each is painted once at the
 * size it is needed and that copy is moved instead. The small copies are made
 * with the art; a bigger one the first time a gift needs it, and it is let go
 * with the gift.
 */
function copy(k,n){const i=IM[k],have=COPY[k]||(COPY[k]=[]);if(have[n])return have[n];try{const c=document.createElement('canvas');c.width=COPY_W[n];c.height=Math.max(1,Math.round(COPY_W[n]*i.height/i.width));const g=c.getContext('2d');g.drawImage(i,0,0,c.width,c.height);return have[n]=c}catch{return i/* the original is drawn instead */}}
function art(k,w){if(!x.getTransform||typeof document==='undefined')return IM[k];const m=x.getTransform(),px=w*Math.hypot(m.a,m.b);const n=COPY_W.findIndex(v=>px<=v);return n<0?IM[k]:copy(k,n)}
/** Lets go of the big copies between gifts. */
function dropCopies(){for(const k in COPY)COPY[k].length=Math.min(1,COPY[k].length);FROST=null;SMOKE=null}
/** A soft round light, painted once per colour. */
const LIGHT={};let lights=0;
function light(name,stops){if(LIGHT[name])return LIGHT[name];if(lights>=48){for(const k in LIGHT)delete LIGHT[k];lights=0}const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),v=g.createRadialGradient(128,128,0,128,128,128);for(const[at,col]of stops)v.addColorStop(at,col);g.fillStyle=v;g.fillRect(0,0,256,256);lights++;return LIGHT[name]=c}
/** The knock of a hit, 0..1: it swells over a few frames and settles, so nothing jumps between two of them. */
const knock=q=>q<0?0:q<.1?io(q/.1):1-out(u(q,.1,.6));
/** A hit's shudder, `q` seconds after it: starts and ends at rest, slow enough for every frame to follow. */
const shudder=(q,d)=>q<=0||q>=d?0:Math.sin(q*34)*(1-q/d)**2;
/** Decodes the art once. Resolves when every picture is ready to draw. */
export function loadGiftArt(){return loading||(loading=Promise.all(Object.entries(ART).map(([k,s])=>new Promise(r=>{const i=new Image();i.onload=()=>{IM[k]=i;copy(k,0);r()};i.onerror=()=>r();i.src=s}))).then(()=>{fetchCuts();loadSmallArt()}))}
// ---- drawing kit
function im(k,cx,cy,w,o=1,rot=0,sx=1,sy=1){if(o<=0||!IM[k])return;const i=art(k,w*Math.max(1,Math.abs(sx),Math.abs(sy))),h=w*IM[k].height/IM[k].width;x.save();x.globalAlpha*=cl(o);x.translate(cx,cy);if(rot)x.rotate(rot*Math.PI/180);x.scale(sx,sy);x.drawImage(i,-w/2,-h/2,w,h);x.restore()}
function glow(cx,cy,r,col,o=1){if(o<=0||r<=0)return;x.save();x.globalCompositeOperation='lighter';x.globalAlpha=cl(o);x.drawImage(light(col,[[0,col],[1,'rgba(0,0,0,0)']]),cx-r,cy-r,r*2,r*2);x.restore()}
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
function refl(k,cx,fy,w,o,sx=1){if(!IM[k]||o<=0)return;const i=art(k,w);const h=w*i.height/i.width;x.save();x.globalAlpha=cl(o*.22);x.translate(cx,fy+h*.36);x.scale(sx,-.72);x.drawImage(i,-w/2,-h/2,w,h);x.restore()}
function vign(o){if(BOXED)return;const g=x.createRadialGradient(W/2,H*.45,180,W/2,H*.45,560);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${.5*o})`);x.fillStyle=g;x.fillRect(0,0,W,H)}
const FX={heart:['255,90,130',[.5,1.6]],chocolate:['255,190,110',[1.1]],bouquet:['255,170,205',[1.2]],crown:['255,215,110',[.7,3.35]],magicRing:['190,150,255',[1.5]],spartans:['255,140,80',[1.89,2.74,3.59]],party:['170,150,255',[.7,.95,2.3,2.55,3.6]],moon:['150,190,255',[1.5,4.4,5.9]],champagne:['255,225,150',[1.35,3.3]],supercar:['255,110,80',[1.15,3]],smokeOut:['120,255,160',[]],nice:['255,90,170',[1.2]],iceOut:['150,215,255',[1.25,6.7]],gold10:['255,215,110',[.5]],ultimate:['255,215,110',[1.02]]};
// ---- the ten gifts
const G={
heart:{D:3.8,amt:1000,name:'Love Heart',tint:'90,0,30',f(t,o){const cx=W-128,cy=H-176;scrim(o,'60,0,22');dust(t,26,'#ff8fa8',o*.8);
 const b1=Math.sin(u(t,.55,.85)*Math.PI),b2=Math.sin(u(t,1,1.3)*Math.PI),beat=1+.2*(b1+b2);
 const drop=bounce(u(t,0,.55)),gone=u(t,1.55,1.85),s=beat*(1+gone*.9),a=1-gone,y=lerp(B-140,cy,drop);
 glow(cx,cy,170,'rgba(255,45,85,.55)',o*(.45+.5*(b1+b2))*a+ (gone>0&&gone<1?.9*(1-gone):0));
 for(const[t0]of[[.6],[1.05],[1.6]]){const p=u(t,t0,t0+.9);if(p>0&&p<1)ell(cx,cy+8,40+out(p)*200,(40+out(p)*200)*.42,'#ff7a98',(1-p)*.8,3)}
 floorLight(cx,cy+64,190,'255,70,110',o*a*drop);rays(cx,cy,230,t*.3,'rgba(255,80,120,.28)',o*a*u(t,.5,.9),12);if(a>0){refl('heart',cx,cy+62,104*s,a*drop);x.save();x.globalAlpha=.35*a*drop;x.fillStyle='#000';x.beginPath();x.ellipse(cx,cy+62,46*beat,8,0,0,7);x.fill();x.restore();const ro=o*a*u(t,.45,.8);orbit(cx,y+6,96*s,26*s,t,ro,0);im('heart',cx,y,104,a,0,s*(t<.55?1:1),s);orbit(cx,y+6,96*s,26*s,t,ro,1)}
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
  const b=back(u(t,t0+.55,t0+1.15),2.4);im(F[i%5],topx,topy,(40+rnd(i,5)*26)*b,o,(rnd(i,12)-.5)*34+sw*2.4);if(b>0&&b<1.02)glow(topx,topy,40,'rgba(255,220,235,.8)',o*(1-u(t,t0+.55,t0+1.3)))}
 for(let i=0;i<22;i++){const p=((t*.33+rnd(i,6))%1),st=u(t,1.1,1.6);const px=rnd(i,7)*W+Math.sin(p*7+i)*26,py=H-60-p*(H-B+70);im('petal',px,py,10+rnd(i,8)*8,o*st*(p>.75?(1-p)/.25:Math.min(1,p*6))*.95,p*500+i*30,1,Math.cos(p*9+i))}
 const bq=back(u(t,1.7,2.35),1.5);if(bq>0&&IM.bouquet){const by=lerp(H+90,H-138,bq)+Math.sin(t*2.1)*3;im('bouquet',W/2,by,150,o)}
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
champagne:{D:5.6,amt:75000,name:'Champagne',f(t,o){champagne(t,o)}},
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
 const TT=[1.75,2.6,3.45];let hit=0,sh=0;for(const T of TT){hit=Math.max(hit,Math.sin(out(u(t,T,T+.22))*Math.PI/2)*(1-io(u(t,T+.3,T+.62))));sh+=shudder(t-T-.14,.45)}
 x.save();x.translate(2*sh,3.5*sh);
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
supercar:{D:6.4,amt:250000,name:'Supercar',f(t,o){supercar(t,o)}},
party:{D:5.8,amt:300000,name:'Party Celebration',full:1,f(t,o){x.save();x.fillStyle=`rgba(10,6,30,${.42*o})`;x.fillRect(0,0,W,H);x.restore();
 x.save();x.globalCompositeOperation='lighter';const cols=['255,70,160','70,200,255','255,210,70','150,110,255'];for(let i=0;i<4;i++){const a=Math.sin(t*1.2+i*1.7)*.5+(i-1.5)*.32;x.globalAlpha=o*.3*u(t,.5,1.1);const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,`rgba(${cols[i]},.9)`);g.addColorStop(1,`rgba(${cols[i]},0)`);x.fillStyle=g;x.beginPath();x.moveTo(W/2,150);x.lineTo(W/2+Math.sin(a)*H-70,H);x.lineTo(W/2+Math.sin(a)*H+70,H);x.fill()}x.restore();
 const dy=lerp(-70,150,back(u(t,.15,.9),1.1))-inn(u(t,5,5.7))*260;disco(t,W/2,dy,44,o);
 for(const[px,dir,t0,s]of[[10,1,.7,1],[W-10,-1,.95,2],[10,1,2.3,3],[W-10,-1,2.55,4],[W/2,0,3.6,5]]){if(dir)confetti(t,t0,px,H-60,dir,64,s,58,1.15);else for(const side of[-1,1])confetti(t,t0,px,H-20,side,70,s+(side<0?9:19),40,1.3);glow(px,dir?H-70:H-30,200,'rgba(255,240,200,.9)',(1-u(t,t0,t0+.3))*(t>=t0))}
 const BL=['balloonA','balloonB','balloonC'];for(let i=0;i<7;i++){const p=u(t,.9+i*.42,4.4+i*.42);if(p<=0||p>=1||!IM[BL[i%3]])continue;const bx=W*(.1+rnd(i,20)*.8)+Math.sin(t*1.3+i*2)*16,by=lerp(H+70,-90,p),bw=46+rnd(i,21)*20;x.save();x.globalAlpha=o*.55;x.strokeStyle='#fff';x.lineWidth=1;x.beginPath();x.moveTo(bx,by+bw*.62);x.quadraticCurveTo(bx+Math.sin(t*2+i)*9,by+bw*1.2,bx-Math.sin(t*1.6+i)*6,by+bw*1.9);x.stroke();x.restore();im(BL[i%3],bx,by,bw,o,Math.sin(t*1.3+i*2)*5)}
 for(const[side,t0]of[[1,.7],[-1,.95]]){const inP=back(u(t,t0-.5,t0-.1),1.4)*(1-inn(u(t,5,5.6)));if(inP<=0)continue;const kick=Math.sin(u(t,t0,t0+.3)*Math.PI)*10;im('popper',(side>0?46:W-46)-side*kick,H-64+kick+(1-inP)*150,96,o,0,side,1)}
 for(let i=0;i<10;i++)glint(rnd(i,1)*W,80+rnd(i,2)*500,8+rnd(i,3)*10,o*Math.max(0,Math.sin(t*3+i*2.1))**4,t+i)}},
smokeOut:{D:8,amt:420000,name:'Smoke Out',full:1,f(t,o){smokeOut(t,o)}},
moon:{D:8.5,amt:500000,name:'To the Moon',full:1,f(t,o){toMoon(t,o)}},
iceOut:{D:8,amt:600000,name:'Ice Out',full:1,f(t,o){iceOut(t,o)}},
nice:{D:8,amt:690000,name:'Nice',full:1,f(t,o){nice(t,o)}},
gold10:{D:7.5,amt:750000,name:'Golden Screen',full:1,f(t,o){pile(t,o,96,.6,6.2,7.5,1)}},
ultimate:{D:8.5,amt:1000000,name:'Ultimate Celebration',full:1,f(t,o){const cx=W/2,cy=H*.474;x.fillStyle=`rgba(4,3,12,${.62*o})`;x.fillRect(0,0,W,H);
 const land=u(t,.2,1.05),ty=lerp(H+150,cy,back(land,1.1)),sh=shudder(t-1,.5);x.save();x.translate(3*sh,4*sh);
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
 const leave=inn(u(t,D-.7,D-.05));if(heavy&&IM.bars){const bp=back(u(t,3.35,4.15),1.25);if(bp>0){const bw=Math.min(250,W*.64),by=lerp(H+60,H-212,bp)+leave*(H*.5);glow(W/2,by,140,'rgba(255,214,100,.7)',o*u(t,3.6,4.2)*(1-leave));im('bars',W/2,by,bw,o);for(let i=0;i<3;i++)glint(W/2+(rnd(i,30)-.5)*bw*.8,by+(rnd(i,31)-.6)*bw*.4,9+rnd(i,32)*10,o*Math.max(0,Math.sin(t*4+i*1.9))**3*u(t,4,4.4)*(1-leave),t+i,'#fff6c8')}}
 for(const c of items){const p=(t-(c.land-c.fall))/c.fall;if(p<0)continue;const sz=34+rnd(c.i,6)*8;if(p<1){const yy=lerp(-40,c.py,p*p);for(let k=2;k>0;k--)coin(c.px,lerp(-40,c.py,Math.max(0,p-k*.04)**2),sz,o*.2,Math.cos(p*16+c.i));coin(c.px,yy,sz,o,Math.cos(p*16+c.i),p*120)}else{const q=t-c.land,bh=Math.abs(Math.sin(Math.min(q,.5)*Math.PI/.25))*10*Math.exp(-q*7);x.save();x.translate(c.px,c.py-bh+leave*(H-c.py+60));x.scale(1,.58);x.rotate((rnd(c.i,7)-.5)*.5);x.globalAlpha=o;x.fillStyle='#8f5a06';x.beginPath();x.arc(0,5,sz/2,0,7);x.fill();x.drawImage(art('coin',sz),-sz/2,-sz/2,sz,sz);x.restore();if(q<.25)glow(c.px,c.py,26,'rgba(255,240,180,.9)',(1-q/.25)*.8)}}
 for(let i=0;i<12;i++)glint(rnd(i,8)*W,H-20-rnd(i,9)*(heavy?170:90),7+rnd(i,10)*9,o*Math.max(0,Math.sin(t*3.2+i*1.3))**4*u(t,t0+.8,t0+1.6)*(1-leave),t+i,'#fff6c8')}

/** The gold ring round the Love Heart with its two small hearts: the far half, then (after the heart) the near half. */
function orbit(cx,cy,rx,ry,t,o,near){if(o<=0)return;x.save();x.globalAlpha=cl(o);x.translate(cx,cy);x.rotate(-.16);x.strokeStyle='#ffd24a';x.lineWidth=2;x.beginPath();x.ellipse(0,0,rx,ry,0,near?0:Math.PI,near?Math.PI:Math.PI*2);x.stroke();x.strokeStyle='rgba(255,246,200,.7)';x.lineWidth=.7;x.stroke();
 for(let i=0;i<2;i++){const a=t*2.3+i*Math.PI,sn=Math.sin(a);if(sn>=0!==!!near)continue;im('heart',Math.cos(a)*rx,sn*ry,15+4*sn,1,Math.cos(a)*14)}x.restore()}
/* The name band the bigger gifts carry. */
function ribbon(cx,cy,rb,o,c0,c1,tail,ink,label){if(rb<=0||o<=0)return;x.save();x.translate(cx,cy);x.scale(rb,1);x.globalAlpha=cl(o);const g=x.createLinearGradient(0,-16,0,16);g.addColorStop(0,c0);g.addColorStop(1,c1);x.fillStyle=tail;
 x.beginPath();x.moveTo(-150,-10);x.lineTo(-128,6);x.lineTo(-150,22);x.lineTo(-108,22);x.lineTo(-108,-10);x.fill();x.beginPath();x.moveTo(150,-10);x.lineTo(128,6);x.lineTo(150,22);x.lineTo(108,22);x.lineTo(108,-10);x.fill();
 x.fillStyle=g;x.beginPath();x.roundRect(-122,-17,244,34,6);x.fill();x.fillStyle=ink;x.font='800 15px Manrope, system-ui, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(NAME?label+'  ·  '+NAME:label,0,1);x.restore()}
function flame(cx,by,w,h,ph,o){if(o<=0||h<=0)return;x.save();x.globalCompositeOperation='lighter';x.globalAlpha=cl(o);const g=x.createLinearGradient(0,by,0,by-h);g.addColorStop(0,'rgba(255,240,170,.95)');g.addColorStop(.45,'rgba(255,150,40,.85)');g.addColorStop(1,'rgba(255,40,20,0)');x.fillStyle=g;
 const sw=Math.sin(ph)*w*.25;x.beginPath();x.moveTo(cx-w/2,by);x.quadraticCurveTo(cx-w*.45+sw*.3,by-h*.5,cx+sw,by-h);x.quadraticCurveTo(cx+w*.45+sw*.3,by-h*.5,cx+w/2,by);x.fill();x.restore()}
function neon(txt,cx,cy,size,col,o){if(o<=0)return;x.save();x.textAlign='center';x.textBaseline='middle';x.font=`800 ${size}px Manrope, system-ui, sans-serif`;x.globalCompositeOperation='lighter';x.lineJoin='round';
 for(const[lw,a]of[[size*.24,.1],[size*.13,.2],[size*.06,.5]]){x.globalAlpha=cl(o*a);x.strokeStyle=col;x.lineWidth=lw;x.strokeText(txt,cx,cy)}
 x.globalAlpha=cl(o);x.strokeStyle='#fff';x.lineWidth=Math.max(1.6,size*.024);x.strokeText(txt,cx,cy);x.restore()}

/* The picture helper turns in degrees; the newer gifts think in radians. */
const imr=(k,cx,cy,w,o,rot=0)=>im(k,cx,cy,w,o,rot*180/Math.PI);

/* Champagne: the bottle is shaken, the cork is fired at the glass, foam sprays and two flutes clink. */
function champagne(t,o){const cx=W-128,fy=H-104,T=1.35,T2=3.3;scrim(o,'44,32,6');dust(t,22,'#ffe9a8',o*.7);
 const sc=Math.min(1.3,(fy-8)/236);x.save();x.translate(cx,fy);x.scale(sc,sc);x.translate(-cx,-fy);
 const inP=back(u(t,0,.5),1.3),shake=t<T?u(t,.55,T):0,kick=t>=T?1-out(u(t,T,T+.35)):0,lean=u(t,2.3,2.9),
  bx=cx+10+Math.sin(t*46)*3*shake-lean*8,by=lerp(H+130,fy-58,inP)+kick*10,rot=-.2+Math.sin(t*38)*.07*shake+kick*.1-lean*.12,mx=bx+78*Math.sin(rot),my=by-78*Math.cos(rot);
 glow(cx,fy-70,170,'rgba(255,215,120,.45)',o*u(t,.4,1.2));floorLight(cx,fy+30,150,'255,215,120',o*inP);
 x.save();x.globalAlpha=.4*o*inP;x.fillStyle='#000';x.beginPath();x.ellipse(bx,fy+22,34,6,0,0,7);x.fill();x.restore();
 if(t>=T){x.save();for(let i=0;i<76;i++){const b=T+rnd(i,1)*2,life=.8+rnd(i,2)*.5,q=(t-b)/life;if(q<=0||q>=1)continue;const a=-Math.PI/2+rot+(rnd(i,3)-.5)*1.25,sp=150+rnd(i,4)*200,tt=q*life,px=mx+Math.cos(a)*sp*tt,py=my+Math.sin(a)*sp*tt+300*tt*tt;x.globalAlpha=cl(o*(1-q));x.fillStyle=i%3?'rgba(255,250,228,.95)':'rgba(255,224,140,.95)';x.beginPath();x.arc(px,py,1.6+rnd(i,5)*4.2,0,7);x.fill()}x.restore();
  glow(mx,my,26,'rgba(255,252,235,.9)',o*u(t,T,T+.15)*(1-u(t,T+1.9,T+2.5)));glow(mx,my,100,'rgba(255,250,220,.95)',(1-u(t,T,T+.25))*o)}
 imr('bottle',bx,by,54,o,rot);
 if(t<T)imr('cork',mx+7*Math.sin(rot),my-7*Math.cos(rot),19,o*inP,rot);
 else{const p=u(t,T,T+.5),kx=lerp(mx,cx-78,out(p)),ky=lerp(my,fy-196,out(p));if(p<1)imr('cork',kx,ky,lerp(19,190,p*p),o*(1-u(p,.82,1)),rot+p*7);
  const q=u(t,T+.42,T+.9);if(q>0&&q<1){ell(cx-78,fy-196,26+out(q)*130,26+out(q)*130,'#fff6d8',(1-q)*.9,3);glow(cx-78,fy-196,120,'rgba(255,248,220,.9)',(1-q)*.7*o)}}
 const gin=out(u(t,2.45,3.05)),tilt=Math.sin(u(t,3.05,3.3)*Math.PI/2)*(1-u(t,3.35,3.9))*.3;
 if(gin>0)for(const sgn of[-1,1]){const gx=cx-18+sgn*lerp(150,30,gin)+sgn*tilt*-22,gy=fy-150-Math.sin(u(t,3.0,3.6)*Math.PI)*8;imr('flute',gx,gy,40,o*cl(gin*1.5),sgn*(.12-tilt*1.4))}
 const c=u(t,T2,T2+.6);if(c>0&&c<1){ell(cx-18,fy-196,10+out(c)*70,10+out(c)*70,'#fff6d8',(1-c)*.9,2.5);glint(cx-18,fy-196,34*(1-c*.5),o*(1-c),t*2,'#fff6d8')}
 for(let i=0;i<8;i++)glint(cx+(rnd(i,6)-.5)*190,fy-60-rnd(i,7)*190,7+rnd(i,8)*11,o*Math.max(0,Math.sin(t*3.3+i*1.7))**4*u(t,T,T+.5),t+i,'#fff6c8')
 x.restore()}

/* Supercar: drifts in on smoke, revs with fire from the pipes, then launches and leaves the road burning. */
function supercar(t,o){const fy=H-92,cw=Math.min(250,W*.74),T=3,k=cw/220,carX=tb=>lerp(-cw,W/2,out(u(tb,0,1.15)))+inn(u(tb,T,T+.7))*(W+cw+PADX);
 scrim(o,'50,8,8');dust(t,18,'#ffb0a0',o*.6);
 const inP=u(t,0,1.15),go=u(t,T,T+.7),cxr=carX(t),rev=t>1.3&&t<T?1:0,pop=rev*Math.max(0,Math.sin((t-1.3)*Math.PI*2.4))**3,drift=(1-out(inP))*-.13+inn(go)*-.05,cy=fy-34+rev*Math.sin(t*36)*.9*(.4+.6*pop);
 floorLight(W/2,fy+18,330,'255,90,60',o*.6);x.save();x.globalAlpha=o*.55;x.fillStyle='rgba(0,0,0,.6)';x.fillRect(-PADX,fy+8,W+PADX*2,3);x.restore();
 const mk=o*(1-u(t,T+.9,T+2));if(mk>0){x.save();x.globalAlpha=mk*.55;x.strokeStyle='#0a0a0c';x.lineWidth=4;x.lineCap='round';for(const dy of[9,17]){x.beginPath();x.moveTo(-PADX,fy+dy);x.lineTo(Math.min(cxr-cw*.3,W/2-cw*.3),fy+dy);x.stroke()}x.restore()}
 if(go>0){const a=o*u(t,T,T+.25)*(1-u(t,T+1.3,T+2.9)),x1=Math.min(cxr-cw*.45,W+PADX);for(let i=0;i<34;i++){const px=W/2-cw*.3+i*18;if(px>x1)break;flame(px,fy+14,20,(16+rnd(i,2)*20)*(.7+.3*Math.sin(t*14+i*2.1)),t*9+i,a)}}
 x.save();for(let i=0;i<30;i++){const b=i<18?i/18*1.12:T+(i-18)/12*.55,q=(t-b)/1.5;if(q<=0||q>=1)continue;const sx=carX(b)-cw*.27,px=sx-26*q+(rnd(i,3)-.5)*22,py=fy+6-q*(34+rnd(i,4)*50),r=12+q*46;x.globalAlpha=cl(.4*(1-q)*o);x.fillStyle='rgba(226,226,232,1)';x.beginPath();x.arc(px,py,r,0,7);x.fill()}x.restore();
 const lit=u(t,1.2,1.45)*(1-u(t,T+.5,T+.7))*o;if(lit>0){x.save();x.globalCompositeOperation='lighter';x.translate(cxr+cw*.343,cy+cw*.057);const g=x.createLinearGradient(0,0,240,0);g.addColorStop(0,`rgba(255,246,200,${.55*lit})`);g.addColorStop(1,'rgba(255,246,200,0)');x.fillStyle=g;x.beginPath();x.moveTo(0,-3);x.lineTo(240,-58);x.lineTo(240,46);x.lineTo(0,4);x.fill();x.restore()}
 const fl=Math.max(pop,inn(go))*o;if(fl>0){x.save();x.translate(cxr-cw*.365,cy+cw*.013);x.rotate(-Math.PI/2);flame(0,0,13,(22+50*pop+90*go)*(.8+.2*Math.sin(t*40)),t*30,fl);x.restore()}
 x.save();x.globalAlpha=.45*o;x.fillStyle='#000';x.beginPath();x.ellipse(cxr,fy+12,cw*.46,7,0,0,7);x.fill();x.restore();
 imr('car',cxr,cy,cw,o,drift);
 x.save();x.translate(cxr,cy);x.rotate(drift);x.globalAlpha=cl(o);const spin=cxr/(17*k)+(rev?t*34:0)+(inP<1?t*10:0);
 for(const[wx,wy,wr]of[[-56*k,16.8*k,16.3*k],[56*k,21.2*k,15.4*k]]){x.save();x.translate(wx,wy);x.fillStyle='#0b0b0f';x.beginPath();x.arc(0,0,wr,0,7);x.fill();x.fillStyle='#17171c';x.beginPath();x.arc(0,0,wr*.74,0,7);x.fill();x.rotate(spin);x.strokeStyle='#f2b23a';x.lineWidth=wr*.07;x.beginPath();x.arc(0,0,wr*.74,0,7);x.stroke();x.lineWidth=wr*.15;for(let s5=0;s5<5;s5++){x.rotate(Math.PI*2/5);x.beginPath();x.moveTo(0,0);x.lineTo(wr*.72,0);x.stroke()}x.fillStyle='#ffd24a';x.beginPath();x.arc(0,0,wr*.17,0,7);x.fill();x.restore()}
 x.restore();
 glint(cxr+cw*.343,cy+cw*.057,16+8*Math.sin(t*9),lit,t,'#fff6c8');
 if(go>0&&go<1){x.save();x.globalCompositeOperation='lighter';x.strokeStyle='rgba(255,220,200,.7)';x.lineCap='round';for(let i=0;i<14;i++){const ly=fy-120+rnd(i,6)*130,lx=((rnd(i,7)*W*2-t*1400)%(W+200)+W+200)%(W+200)-100;x.globalAlpha=o*go*(1-go)*3*rnd(i,8);x.lineWidth=1+rnd(i,9)*2;x.beginPath();x.moveTo(lx,ly);x.lineTo(lx+60+rnd(i,10)*90,ly);x.stroke()}x.restore()}
 for(let i=0;i<6;i++)glint(W/2+(rnd(i,11)-.5)*300,fy-40-rnd(i,12)*130,7+rnd(i,13)*9,o*Math.max(0,Math.sin(t*3.2+i*1.9))**4,t+i,'#ffe3d6')}

/* Smoke Out: green smoke rolls up the screen, lasers sweep through it and snacks rain down. */
let SMOKE=null;
function smokeOut(t,o){const fill=u(t,.2,2.4),a=o*(1-u(t,6.5,7.6)),big=W>600?1.5:1,L=Math.hypot(W,H);
 x.fillStyle=`rgba(3,14,8,${.5*a*u(t,0,.8)})`;x.fillRect(0,0,W,H);
 const lz=a*u(t,1.1,1.7);if(lz>0){x.save();x.globalCompositeOperation='lighter';x.lineCap='round';for(let i=0;i<7;i++){const left=i%2,ox=i<4?(left?0:W):W*(.15+.7*rnd(i,91)),oy=i<4?0:H,base=i<4?(left?.95:Math.PI-.95):-Math.PI/2,ang=base+Math.sin(t*(.8+rnd(i,92)*.9)+i*1.7)*.55,col=i%3===2?'255,80,220':'90,255,140';
   for(const[lw,al]of[[16,.06],[6,.15],[1.6,.85]]){x.strokeStyle=`rgba(${col},${al*lz})`;x.lineWidth=lw;x.beginPath();x.moveTo(ox,oy);x.lineTo(ox+Math.cos(ang)*L,oy+Math.sin(ang)*L);x.stroke()}}x.restore()}
 /* The smoke is soft, so it is painted at half size on its own sheet and laid over the picture in one go. */
 const puff=light('smoke',[[0,'rgba(170,235,185,1)'],[.6,'rgba(120,190,140,.5)'],[1,'rgba(120,190,140,0)']]);let g=x;
 try{const sw=Math.ceil(W/2),sh=Math.ceil(H/2);if(!SMOKE)SMOKE=document.createElement('canvas');if(SMOKE.width!==sw||SMOKE.height!==sh){SMOKE.width=sw;SMOKE.height=sh}g=SMOKE.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,sw,sh);g.setTransform(.5,0,0,.5,0,0)}catch{g=x/* painted straight onto the picture instead */}
 for(let i=0;i<34;i++){const yy=(t*(.03+rnd(i,93)*.05)+rnd(i,94))%1,px=W*(rnd(i,95)*1.2-.1)+Math.sin(t*.6+i)*30,py=H*(1.1-yy*1.3*fill),r=(90+rnd(i,96)*110)*big*(.6+yy*.8),al=.34*a*fill*Math.sin(Math.min(1,yy*1.2)*Math.PI);if(al<=0)continue;
  g.globalAlpha=cl(al);g.drawImage(puff,px-r,py-r,r*2,r*2)}g.globalAlpha=1;
 if(g!==x)x.drawImage(SMOKE,0,0,SMOKE.width*2,SMOKE.height*2);
 for(let i=0;i<28;i++){const t0=1.9+rnd(i,97)*4.1,p=(t-t0)/(1.5+rnd(i,99)*.7);if(p<=0||p>=1)continue;imr(['pizza','donut','cookie'][i%3],W*(.06+((i*.618+.4)%1)*.88)+Math.sin(p*4+i)*14,lerp(-60,H+60,p),(46+rnd(i,100)*34)*big,a,rnd(i,101)*6+p*(rnd(i,102)-.5)*8)}
 ribbon(W/2,H*.82,back(u(t,1.4,2),1.2)*(1-u(t,6.2,6.55)),o,'#eafff0','#59d98a','#15703c','#06301a','SMOKE OUT');
 for(let i=0;i<10;i++)glint(rnd(i,103)*W,rnd(i,104)*H,7+rnd(i,105)*9,a*fill*Math.max(0,Math.sin(t*3+i*1.7))**4,t+i,'#d8ffe4')}

/* Nice: a neon sign flickers on, kisses are stamped all over the glass and flames run along the bottom. */
function nice(t,o){const cx=W/2,cy=H*.36,a=o*(1-u(t,7.1,7.7)),big=W>600?1.4:1;
 x.fillStyle=`rgba(26,2,20,${.55*a*u(t,0,.6)})`;x.fillRect(0,0,W,H);glow(cx,cy,300*big,'rgba(255,60,150,.35)',a*u(t,.3,1.2));
 const fl=a*u(t,.9,1.6);if(fl>0)for(let i=0;i<Math.ceil(W/26)+1;i++)flame(i*26,H+6,56,(70+rnd(i,101)*90+Math.sin(t*7+i*1.9)*26)*big*fl,t*5+i,fl*.9);
 for(let i=0;i<14;i++){const yy=(t*(.12+rnd(i,108)*.1)+rnd(i,109))%1;imr('heart',W*rnd(i,110)+Math.sin(t*1.4+i)*16,H*(1.05-yy*1.1),(18+rnd(i,111)*20)*big,a*.8*Math.sin(yy*Math.PI)*u(t,1,1.8))}
 for(let i=0;i<18;i++){const t0=1.5+i*.26+rnd(i,102)*.1,p=u(t,t0,t0+.22);if(p<=0)continue;const px=W*(.1+((i*.7549+.13)%1)*.8),py=H*(.08+((i*.5698+.31)%1)*.74),sz=(72+rnd(i,105)*60)*big;
  imr('lips',px,py,sz*lerp(2.2,1,out(p)),a*cl(p*1.5)*.92,(rnd(i,106)-.5)*.9);const q=(t-t0-.22)/.5;if(q>0&&q<1)ell(px,py,sz*.5+out(q)*40,(sz*.5+out(q)*40)*.6,'#ff7ab8',(1-q)*.8*a,2)}
 const on=t<.35?0:t<1.2?(rnd(Math.floor(t*22),107)>.4?1:.15):.92+.08*Math.sin(t*9);neon('NICE',cx,cy,96*big,'#ff3d9a',a*on);if(NAME)neon(NAME,cx,cy+66*big,22*big,'#5ce1ff',a*on*u(t,1.3,1.7));
 for(let i=0;i<10;i++)glint(rnd(i,112)*W,rnd(i,113)*H*.8,7+rnd(i,114)*10,a*Math.max(0,Math.sin(t*3.1+i*1.7))**4*u(t,1.2,1.8),t+i,'#ffd6ea')}

/* To the Moon: a rocket lights its engines, shakes the screen and lifts off,
   flies through the stars to the moon, lands on it and plants a flag. */
function toMoon(t,o){const cx=W/2,big=W>600?1.2:1,a=o*(1-u(t,7.9,8.5)),L=1.5,A=4.4,S=5.9;
 const s1=a*(1-u(t,A-.05,A+.12)),s2=a*u(t,A,A+.25),sky=u(t,0,.6);
 x.fillStyle=`rgba(4,6,22,${.74*a*sky})`;x.fillRect(0,0,W,H);
 /* Stars. In flight they run down the screen as streaks; on the moon they stand still. */
 const r1=u(t,L,L+.9),v=t<A?r1:0,dist=t<A?(.45*r1*r1+Math.max(0,t-L-.9))*H*.85:0;
 x.fillStyle='#fff';for(let i=0;i<64;i++){const z=.3+rnd(i,201)*.7,sx=rnd(i,202)*W,sy=(rnd(i,203)*H+dist*z)%H,sz=.7+z*1.1,len=v*z*30;if(t>=A&&sy>H-210*big)continue;
  x.globalAlpha=cl(a*sky*(.35+z*.6)*(v>0?1-v*.35:.6+.4*Math.sin(t*2.4+i)));x.fillRect(sx-sz/2,sy-len,sz,len+sz)}x.globalAlpha=1;
 if(s1>0){const rise=io(u(t,L,L+1.3)),far=inn(u(t,3.2,A)),k=lerp(1,.3,far),rw=92*big*k,rh=rw*2;
  const my=H*.17,ms=26*big*Math.pow(9,u(t,2.5,A)),mo=s1*u(t,2.5,3);glow(cx,my,ms*1.5,'rgba(170,200,255,.5)',mo);im('moon',cx,my,ms,mo);
  const rum=shudder(t-.5,2.4)*3.2+Math.sin(t*61)*1.4*u(t,.5,L)*(1-u(t,L+.4,L+1.6));
  const ry=lerp(lerp(H-118*big,H*.54,rise),my+ms*.45+rh*.3,far)+Math.sin(t*2.3)*5*rise*(1-far),rx=cx+rum+Math.sin(t*1.7)*4*rise*(1-far),base=ry+rh*.44;
  /* Launch smoke: it rolls out to both sides and drops away as the rocket climbs. */
  const puff=light('moonsmoke',[[0,'rgba(240,243,252,.95)'],[.55,'rgba(204,210,228,.5)'],[1,'rgba(204,210,228,0)']]);
  if(t<L+1.4)for(let i=0;i<16;i++){const t0=.35+i*.08,q=u(t,t0,t0+1.7);if(q<=0||q>=1)continue;const e=out(q),side=i%2?1:-1,pr=(22+rnd(i,204)*36)*big*(.4+e*.9),px=cx+side*(12+rnd(i,205)*160*big)*e,py=H-14*big-rnd(i,206)*50*big*e+rise*H*.9;
   x.globalAlpha=cl(Math.sin(q*Math.PI)*.8*s1);x.drawImage(puff,px-pr,py-pr,pr*2,pr*2)}x.globalAlpha=1;
  /* The trail the rocket leaves behind it in flight. */
  if(rise>0)for(let i=0;i<9;i++){const f=(t*1.5+rnd(i,207))%1,pr=(10+f*30)*big*k;x.globalAlpha=cl((1-f)*.34*s1*rise);x.drawImage(puff,rx+(rnd(i,208)-.5)*18*k-pr,base+30*k+f*H*.42-pr,pr*2,pr*2)}x.globalAlpha=1;
  const fire=u(t,.5,1.1),fl=(38+96*u(t,.9,1.7)+Math.sin(t*41)*12)*big*k;glow(rx,base+10*k,84*big*k,'rgba(255,170,70,.6)',s1*fire);
  x.save();x.translate(rx,base);x.scale(1,-1);flame(0,0,36*big*k,fl,t*31,s1*fire);flame(0,0,18*big*k,fl*.62,t*37+1,s1*fire);x.restore();
  imr('rocket',rx,ry,rw,s1,Math.sin(t*2.1)*.03*rise*(1-far))}
 if(s2>0){const gy=H-200*big,Rg=Math.max(W*1.1,700),rw=78*big,rh=rw*2,rx=cx-W*.12,fx=rx+94*big;
  const surf=dx=>gy+Rg-Math.sqrt(Rg*Rg-dx*dx),land=out(u(t,A+.15,S)),down=t>=S,ry=lerp(-rh*.6,surf(rx-cx)-rh*.44+5,land);
  glow(W*.8,H*.2,64*big,'rgba(90,160,255,.4)',s2);im('earth',W*.8,H*.2,58*big,s2,-18);
  glow(cx,gy+20,W*.62,'rgba(160,190,255,.22)',s2);
  /* The ground: the top of the moon, with a few craters. */
  x.save();x.globalAlpha=cl(s2);const g=x.createLinearGradient(0,gy,0,gy+230*big);g.addColorStop(0,'#eef1f8');g.addColorStop(.3,'#bcc3d4');g.addColorStop(1,'#5f6880');x.fillStyle=g;x.beginPath();x.arc(cx,gy+Rg,Rg,0,7);x.fill();
  for(let i=0;i<7;i++){const dx=(rnd(i,211)-.5)*W*.96,dy=26*big+rnd(i,212)*150*big,cw=(16+rnd(i,213)*34)*big,ch=cw*.3,cy2=surf(dx)+dy;x.fillStyle='rgba(84,92,116,.42)';x.beginPath();x.ellipse(cx+dx,cy2,cw,ch,0,0,7);x.fill();
   x.strokeStyle='rgba(255,255,255,.4)';x.lineWidth=1.4;x.beginPath();x.ellipse(cx+dx,cy2,cw,ch,0,.15,2.99);x.stroke()}x.restore();
  /* The flag goes up beside the rocket once it has landed. */
  const pole=out(u(t,S+.3,S+.7))*104*big,open=out(u(t,S+.55,S+1.05)),fb=surf(fx-cx)+4;
  if(pole>0){x.save();x.globalAlpha=cl(s2);x.strokeStyle='#e4e9f4';x.lineWidth=3*big;x.lineCap='round';x.beginPath();x.moveTo(fx,fb);x.lineTo(fx,fb-pole);x.stroke();
   if(open>0){const fw=66*big*open,fh=40*big,top=fb-pole+3*big,wave=p=>Math.sin(t*5-p*5)*4*big*p;x.fillStyle='#ff4d5e';x.beginPath();x.moveTo(fx,top);for(let p=0;p<=1.001;p+=.125)x.lineTo(fx+fw*p,top+wave(p));for(let p=1;p>=-.001;p-=.125)x.lineTo(fx+fw*p,top+fh+wave(p));x.fill();
    x.fillStyle='#fff';x.globalAlpha=cl(s2*open);x.beginPath();for(let j=0;j<10;j++){const an=-Math.PI/2+j*Math.PI/5,rr=(j%2?4.6:11)*big;x.lineTo(fx+fw*.5+Math.cos(an)*rr,top+fh*.5+wave(.5)+Math.sin(an)*rr)}x.fill()}x.restore()}
  /* The rocket comes down on its flame and throws up dust as it touches. */
  const burn=1-u(t,S-.05,S+.2),base=ry+rh*.44;if(burn>0){glow(rx,base+8,70*big,'rgba(255,170,70,.55)',s2*burn);x.save();x.translate(rx,base);x.scale(1,-1);flame(0,0,30*big,(30+90*(1-land)+Math.sin(t*41)*8)*big,t*31,s2*burn);x.restore()}
  imr('rocket',rx+shudder(t-S,.5)*3,ry,rw,s2,down?0:Math.sin(t*6)*.05*(1-land));
  if(down){const dust=light('moondust',[[0,'rgba(236,239,248,.9)'],[.6,'rgba(200,206,222,.4)'],[1,'rgba(200,206,222,0)']]),q=u(t,S,S+1.5),e=out(q);if(q<1)for(let i=0;i<12;i++){const side=i%2?1:-1,pr=(12+rnd(i,214)*24)*big*(.5+e),px=rx+side*(16+rnd(i,215)*130*big)*e,py=base-rnd(i,216)*34*big*e;
    x.globalAlpha=cl((1-q)*.8*s2);x.drawImage(dust,px-pr,py-pr,pr*2,pr*2)}x.globalAlpha=1}
  const ty=Math.max(64*big,gy-330*big),on=u(t,S+.5,S+.95);neon('TO THE MOON',cx,ty,52*big,'#6fbcff',s2*on);if(NAME)neon(NAME,cx,ty+56*big,30*big,'#ffd36a',s2*u(t,S+.8,S+1.2));
  for(let i=0;i<8;i++)glint(rnd(i,217)*W,rnd(i,218)*(gy-40),6+rnd(i,219)*9,s2*Math.max(0,Math.sin(t*3.1+i*1.7))**4*on,t+i,'#dcecff')}
 /* The flash as the rocket reaches the moon. */
 const fz=t<A?u(t,A-.16,A):1-u(t,A,A+.5);if(fz>0&&t>A-.16){x.fillStyle=`rgba(232,242,255,${.85*fz*a})`;x.fillRect(0,0,W,H)}}

/* Ice Out: the screen frosts over from its edges, a diamond bursts, and the
   pieces are thrown at the glass. Each one cracks it and drops away; at the
   end the whole sheet of ice breaks and falls. */
let FROST=null;
function fern(sx,sy,a,L,d,sd){let px=sx,py=sy,ang=a;const steps=Math.max(2,Math.round(L/11));x.moveTo(px,py);
 for(let k=1;k<=steps;k++){ang+=(rnd(sd+k,81)-.5)*.22;const nx=px+Math.cos(ang)*L/steps,ny=py+Math.sin(ang)*L/steps;x.lineTo(nx,ny);
  if(k<steps&&rnd(sd+k,82)>.18){const f=k/steps,bl=L*(.2+rnd(sd+k,83)*.26)*(1-f*.65);for(const sgn of[-1,1]){if(rnd(sd+k,84+sgn)<.2)continue;const ba=ang+sgn*(.75+rnd(sd+k,86+sgn)*.5);
    if(d<1&&bl>16){fern(nx,ny,ba,bl,d+1,sd*7+k*13+sgn);x.moveTo(nx,ny)}else{x.moveTo(nx,ny);x.lineTo(nx+Math.cos(ba)*bl,ny+Math.sin(ba)*bl);x.moveTo(nx,ny)}}}
  px=nx;py=ny}}
function ferns(p,o,deep){const N=Math.max(18,Math.round((W+H)/56)),reach=Math.min(W,H);x.save();x.globalCompositeOperation='lighter';x.lineCap='round';x.lineJoin='round';
 for(let pass=0;pass<2;pass++){x.beginPath();
  for(let i=0;i<N;i++){const side=i%4,q=rnd(i,1),L=(reach*.1+rnd(i,2)*reach*.2)*p;let sx,sy,a;
   if(side===0){sx=q*W;sy=0;a=Math.PI/2}else if(side===1){sx=W;sy=q*H;a=Math.PI}else if(side===2){sx=q*W;sy=H;a=-Math.PI/2}else{sx=0;sy=q*H;a=0}
   fern(sx,sy,a+(rnd(i,3)-.5)*1.1,L,pass&&deep?0:2,i*17)}
  for(let c=0;c<4;c++){const sx=c%2?W:0,sy=c<2?0:H,to=Math.atan2(H/2-sy,W/2-sx);for(let k=0;k<4;k++)fern(sx,sy,to+(k-1.5)*.36+(rnd(c*4+k,4)-.5)*.2,reach*(.26+rnd(c*4+k,5)*.2)*p,pass&&deep?0:2,900+c*40+k)}
  x.strokeStyle=pass?`rgba(238,251,255,${.72*o})`:`rgba(120,200,255,${.22*o})`;x.lineWidth=pass?1:3.4;x.stroke()}
 x.restore();
 for(const[a,b,c,d2]of[[0,0,0,1],[0,H,0,-1],[0,0,1,0],[W,0,-1,0]]){const wd=reach*.1*p,g=x.createLinearGradient(a,b,a+c*wd,b+d2*wd);g.addColorStop(0,`rgba(226,246,255,${.55*o*p})`);g.addColorStop(1,'rgba(226,246,255,0)');x.fillStyle=g;x.fillRect(0,0,W,H)}}
function frost(p,o){if(p<=0||o<=0)return;
 if(!FROST||FROST.w!==W||FROST.h!==H){const c=document.createElement('canvas');c.width=Math.ceil(W*2);c.height=Math.ceil(H*2);const keep=x;x=c.getContext('2d');x.scale(2,2);ferns(1,1,true);x=keep;FROST={c,w:W,h:H}}
 if(p<1){/* It creeps in from the edges: the finished ice, with a clear middle that closes. */const m=FROST.m||(FROST.m=document.createElement('canvas'));if(m.width!==Math.ceil(W)||m.height!==Math.ceil(H)){m.width=Math.ceil(W);m.height=Math.ceil(H)}const g=m.getContext('2d'),R=Math.hypot(W,H)/2,far=R*(1.05-.95*p);g.globalCompositeOperation='copy';g.drawImage(FROST.c,0,0,W,H);g.globalCompositeOperation='destination-out';const v=g.createRadialGradient(W/2,H/2,Math.max(0,far-R*.3),W/2,H/2,far);v.addColorStop(0,'#000');v.addColorStop(1,'rgba(0,0,0,0)');g.globalAlpha=1-u(p,.85,1);g.fillStyle=v;g.fillRect(0,0,W,H);g.globalAlpha=1;x.save();x.globalCompositeOperation='lighter';x.globalAlpha=cl(o);x.drawImage(m,0,0,W,H);x.restore();return}
 x.save();x.globalCompositeOperation='lighter';x.globalAlpha=cl(o);x.drawImage(FROST.c,0,0,W,H);x.restore()}
function crack(cx,cy,i,q,o){const g=out(u(q,0,.18));if(g<=0||o<=0)return;const n=8,pts=[];x.save();x.lineJoin='round';x.lineCap='round';
 for(let pass=0;pass<2;pass++){x.beginPath();for(let r=0;r<n;r++){const a=r/n*Math.PI*2+rnd(i*9+r,21)*.6,L=(44+rnd(i*9+r,22)*96)*g;let px=cx,py=cy;x.moveTo(px,py);
   for(let k=1;k<=4;k++){const f=k/4,j=(rnd(i*9+r,23+k)-.5)*16*f;px=cx+Math.cos(a)*L*f-Math.sin(a)*j;py=cy+Math.sin(a)*L*f+Math.cos(a)*j;x.lineTo(px,py);if(!pass&&(k===1||k===2))pts.push([r,k,px,py])}}
  if(pass)for(const k of[1,2]){const ring=pts.filter(v=>v[1]===k);ring.forEach((v,idx)=>{const w=ring[(idx+1)%ring.length];if(rnd(i*7+idx,30+k)>.25){x.moveTo(v[2],v[3]);x.lineTo(w[2],w[3])}})}
  x.strokeStyle=pass?`rgba(255,255,255,${.9*o})`:`rgba(90,180,255,${.4*o})`;x.lineWidth=pass?1.3:4;x.stroke()}
 x.restore()}
function iceOut(t,o){const cx=W/2,cy=H*.4,TS=6.7,gone=1-u(t,TS,TS+.3),grow=out(u(t,0,1.3)),big=W>600?1.35:1,ND=14,FL=.5;
 let sh=0;for(let i=0;i<ND;i++){const q=t-(1.3+i*.34+rnd(i,11)*.1)-FL;sh+=shudder(q,.3)*.45}sh+=shudder(t-TS,.45);
 x.save();x.translate(2*sh,3*sh);
 x.fillStyle=`rgba(4,10,22,${.3*o*gone})`;x.fillRect(-8,-8,W+16,H+16);x.fillStyle=`rgba(60,150,235,${.16*o*grow*gone})`;x.fillRect(-8,-8,W+16,H+16);
 const v=x.createRadialGradient(cx,H*.45,Math.min(W,H)*.22,cx,H*.45,Math.hypot(W,H)*.6);v.addColorStop(0,'rgba(200,235,255,0)');v.addColorStop(1,`rgba(214,242,255,${.42*o*grow*gone})`);x.fillStyle=v;x.fillRect(-8,-8,W+16,H+16);
 frost(grow,o*gone);
 const ms=back(u(t,.25,.85),1.4)*(1-inn(u(t,1.12,1.32)));if(ms>0){rays(cx,cy,260,t*.6,'rgba(170,225,255,.5)',o*ms,14);glow(cx,cy,190,'rgba(130,205,255,.8)',o*ms);imr('diamond',cx,cy,170*ms,o,Math.sin(t*3)*.08);for(let i=0;i<5;i++)glint(cx+(rnd(i,40)-.5)*150,cy+(rnd(i,41)-.5)*110,10+rnd(i,42)*12,o*ms*Math.max(0,Math.sin(t*6+i*2))**3,t+i,'#eaf8ff')}
 if(t>1.2&&t<1.6)glow(cx,cy,320,'rgba(225,246,255,.95)',(1-u(t,1.2,1.6))*o);
 for(let i=0;i<ND;i++){const t0=1.3+i*.34+rnd(i,11)*.1,q=t-t0-FL;if(q<0)continue;crack(W*(.12+rnd(i,12)*.76),H*(.14+rnd(i,13)*.6),i,q,o*gone)}
 for(let i=0;i<ND;i++){const t0=1.3+i*.34+rnd(i,11)*.1,p=(t-t0)/FL;if(p<0)continue;const tx=W*(.12+rnd(i,12)*.76),ty=H*(.14+rnd(i,13)*.6),sz=(112+rnd(i,14)*88)*big,sx=cx+(rnd(i,15)-.5)*40,r0=rnd(i,16)*6;
  if(p<1){for(let k=3;k>0;k--){const pp=Math.max(0,p-k*.05);imr('diamond',lerp(sx,tx,out(pp)),lerp(cy,ty,out(pp)),sz*(.06+.94*pp**3),o*.16,r0+(1-pp)*5)}
   glow(lerp(sx,tx,out(p)),lerp(cy,ty,out(p)),sz*(.1+.7*p**3),'rgba(150,215,255,.6)',o*.7);imr('diamond',lerp(sx,tx,out(p)),lerp(cy,ty,out(p)),sz*(.06+.94*p**3),o,r0+(1-p)*5)}
  else{const q=t-t0-FL;if(q<.2)glow(tx,ty,sz*1.25,'rgba(225,246,255,.95)',(1-q/.2)*.85*o);
   if(q<.8){x.save();x.globalAlpha=cl(o*(1-q/.8));x.fillStyle='rgba(228,246,255,.95)';for(let k=0;k<9;k++){const a=k/9*Math.PI*2+rnd(i*5+k,50),sp=110+rnd(i*5+k,51)*230,px=tx+Math.cos(a)*sp*q,py=ty+Math.sin(a)*sp*q+520*q*q,ss=4+rnd(i*5+k,52)*7,ra=a+q*9;x.beginPath();x.moveTo(px+Math.cos(ra)*ss,py+Math.sin(ra)*ss);x.lineTo(px+Math.cos(ra+2.2)*ss*.7,py+Math.sin(ra+2.2)*ss*.7);x.lineTo(px+Math.cos(ra+4)*ss*.8,py+Math.sin(ra+4)*ss*.8);x.fill()}x.restore()}
   const a=o*(1-u(q,.75,1.2));if(a>0)imr('diamond',tx+(rnd(i,17)-.5)*130*q,ty-70*q+760*q*q,sz*(1-.22*u(q,0,.3)),a,r0+(rnd(i,18)-.5)*7*q)}}
 ribbon(cx,H*.82,back(u(t,1.5,2.1),1.2)*(1-u(t,TS-.35,TS)),o,'#f2fbff','#7cc4f7','#24639f','#0b2a4a','ICE OUT');
 for(let i=0;i<12;i++)glint(rnd(i,60)*W,rnd(i,61)*H,7+rnd(i,62)*10,o*gone*grow*Math.max(0,Math.sin(t*3.1+i*1.7))**4,t+i,'#eaf8ff');
 if(t>=TS){const q=t-TS;if(q<.3){x.fillStyle=`rgba(225,246,255,${.4*(1-q/.3)*o})`;x.fillRect(-8,-8,W+16,H+16)}
  const a=cl(1-u(q,.55,1.1))*o;if(a>0){x.save();x.globalAlpha=a;x.lineJoin='round';for(let i=0;i<26;i++){const px=rnd(i,70)*W+(rnd(i,71)-.5)*60*q,py=rnd(i,72)*H+(180+rnd(i,73)*240)*q+1100*q*q*(.6+rnd(i,74)*.6),ss=(22+rnd(i,75)*46)*big,ra=rnd(i,76)*6+q*(rnd(i,77)-.5)*8;x.beginPath();x.moveTo(px+Math.cos(ra)*ss,py+Math.sin(ra)*ss);x.lineTo(px+Math.cos(ra+1.9)*ss*.75,py+Math.sin(ra+1.9)*ss*.75);x.lineTo(px+Math.cos(ra+3.6)*ss*.9,py+Math.sin(ra+3.6)*ss*.9);x.lineTo(px+Math.cos(ra+5)*ss*.6,py+Math.sin(ra+5)*ss*.6);x.closePath();x.fillStyle='rgba(190,230,255,.42)';x.fill();x.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=1.2;x.stroke()}x.restore()}}
 x.restore()}

/* The small gifts fly from the heart button (flySmall). Asked for here, one rises up the middle of its box: a stream overlay has no button. */
for(const k of SMALL_KEYS)G[k]={D:SMALL_SECONDS[k],small:true};

/** Seconds each gift plays for. */
export const GIFT_SECONDS=Object.fromEntries(Object.entries(G).map(([k,g])=>[k,g.D]));
export const GIFT_KEYS=Object.keys(G);
/* A gift that was replaced: an app or a page that has not updated yet still asks for it by its old name. */
const OLD_KEYS={gold3:'moon'};

/**
 * Draws gift `key`, `t` seconds in, onto `ctx` for a canvas `w` x `h` CSS px.
 * `opts.name` is the sender (shown on the Ultimate ribbon); `opts.target` is
 * the middle of the streamer's picture in canvas CSS px (where the crown lands);
 * `opts.lift` is how much of the foot is covered, which the small gifts clear.
 * `opts.boxed` is for a box inside a bigger picture (a stream overlay): the
 * picture under it is not dimmed and the drawing fades out at the box's edges.
 */
/** Small gifts drawn with their anchor here, in design units (the rest sit at the right). */
const CENTRED={bouquet:1,spartans:1,supercar:1};
/**
 * Centre stage, for a wide player: a small gift plays big in the middle of the
 * picture over a dimmed frame. The four full-screen gifts are unchanged.
 */
function drawStage(g,key,t,w,h,opts){const k=opts.boxed?Math.min(h/270,w/300):h/270;W=w/k;H=h*.6/k+160;B=H-281;
 const fx=CENTRED[key]?W/2:W-130,tx=w/2-fx*k;PADX=Math.abs(tx)/k+40;
 NAME=String(opts.name||'').toUpperCase().slice(0,14);TARGET=opts.target?{x:(opts.target.x-tx)/k,y:opts.target.y/k}:{x:(34-tx)/k,y:40/k};
 x.save();x.clearRect(0,0,w,h);
 const o=fd(t,0,g.D-.02,.4);const [tint,hits]=FX[key];let pn=0;for(const hh of hits)if(t>=hh)pn=Math.max(pn,knock(t-hh));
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

export function drawGift(ctx,key,t,w,h,opts={}){key=OLD_KEYS[key]||key;const g=G[key];if(!g)return;x=ctx;if(g.small){x.clearRect(0,0,w,h);const size=Math.min(w,h)*.26;drawSmall(x,key,t,{from:{x:w/2+size*.25,y:h-size*.7},rise:h-size*2,size});return}drew=now();BOXED=!!opts.boxed;try{if(g.full)drawFull(g,key,t,w,h,opts);else if(BOXED||w>h)drawStage(g,key,t,w,h,opts);else drawHalf(g,key,t,w,h,opts);fadeOut((g.D-.02-t)/FADE_OUT,w,h);if(BOXED)feather(w,h)}finally{BOXED=false}}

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
 const o=fd(t,0,g.D-.02,.4);const [tint,hits]=FX[key];let pn=0;for(const hh of hits)if(t>=hh)pn=Math.max(pn,knock(t-hh));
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
 const o=fd(t,0,g.D-.02,.4);const [tint,hits]=FX[key];let pn=0;for(const hh of hits)if(t>=hh)pn=Math.max(pn,knock(t-hh));
 vign(o);
 x.save();const pz=1+pn*.035;x.translate(W/2,H/2);x.scale(pz,pz);x.translate(-W/2,-H/2);g.f(t,o);x.restore();
 bokeh(t,tint,o,true);for(const hh of hits)if(t>=hh&&t<hh+.22){x.fillStyle=`rgba(${tint},${.16*(1-u(t,hh,hh+.22))})`;x.fillRect(0,0,W,H)}
 x.restore()}

/** For anyone who asked for less motion: the moment of each gift that is held as a still picture. */
const STILL={heart:1.4,chocolate:2,bouquet:2.1,crown:1.6,magicRing:2.4,spartans:2.8,party:1.9,moon:7.2,champagne:2.1,supercar:2,smokeOut:3.6,nice:3.2,iceOut:3.6,gold10:1.4,ultimate:1.9};
/** The most one frame moves a gift on, and the gap between frames that means the page was put away. */
const STEP_MS=100,AWAY_MS=4000;
/** The most pixels a gift is drawn with, a phone screen at full sharpness. A big window is drawn a little softer instead of slower. */
const MAX_PIXELS=2.2e6;
/** A device that cannot keep up at this gap between frames gets fewer pixels, down to EASE_MIN of them per side. */
const SLOW_MS=21,EASE_FRAMES=14,EASE_MIN=.6;
let ease=1;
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
export function playGift(canvas,key,opts={}){let raf=0,stopped=false,finish;const done=new Promise(r=>{finish=r});key=OLD_KEYS[key]||key;const g=G[key];
 if(!g||!canvas.getContext){finish();return{done,stop(){},seconds:0}}
 const calm=opts.calm===true;
 const seconds=calm?GIFT_STILL_SECONDS:g.D;
 // The drawing is let go once the gift ends, so a full-screen canvas does not sit in memory between gifts.
 const ctx=canvas.getContext('2d');const end=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(raf);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);if(calm)canvas.style.opacity='';canvas.width=canvas.height=1;dropCopies();finish()};
 // The gift's own clock: it starts with the first frame that is drawn and never jumps. A busy
 // moment (a sheet closing, a slow phone) holds the gift for that moment instead of eating its
 // opening or skipping it. Only a long gap (the page was put away) ends it.
 loadGiftArt().then(()=>{if(stopped)return;let t=0,last=0,drawn='',n=0,sum=0;
 /* Settles how sharp this device can draw and stay smooth, and remembers it for the next gift. */
 const pace=gap=>{if(calm||!gap||gap>STEP_MS)return;sum+=gap;if(++n<EASE_FRAMES)return;if(sum/n>SLOW_MS)ease=Math.max(EASE_MIN,ease*.8);n=sum=0};
 const frame=now=>{if(stopped)return;const gap=last?now-last:0;last=now;if(gap>AWAY_MS)return end();t+=Math.min(gap,STEP_MS)/1000;pace(gap);if(t>=seconds)return end();
  const box=canvas.getBoundingClientRect(),w=box.width||canvas.clientWidth,h=box.height||canvas.clientHeight;if(w>0&&h>0){const dpr=Math.min(2,window.devicePixelRatio||1,Math.sqrt(MAX_PIXELS/(w*h)))*ease,pw=Math.round(w*dpr),ph=Math.round(h*dpr);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
   if(calm){canvas.style.opacity=String(fd(t,0,seconds,.5));if(drawn!==pw+'x'+ph){drawn=pw+'x'+ph;ctx.setTransform(pw/w,0,0,ph/h,0,0);drawGift(ctx,key,STILL[key]??g.D/2,w,h,opts)}}
   else{ctx.setTransform(pw/w,0,0,ph/h,0,0);drawGift(ctx,key,t,w,h,opts)}}raf=requestAnimationFrame(frame)};raf=requestAnimationFrame(frame)});
 return{done,stop:end,seconds}}
