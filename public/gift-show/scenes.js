/**
 * The big gifts: 1,000 Tokens and up.
 *
 * Every scene is drawn from the time since the gift started, so the same code
 * draws the same frame anywhere. The solid things (a rocket, a crown, a car)
 * are photographed 3D models, a sheet of views each, and the fire, smoke and
 * blasts are short flipbooks. Moving pictures around a canvas is what every
 * phone does well, so a gift stays smooth however much is going on.
 *
 * Sizes are written for a 390 wide phone. Zero is the middle of the picture for
 * a full-screen gift and the floor under the gift for the rest.
 */
import {SHEETS as sharedSheets} from './sheets.js?v=17';
const SHEETS={...sharedSheets,applesauce:{src:'clear/applesauce.png',n:1,cols:1,w:1254,h:1254,ax:627,ay:627}};
import {finishTrophy} from './trophy.js?v=1';
/** Raise when a picture sheet changes, so nobody keeps an old one. */
const SHEET_V=2;
let x=null,W=390,H=844,L=-195,R=195,T=-422,B=422,NAME='',TARGET=null,BOXED=false,WIDE=false;

// ---- numbers
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),u=(t,a,b)=>cl((t-a)/(b-a)),lerp=(a,b,p)=>a+(b-a)*p;
const out=p=>1-(1-cl(p))**3,inn=p=>cl(p)**3,io=p=>{p=cl(p);return p*p*(3-2*p)};
const back=(p,c=1.7)=>{p=cl(p);return 1+(c+1)*(p-1)**3+c*(p-1)**2};
const rnd=(i,s)=>{const v=Math.sin(i*12.9898+s*78.233)*43758.5453;return v-Math.floor(v)};
const mid=(i,s)=>rnd(i,s)*2-1,TAU=Math.PI*2;
/** In and out over [a,b], `f` seconds at each end. */
const span=(t,a,b,f=.3)=>Math.min(io(u(t,a,a+f)),1-io(u(t,b-f,b)));
/** A hit that rings out: 1 at the hit, gone `d` seconds later. */
const ring=(t,at,d=.5)=>t<at||t>at+d?0:(1-(t-at)/d)**2;
/** Camera shake, at rest at both ends. Slow enough for every frame to follow. */
const quake=(t,at,d,a)=>{const k=ring(t,at,d)*a*Math.min(1,(t-at)*30);return k?[Math.sin((t-at)*41)*k,Math.cos((t-at)*33)*k]:[0,0]};

// ---- picture sheets
const IMG={},TINTS={},ALL=new Map();
const canvasOf=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const urlOf=n=>new URL(`./${SHEETS[n].src||`fx/${n}.webp`}?v=${SHEET_V}`,import.meta.url).href;
/** Fetches one sheet and unpacks it, so the first frame that uses it does not have to. A dropped line gets two more tries. */
function fetchSheet(n,tries=3){if(!SHEETS[n]||typeof Image==='undefined')return Promise.resolve(false);if(IMG[n])return Promise.resolve(true);if(ALL.has(n))return ALL.get(n);
 const once=()=>new Promise(done=>{const i=new Image();i.decoding='async';
  i.onload=()=>{const put=()=>{const c=canvasOf(i.naturalWidth,i.naturalHeight);c.getContext('2d').drawImage(i,0,0);if(n==='trophy')finishTrophy(c,SHEETS[n]);IMG[n]=c;done(true)};i.decode?i.decode().then(put,put):put()};
  i.onerror=()=>done(false);i.src=urlOf(n)});
 const p=(async()=>{for(let k=0;k<tries;k++){if(await once())return true;await new Promise(r=>setTimeout(r,500))}return false})().finally(()=>ALL.delete(n));
 ALL.set(n,p);return p}
/** The sheets a gift needs. */
export const sheetsOf=key=>SCENES[key]?.needs||[];
/** Has a gift's pictures ready. Resolves false when one could not be fetched. */
export async function readyScene(key){const got=await Promise.all(sheetsOf(key).map(n=>fetchSheet(n)));return got.every(Boolean)}
/** Puts a gift's sheets in the browser's cache without unpacking them. */
export function warmScene(key){return Promise.all(sheetsOf(key).map(n=>IMG[n]?null:fetch(urlOf(n)).then(r=>r.blob()).catch(()=>null)))}
/** Lets go of unpacked pictures between gifts, except those `key` is about to use. */
export function dropScenes(key){if(LOW)LOW.width=LOW.height=1;const keep=new Set(key?sheetsOf(key):[]);for(const n in IMG)if(!keep.has(n)){IMG[n].width=0;delete IMG[n]}for(const n in TINTS){TINTS[n].width=0;delete TINTS[n]}}
/** A sheet washed in a colour: grey smoke becomes dust, green haze or fire-lit steam. */
function tinted(n,col){const id=n+col;if(TINTS[id])return TINTS[id];const s=IMG[n];if(!s)return null;const c=canvasOf(s.width,s.height),g=c.getContext('2d');g.drawImage(s,0,0);g.globalCompositeOperation='multiply';g.fillStyle=`rgb(${col})`;g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='destination-in';g.drawImage(s,0,0);return TINTS[id]=c}

// ---- drawing
/** View `f` of sheet `n` with its middle at (cx,cy). `k` is design px per sheet px. */
function spr(n,f,cx,cy,k,o=1,rot=0,sx=1,sy=1,add=false,col=''){const m=SHEETS[n],s=col?tinted(n,col):IMG[n];if(!s||!m||o<=.004||k<=0)return;f=Math.floor(((f%m.n)+m.n)%m.n);
 x.save();x.globalAlpha=cl(o)*x.globalAlpha;if(add)x.globalCompositeOperation='lighter';x.translate(cx,cy);if(rot)x.rotate(rot);x.scale(k*sx,k*sy);x.drawImage(s,(f%m.cols)*m.w,Math.floor(f/m.cols)*m.h,m.w,m.h,-m.ax,-m.ay,m.w,m.h);x.restore()}
/** Between two views, both are drawn, so a slow turn has no steps in it. */
function turn(n,f,cx,cy,k,o=1,rot=0,sx=1,sy=1){const a=Math.floor(f),p=f-a;spr(n,a,cx,cy,k,o,rot,sx,sy);if(p>.06)spr(n,a+1,cx,cy,k,o*p,rot,sx,sy)}
const SOFT={};let softs=0;
/** A soft round light in a colour, painted once. */
function soft(col){if(SOFT[col])return SOFT[col];if(softs>40){for(const k in SOFT)delete SOFT[k];softs=0}softs++;const c=canvasOf(192,192),g=c.getContext('2d'),v=g.createRadialGradient(96,96,0,96,96,96);for(const[a,o]of[[0,1],[.12,.8],[.28,.46],[.5,.18],[.75,.045],[1,0]])v.addColorStop(a,`rgba(${col},${o})`);g.fillStyle=v;g.fillRect(0,0,192,192);return SOFT[col]=c}
function glow(cx,cy,rx,col,o=1,ry=rx,rot=0){if(o<=.004||rx<=0)return;x.save();x.globalCompositeOperation='lighter';x.globalAlpha*=cl(o);x.translate(cx,cy);if(rot)x.rotate(rot);x.drawImage(soft(col),-rx,-ry,rx*2,ry*2);x.restore()}
/** The same without adding light: a shadow or a haze. */
function haze(cx,cy,rx,ry,col,o=1){if(o<=.004)return;if(AREA)reach(cx,cy,rx,ry);x.save();x.globalAlpha*=cl(o);x.drawImage(soft(col),cx-rx,cy-ry,rx*2,ry*2);x.restore()}
/** A lens flare: a hot point and a long thin streak across the picture. */
function flare(cx,cy,s,o,col='255,240,210'){if(o<=.004)return;glow(cx,cy,s*.34,'255,255,255',o);glow(cx,cy,s,col,o*.55);glow(cx,cy,s*2.6,col,o*.8,s*.035);glow(cx,cy,s*.03,col,o*.5,s*.9)}
/** A twinkle on something shiny. */
function glint(cx,cy,s,o,col='255,250,235',rot=0){if(o<=.02)return;glow(cx,cy,s,col,o,s*.07,rot);glow(cx,cy,s*.07,col,o,s,rot);glow(cx,cy,s*.3,'255,255,255',o)}
let RING=null;
/** A shock wave seen at a slant. */
function wave(cx,cy,rx,ry,o){if(o<=.004)return;if(!RING){RING=canvasOf(256,256);const g=RING.getContext('2d'),v=g.createRadialGradient(128,128,60,128,128,128);for(const[a,k]of[[0,0],[.45,.05],[.78,.35],[.9,1],[.94,.6],[1,0]])v.addColorStop(a,`rgba(255,255,255,${k})`);g.fillStyle=v;g.fillRect(0,0,256,256)}x.save();x.globalCompositeOperation='lighter';x.globalAlpha*=cl(o);x.drawImage(RING,cx-rx,cy-ry,rx*2,ry*2);x.restore()}
let LOW=null,AREA=null;
/** Notes how far the smoke gets, so only that much of it is laid over. */
function reach(cx,cy,rx,ry){const a=AREA;a[0]=Math.min(a[0],cx-rx);a[1]=Math.min(a[1],cy-ry);a[2]=Math.max(a[2],cx+rx);a[3]=Math.max(a[3],cy+ry)}
/** Paints smoke at a `q`th of the sharpness and lays it over the picture in one go. It has no edges to lose, and big soft puffs are what a phone is slowest at. */
function cloudy(paint,q=3){const to=x,c=to.canvas;if(!to.getTransform||!c||c.width<q*8)return paint();const m=to.getTransform(),w=Math.ceil(c.width/q),h=Math.ceil(c.height/q);if(!LOW)LOW=canvasOf(w,h);if(LOW.width<w||LOW.height<h){LOW.width=Math.max(w,LOW.width);LOW.height=Math.max(h,LOW.height)}
 x=LOW.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.clearRect(0,0,w,h);x.setTransform(m.a/q,m.b/q,m.c/q,m.d/q,m.e/q,m.f/q);AREA=[1e9,1e9,-1e9,-1e9];let a;try{paint()}finally{x=to;a=AREA;AREA=null}
 const x0=Math.max(0,Math.floor((a[0]*m.a+m.e)/q)-1),y0=Math.max(0,Math.floor((a[1]*m.d+m.f)/q)-1),x1=Math.min(w,Math.ceil((a[2]*m.a+m.e)/q)+1),y1=Math.min(h,Math.ceil((a[3]*m.d+m.f)/q)+1);if(x1<=x0||y1<=y0)return;
 to.save();to.setTransform(1,0,0,1,0,0);to.drawImage(LOW,x0,y0,x1-x0,y1-y0,x0*q,y0*q,(x1-x0)*q,(y1-y0)*q);to.restore()}
/** Round corners where the browser knows them, square on an old phone. */
const plate=(a,b,w,h,r)=>x.roundRect?x.roundRect(a,b,w,h,r):x.rect(a,b,w,h);
/** Washes the whole picture. */
function wash(col,o){if(o<=.004)return;x.fillStyle=`rgba(${col},${cl(o)})`;x.fillRect(L-30,T-30,W+60,H+60)}
/** Top-to-bottom shading: [place 0..1, colour, strength]. */
function shade(stops,o=1){const g=x.createLinearGradient(0,T,0,B);for(const[a,c,k]of stops)g.addColorStop(a,`rgba(${c},${cl(k*o)})`);x.fillStyle=g;x.fillRect(L-30,T-30,W+60,H+60)}
/** One puff of smoke, `p` through its life. */
function puff(p,cx,cy,size,o=1,rot=0,col='',add=false){if(p<=0||p>=1)return;if(AREA)reach(cx,cy,size*.71,size*.71);spr('smoke',p*19.9,cx,cy,size/176,o,rot,1,1,add,col)}
/** Dust kicked up off the floor: thinner and softer than smoke. */
function dust(p,cx,cy,size,o=1,rot=0,col='196,140,104'){if(p<=0||p>=1)return;const f=Math.sin(Math.min(1,p*4)*Math.PI/2)*(1-p)**1.1;haze(cx,cy,size*.8,size*.5,col,o*f*.55);puff(.42+p*.55,cx,cy,size*1.5,o*f*.9,rot,col)}
/** Bits thrown out from a point under gravity: sparks with a tail. */
function sparks(t,at,cx,cy,n,seed,{a0=0,a1=TAU,v=260,g=420,life=.9,col='255,200,110',w=2}={}){const q=t-at;if(q<=0||q>life*1.3)return;x.save();x.globalCompositeOperation='lighter';x.lineCap='round';for(let i=0;i<n;i++){const l=life*(.6+.7*rnd(i,seed)),p=q/l;if(p>=1)continue;const a=lerp(a0,a1,rnd(i,seed+1)),s=v*(.35+.85*rnd(i,seed+2)),dr=(1-Math.exp(-q*2.2))/2.2,px=cx+Math.cos(a)*s*dr,py=cy+Math.sin(a)*s*dr+g*q*q*.5,vx=Math.cos(a)*s*Math.exp(-q*2.2),vy=Math.sin(a)*s*Math.exp(-q*2.2)+g*q,tl=.035;x.globalAlpha=(1-p)**1.4;x.strokeStyle=`rgb(${col})`;x.lineWidth=w*(1-p*.6)*(.6+rnd(i,seed+3)*.8);x.beginPath();x.moveTo(px,py);x.lineTo(px-vx*tl,py-vy*tl);x.stroke()}x.restore()}
/** Paper confetti that flips as it falls, lighter on its lit side. */
const PAPER=[[255,70,120],[255,205,60],[80,205,255],[120,230,140],[190,120,255],[255,255,255]];
function confetti(t,at,cx,cy,n,seed,{a=-Math.PI/2,wide=.5,v=620,life=2.8,size=8,cols=PAPER,g=330}={}){const q=t-at;if(q<=0||q>life)return;for(let i=0;i<n;i++){const l=life*(.65+.35*rnd(i,seed)),p=q/l;if(p>=1)continue;const an=a+mid(i,seed+1)*wide,s=v*(.4+.75*rnd(i,seed+2)),dr=(1-Math.exp(-q*2.6))/2.6,px=cx+Math.cos(an)*s*dr+Math.sin(q*(2+rnd(i,seed+3)*3)+i)*14*Math.min(1,q),py=cy+Math.sin(an)*s*dr+g*(q-(1-Math.exp(-q*1.9))/1.9)*.62;if(px<L-20||px>R+20||py>B+20)continue;
  const fl=q*(6+rnd(i,seed+4)*8)+i,c=cols[i%cols.length],sh=.62+.38*Math.cos(fl),z=size*(.6+.8*rnd(i,seed+5));x.save();x.globalAlpha*=1-inn(u(p,.7,1));x.translate(px,py);x.rotate(q*(1+rnd(i,seed+6)*3)+i);x.scale(1,Math.cos(fl));x.fillStyle=`rgb(${c.map(k=>Math.round(k*sh+(1-sh)*18))})`;x.fillRect(-z/2,-z*.3,z,z*.6);x.restore()}}
/** A firework: it climbs, opens with long tails and falls away in glitter. */
function firework(t,at,cx,cy,r,col,seed,n=46){const q=t-at,up=.55;if(q<0||q>up+2.1)return;x.save();x.globalCompositeOperation='lighter';x.lineCap='round';
 if(q<up){const p=out(q/up),y=lerp(B,cy,p);x.strokeStyle=`rgba(255,225,170,${.9*(1-p*.4)})`;x.lineWidth=2.4;x.beginPath();x.moveTo(cx+Math.sin(p*9)*3,y);x.lineTo(cx+Math.sin((p-.12)*9)*3,y+46*(1-p)+8);x.stroke();x.restore();glow(cx,y,16,'255,225,170',.9);return}
 const e=q-up,p=e/1.7;if(e<.25)glow(cx,cy,r*1.5,col,(1-e/.25)*.9);const dr=1-Math.exp(-e*3.4),d2=1-Math.exp(-Math.max(0,e-.16-e*.16)*3.4);
 for(let i=0;i<n;i++){const a=i/n*TAU+rnd(i,seed)*.2,s=r*(.62+.42*rnd(i,seed+1)),f=(1-p)**1.3*(p>.5?.45+.55*Math.sin(e*46+i*2.1)**2:1);if(p>=1||f<=0)continue;const g=62*e*e,x1=cx+Math.cos(a)*s*dr,y1=cy+Math.sin(a)*s*dr+g,x0=cx+Math.cos(a)*s*d2,y0=cy+Math.sin(a)*s*d2+g*.55;x.globalAlpha=cl(f);x.strokeStyle=`rgb(${col})`;x.lineWidth=2.1*(1-p*.5);x.beginPath();x.moveTo(x0,y0);x.lineTo(x1,y1);x.stroke();if(i%2===0){x.fillStyle='#fff';x.beginPath();x.arc(x1,y1,1.7*(1-p*.5),0,7);x.fill()}}
 x.restore()}
/** Stars that hold still, or stretch when `run` px of travel a frame is given. */
function stars(t,o,run=0,seed=9,n=90,ang=Math.PI/2){if(o<=.01)return;x.save();x.globalCompositeOperation='lighter';x.lineCap='round';for(let i=0;i<n;i++){const z=.25+.75*rnd(i,seed)**2,w=W+80,h=H+80,px=L-40+((rnd(i,seed+1)*w)%w),py=T-40+(((rnd(i,seed+2)*h+run*z)%h)+h)%h,tw=.55+.45*Math.sin(t*3+i*1.7);x.globalAlpha=cl(o*z*tw);x.fillStyle='#fff';x.beginPath();x.arc(px,py,.5+z*1.1,0,7);x.fill()}x.restore()}
/** Fast light streaks towards or past the viewer. */
function warp(t,cx,cy,o,n=70,seed=60,col='200,225,255',speed=1.6){if(o<=.01)return;const far=Math.hypot(W,H)*.75;x.save();x.globalCompositeOperation='lighter';x.lineCap='round';for(let i=0;i<n;i++){const p=(rnd(i,seed)+t*speed*(.6+.6*rnd(i,seed+1)))%1,a=rnd(i,seed+2)*TAU,r=far*p**2.4+18,l=(24+far*.34*p*p)*Math.min(1,p*2.5);x.globalAlpha=cl(o*Math.min(1,p*3.2));x.strokeStyle=`rgb(${col})`;x.lineWidth=.6+2.2*p;x.beginPath();x.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);x.lineTo(cx+Math.cos(a)*(r+l),cy+Math.sin(a)*(r+l));x.stroke()}x.restore()}
let SWEEP=null;
/**
 * Raised lettering that lands a word (or a letter) at a time and catches the
 * light as a beam passes over it. `w` is its width.
 */
function title(n,t,at,cx,cy,w,o=1,{gap=.13,from='drop',sweep=2.1}={}){const m=SHEETS[n],s=IMG[n];if(!s||t<at||o<=.004)return;const k=w/m.w,cuts=m.cuts||[[0,m.w]];
 if(!SWEEP||SWEEP.width!==m.w||SWEEP.height!==m.h)SWEEP=canvasOf(m.w,m.h);const g=SWEEP.getContext('2d');g.globalCompositeOperation='source-over';g.clearRect(0,0,m.w,m.h);g.drawImage(s,0,0);
 const q=((t-at-cuts.length*gap-.35)%sweep)/.75;if(q>0&&q<1){const c=lerp(-m.h,m.w+m.h,q),v=g.createLinearGradient(c-m.h*.5,0,c+m.h*.5,m.h*.35);v.addColorStop(0,'rgba(255,255,255,0)');v.addColorStop(.5,'rgba(255,255,255,.85)');v.addColorStop(1,'rgba(255,255,255,0)');g.globalCompositeOperation='source-atop';g.fillStyle=v;g.fillRect(0,0,m.w,m.h)}
 cuts.forEach(([a,b],i)=>{const p=u(t,at+i*gap,at+i*gap+.34);if(p<=0)return;const e=from==='drop'?back(p,1.4):out(p),z=from==='drop'?lerp(2.3,1,out(p)):lerp(.2,1,back(p,2.2)),mx=((a+b)/2-m.ax)*k;x.save();x.globalAlpha=x.globalAlpha*cl(o)*Math.min(1,p*2.4);x.translate(cx+mx,cy+(from==='drop'?(1-e)*-60:0));x.scale(z*k,z*k);x.drawImage(SWEEP,a,0,b-a,m.h,-(b-a)/2,-m.ay,b-a,m.h);x.restore();
  const hit=ring(t,at+i*gap+.2,.4);if(hit&&from==='drop'){glow(cx+mx,cy,(b-a)*k*.8,'255,235,190',hit*.55,m.h*k*.7)}})}

// ---- the scenes
/** To the Moon: a launch, a run through the stars, and a landing with the flag up. */
const MOON={off:1.45,flash:4.4,touch:5.9,flag:6.25,sign:6.5};
const altitude=t=>{const q=Math.max(0,t-MOON.off);return 54*q*q+66*q**3.1};
function nozzleFire(cx,cy,k,rot,t,len,wide=1,o=1){
 // The sheet's flame is 44% of its width at the mouth; the bell is 88 sheet px across.
 if(len<=0)return;const f=t*26,s=k*1.12*wide;x.save();x.translate(cx,cy);x.rotate(rot);glow(0,30*k*len,260*k*len**.5,'255,130,40',.5*o,330*k*len);spr('flame',f,0,-4*k,s,o,0,1,.92*len);spr('flame',f+7,0,-4*k,s*.8,o*.55,0,1,.8*len,true);glow(0,4*k,74*k,'255,246,220',.95*o,44*k);x.restore()}
const NOZZLE=246;
/** Whole views only: two at once would show through each other. */
function rocketAt(cx,cy,k,rot,view,t,fire,o=1,floor=1e4){const nx=cx-Math.sin(rot)*NOZZLE*k,ny=cy+Math.cos(rot)*NOZZLE*k,gap=floor-ny,hit=fire>0?1-cl((gap-40)/260):0;
 // Close to the ground the fire stops there and runs out sideways.
 if(gap<560*k){x.save();x.beginPath();x.rect(L-60,T-80,W+120,floor-T+80);x.clip();nozzleFire(nx,ny,k,rot,t,fire,1,o);x.restore();if(hit>0){for(const s of[-1,1])for(let i=0;i<3;i++)spr('flame',t*30+i*6+(s>0?3:0),nx+s*(6+i*5),floor-7-i*5,k*(1.05-.2*i),o*hit*(.95-.2*i),-s*(Math.PI/2-.05-.16*i),1,(.45+.16*i)*fire*(.7+.3*hit),i>0);glow(nx,floor-6,210*k*2,'255,150,60',.8*hit*fire*o,60*k*2)}}else nozzleFire(nx,ny,k,rot,t,fire,1,o);spr('rocket',Math.round(view),cx,cy,k,o,rot);if(fire>0){x.save();x.globalAlpha=1;glow(nx,ny-6*k,58*k,'255,170,80',.5*o,30*k,rot);x.restore()}}
function moon(t,o){const {off,flash,touch,flag,sign}=MOON;
 if(t<flash+.05){
  const q=Math.max(0,t-off),alt=altitude(t),k0=.56,padY=H*.335,space=io(u(t,2.35,3.2)),fire=io(u(t,.5,.75))*(.62+.38*io(u(t,1.1,1.6)));
  shade([[0,'6,9,26',.86],[.55,'16,20,48',.8],[1,'44,26,34',.78]],o*(1-space));shade([[0,'3,4,14',.94],[1,'8,9,28',.9]],o*space);
  // The camera lets the rocket climb a little, then climbs with it.
  const rise=(padY-H*.06)*io(u(q,0,1.75)),cam=alt-rise,ground=padY+cam,shk=fire*(1.6+2.4*ring(t,off,1.2))*(1-space*.7),sx=Math.sin(t*47)*shk,sy=Math.cos(t*39)*shk;
  stars(t,o*(.35+.65*space),cam*.22+Math.max(0,t-2.6)**2*420);x.save();x.translate(sx,sy);
  const kNear=k0*lerp(1,.94,space);
  if(ground<B+620){glow(0,ground-10,330,'255,140,60',fire*.5*o,170);spr('tower',0,0,ground+7-240,.7,o)}
  if(t>=.5&&t<1.05){const e=(t-.5)/.55;spr('burst',e*17,0,ground-6,1.05,o,0,1.5,.62);glow(0,ground-20,260,'255,170,80',(1-e)*.8*o,150)}
  // Steam rolls out along the ground and lights up from inside.
  cloudy(()=>{for(let i=0;i<46;i++){const st=.5+i*.048,p=(t-st)/(1.7+rnd(i,3)*.9);if(p<=0||p>=1)continue;const d=i%2?1:-1,far=(60+rnd(i,4)*230)*out(p*1.15)*(1+.25*fire),px=d*(16+far),py=ground+18-rnd(i,5)*26-out(p)*(16+rnd(i,6)*70)*(.4+far/260),s=(74+rnd(i,7)*92)*(.5+1.05*out(p));if(py-s>B)continue;const hot=cl(1-far/210)*fire;puff(p,px,py,s*1.35,o*.95,rnd(i,8)*6+d*p*1.2,i%3?'236,232,240':'205,200,215');if(hot>.05)puff(p,px,py,s*1.3,o*hot*.75,rnd(i,8)*6+d*p*1.2,'255,120,40',true)}},3);
  // The trail it leaves behind.
  const ry=padY-rise-NOZZLE*k0-0;
  cloudy(()=>{for(let i=0;i<26;i++){const st=off+.1+i*.045,p=(t-st)/1.35;if(p<=0||p>=1)continue;const a=altitude(st),py=padY-(a-cam)+30+rnd(i,20)*20+out(p)*46,s=(46+rnd(i,21)*38)*(.6+1.5*out(p));if(py-s>B||py<ry||py>ground-s*.35)continue;const px=mid(i,22)*(6+44*p);puff(p*.9+.1,px,py,s*1.3,o*.8,rnd(i,23)*6+p,'226,226,240');if(p<.3)puff(p*.9+.1,px,py,s*1.2,o*(1-p/.3)*.8,rnd(i,23)*6+p,'255,130,50',true)}},3);
  // Clouds go by.
  cloudy(()=>{for(let i=0;i<9;i++){const at=620+i*74,py=padY-(at-cam)-190,s=300+rnd(i,30)*260;if(py>B+s||py<T-s)continue;puff(.42+rnd(i,31)*.12,mid(i,32)*W*.52,py,s,o*.5*(1-space),rnd(i,33)*6,'200,206,235')}},4);
  // Space: the moon swings into view and the rocket leans over towards it.
  const go=u(t,3.05,flash),mx=lerp(R*.95,0,io(go)),my=lerp(T*.95,T*.22,io(go)),mk=lerp(.16,.62,go)+inn(u(t,3.9,flash))*2.4;
  if(space>0){glow(mx,my,mk*430,'150,180,255',.4*space*o);spr('moonball',0,mx,my,mk,o*space,-.1)}
  const lean=io(go)*.42*(1-u(t,4,flash)),px=lerp(0,-W*.10,io(go))+inn(go)*W*.10,py=padY-rise-NOZZLE*k0*1.03-io(go)*H*.03-inn(u(t,3.7,flash))*H*.16,k=kNear*(1-.86*inn(u(t,3.15,flash)));
  warp(t,mx*.6,my*.6,o*.75*io(u(t,3.1,3.8)),64);
  rocketAt(px,py,k,lean,3+46*io(u(t,1.9,4.5)),t,fire*(1+.12*Math.sin(t*31))*(1+.45*space),o,ground+16);
    x.restore();wash('255,255,255',ring(t,.5,.22)*.25*o);wash('255,255,255',inn(u(t,flash-.22,flash+.02))*o)}
 else{
  const gs=Math.max(.86,(W+40)/1400),gy=B-150*gs,p=u(t,flash,touch),k=.49,fall=(1-p)**2.1,stand=gy-262*k,ry=stand-fall*(H*.95),[qx,qy]=quake(t,touch,.6,7),live=t<touch+.1,burn=live?(.42+.5*(1-p))*(1-u(t,touch-.02,touch+.1)):0;
  shade([[0,'2,3,12',.95],[.6,'7,9,28',.9],[1,'16,18,40',.92]],o);stars(t,o*.95,0,14,110);
  const ex=L+W*(WIDE?.13:.24);glow(ex,T+H*.17,150,'90,150,255',.42*o);spr('earth',0,ex,T+H*.17+Math.sin(t*.4)*2,.36,o,-.2);
  x.save();x.translate(qx,qy);
  spr('ground',0,0,gy,gs,o);x.fillStyle='rgb(92,92,100)';x.globalAlpha=o;x.fillRect(L-30,gy+154*gs,W+60,40);x.globalAlpha=1;
  const near=inn(u(t,flash+.35,touch))*(live?1:0);
  glow(0,gy,270,'255,150,70',near*.75*o,64);haze(0,gy+3,96*k*(1.6-fall),12,'0,0,6',o*.85*io(u(t,touch-.5,touch)));
  cloudy(()=>{for(let i=0;i<34;i++){const st=5.1+i*.03,q=t-st,lf=1.5+rnd(i,41),pp=q/lf;if(pp<=0||pp>=1)continue;const d=i%2?1:-1,far=(40+rnd(i,42)*W*.62)*out(pp*1.2);puff(pp,d*(24+far),gy+6-rnd(i,43)*10-Math.sin(pp*Math.PI)*(10+rnd(i,44)*34),(74+rnd(i,45)*80)*(.7+out(pp)),o*.6*Math.min(1,pp*5),rnd(i,46)*6+d*pp,'214,212,222')}},3);
  rocketAt(0,ry,k,Math.sin(t*2.2)*.05*fall,3+22*(1-(1-p)**1.6),t,burn,o,gy+12);
  cloudy(()=>{for(let i=0;i<26;i++){const q=t-touch,pp=q/(1.3+rnd(i,51)*.8);if(pp<=0||pp>=1)continue;const a=i/26*TAU,far=(30+W*.46*(.6+rnd(i,52)*.5))*out(pp*1.25);puff(pp,Math.cos(a)*far,gy+10+Math.sin(a)*far*.16-Math.sin(pp*Math.PI)*22,(48+rnd(i,53)*50)*(.5+out(pp)),o*.62,rnd(i,54)*6,'216,214,224')}},3);
  wave(0,gy+4,out(u(t,touch,touch+.7))*W*.8,out(u(t,touch,touch+.7))*W*.13,(1-u(t,touch,touch+.7))*.3*o);
  if(t>flag){const e=back(u(t,flag,flag+.42),1.8);x.save();x.beginPath();x.rect(L,T-40,W,gy+10-T+40);x.clip();spr('flag',t*11,118,gy+4-150*.62+(1-e)*190,.62,o);x.restore();for(let i=0;i<5;i++)dust(u(t,flag+.05,flag+1.1),84+mid(i,61)*22,gy+4,48+rnd(i,62)*26,o*.7,i,'198,196,206')}
  x.restore();
  const ty=WIDE?T+H*.17:Math.max(T+H*.3,-H*.17-40),tw=Math.min(W*.9,440);title('t-moon',t,sign,0,ty,tw,o,{gap:.15});
  for(const[i,a,cx,cy,r,c]of[[1,6.35,-.33,-.30,96,'255,205,110'],[2,6.75,.34,-.34,104,'150,205,255'],[3,7.1,-.1,-.43,86,'255,150,190']])firework(t,a-.35,cx*W,cy*H,r*(WIDE?1.2:1),c,i*7);
  confetti(t,sign+.05,L,gy-20,34,71,{a:-1.05,wide:.35,v:900,cols:[[255,214,90],[255,240,190],[230,150,40],[255,255,255]],size:8});confetti(t,sign+.05,R,gy-20,34,81,{a:-Math.PI+1.05,wide:.35,v:900,cols:[[255,214,90],[255,240,190],[230,150,40],[255,255,255]],size:8});
  wash('255,255,255',(1-io(u(t,flash,flash+.45)))*o);wash('255,190,110',ring(t,touch,.25)*.2*o)}}

/** The dark behind a gift that stands on a floor, deepest at the foot, and a pool of its own light. */
function floorDark(tint,o){if(BOXED)return;const g=x.createLinearGradient(0,WIDE?T:-430,0,B);g.addColorStop(0,`rgba(4,3,10,${WIDE?.34*o:0})`);g.addColorStop(.42,`rgba(4,3,10,${(WIDE?.5:.36)*o})`);g.addColorStop(1,`rgba(4,3,10,${.76*o})`);x.fillStyle=g;x.fillRect(L-30,WIDE?T-30:-430,W+60,B+(WIDE?H:460)+60);haze(0,-150,W*.62,330,tint,.26*o);goldenRays(o)}
/** The golden light around a gift: how strong it is for the one playing, and how far in that gift is. */
let GOLDEN=0,GT=0,GY=-190,RAYS=null;
/** Soft rays, drawn once at a small size: scaled up they come out soft without a blur. */
function rays(){if(RAYS)return RAYS;const c=canvasOf(320,320),g=c.getContext('2d');g.translate(160,160);for(let i=0;i<15;i++){const a=i/15*TAU+.12*mid(i,81),wide=.05+.1*rnd(i,82),far=112+48*rnd(i,83);
  // Narrower and brighter towards the middle of each ray, so its sides are soft.
  for(let q=0;q<7;q++){const w=wide*(1-q/7),v=g.createRadialGradient(0,0,6,0,0,far);v.addColorStop(0,'rgba(255,222,150,.17)');v.addColorStop(.45,'rgba(255,205,110,.075)');v.addColorStop(1,'rgba(255,190,90,0)');g.fillStyle=v;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a-w)*170,Math.sin(a-w)*170);g.lineTo(Math.cos(a+w)*170,Math.sin(a+w)*170);g.fill()}}
 // The middle, where every ray meets, is toned down so the gift stays the brightest thing.
 g.globalCompositeOperation='destination-out';const v=g.createRadialGradient(0,0,0,0,0,62);v.addColorStop(0,'rgba(0,0,0,.72)');v.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=v;g.fillRect(-160,-160,320,320);
 RAYS=canvasOf(112,112);RAYS.getContext('2d').drawImage(c,0,0,112,112);return RAYS}
/** Rays that open behind a gift standing on the floor, two layers turning past each other, and stars that twinkle between them. */
function goldenRays(o){const a=GOLDEN*o;if(a<=.01||BOXED)return;const cy=GY,t=GT,open=out(u(t,.1,1.1)),r=lerp(180,WIDE?Math.min(W*.5,560):500,open),breathe=.86+.14*Math.sin(t*2.6);
 glow(0,cy,r*.62,'255,190,95',.30*a*open);x.save();x.globalCompositeOperation='lighter';x.translate(0,cy);
 for(const[turning,size,k]of[[.10,1,.95],[-.07,.82,.6]]){x.save();x.rotate(t*turning);x.globalAlpha=cl(k*a*open*breathe);x.drawImage(rays(),-r*size,-r*size,r*size*2,r*size*2);x.restore()}x.restore();
 for(let i=0;i<20;i++){const an=rnd(i,84)*TAU,d=(120+rnd(i,85)*(WIDE?300:210))*open,w=Math.max(0,Math.sin(t*(1.5+rnd(i,86))+i*2.3))**5;glint(Math.cos(an)*d*(WIDE?1.25:.8),cy+Math.sin(an)*d,16+20*rnd(i,87),w*a,'255,226,160')}}
/** A thin gold edge around the whole live, with light that falls a little way in. In CSS px. */
function goldenEdge(w,h,o){const a=GOLDEN*o*(.82+.18*Math.sin(GT*2.6));if(a<=.01||BOXED)return;const d=Math.min(w,h)*.13;x.save();
 for(const[x0,y0,x1,y1,rx,ry,rw,rh]of[[0,0,0,d,0,0,w,d],[0,h,0,h-d,0,h-d,w,d],[0,0,d,0,0,0,d,h],[w,0,w-d,0,w-d,0,d,h]]){const g=x.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,`rgba(255,196,92,${.40*a})`);g.addColorStop(.4,`rgba(255,190,85,${.12*a})`);g.addColorStop(1,'rgba(255,190,85,0)');x.fillStyle=g;x.fillRect(rx,ry,rw,rh)}
 x.strokeStyle=`rgba(255,222,140,${.95*a})`;x.lineWidth=2;x.strokeRect(1,1,w-2,h-2);x.restore()}

/** Light on the floor under something, and its shadow. */
function stand(tint,w,o,y=0){glow(0,y+4,w*1.5,tint,.55*o,w*.3);haze(0,y+3,w*.62,w*.075,'0,0,0',.85*o)}
/** Beams that turn slowly behind something precious. */
function beams(cx,cy,r,t,col,o,n=9){if(o<=.01)return;x.save();x.globalCompositeOperation='lighter';x.translate(cx,cy);x.rotate(t*.22);const g=x.createRadialGradient(0,0,r*.08,0,0,r);g.addColorStop(0,`rgba(${col},${.5*o})`);g.addColorStop(.5,`rgba(${col},${.15*o})`);g.addColorStop(1,`rgba(${col},0)`);x.fillStyle=g;for(let i=0;i<n;i++){const a=i/n*TAU+.1*Math.sin(t*.9+i*2),w=.09+.07*rnd(i,3);x.beginPath();x.moveTo(0,0);x.lineTo(Math.cos(a-w)*r,Math.sin(a-w)*r);x.lineTo(Math.cos(a+w)*r,Math.sin(a+w)*r);x.fill()}x.restore()}
/** Out of focus lights drifting up. */
function motes(t,n,col,o,seed=5,top=-420){for(let i=0;i<n;i++){const v=.05+.06*rnd(i,seed),p=(rnd(i,seed+1)+t*v)%1,z=rnd(i,seed+2);glow(L+rnd(i,seed+3)*W+Math.sin(t*.8+i)*12,lerp(40,top,p),3+z*9,col,o*Math.sin(p*Math.PI)*(.25+.5*(1-z)))}}

// The sealed jar lands twice. The second hop is shorter and lower.
function applesauce(t,o){
 const gold='255,180,52',fall=u(t,0,.68),hop=u(t,.68,1.12),settle=u(t,1.12,1.34);
 const height=315*(1-fall*fall)+4*47*hop*(1-hop)+4*10*settle*(1-settle);
 const y=-146-height+290*inn(u(t,2.95,3.6));
 floorDark('94,36,6',o);
 glow(0,-25,115,gold,o*.35/(1+height/48),13);
 glow(0,y,172,gold,o*.24);
 motes(t,26,gold,o,17);
 sparks(t,.68,0,-38,42,18,{a0:-Math.PI,a1:0,v:350,g:550,life:1.1,col:gold});
 sparks(t,1.12,0,-38,22,27,{a0:-Math.PI,a1:0,v:215,g:470,life:.8,col:gold});
 spr('applesauce',0,0,y,264/1254,o,.15*(1-fall)-.08*Math.sin(Math.PI*hop));
}

/** Love Heart: a real heartbeat, a trace that follows it, and then it bursts with little hearts. */
const HEART={beats:[.5,.78,1.45,1.73],burst:2.4};
function heart(t,o){const {beats,burst}=HEART,cy=-172,c='255,70,115';floorDark('120,10,45',o);
 let beat=0;for(const[i,b]of beats.entries())beat+=ring(t,b,i%2?.26:.36)*(i%2?.10:.16);beat+=ring(t,burst,.7)*.34;
 // The heart-rate line runs across behind it.
 const head=lerp(L-10,R+30,u(t,.1,2.5)),fade=o*(1-u(t,2.3,2.8));
 if(fade>0){const y=px=>{let v=0;for(const[i,b]of beats.entries()){const bx=lerp(L-10,R+30,u(b,.1,2.5)),d=(px-bx)/(W*.028);v+=(i%2?.55:1)*(-Math.exp(-((d+.5)**2)*9)*30+Math.exp(-(d**2)*11)*112-Math.exp(-((d-.55)**2)*9)*44)}return cy-v};
  x.save();x.globalCompositeOperation='lighter';x.lineJoin='round';x.lineCap='round';const from=Math.max(L-10,head-W*.85);for(const[lw,al,cc]of[[13,.10,c],[6,.26,c],[2.2,.95,'255,214,226']]){const g=x.createLinearGradient(from,0,head,0);g.addColorStop(0,`rgba(${cc},0)`);g.addColorStop(1,`rgba(${cc},${al*fade})`);x.strokeStyle=g;x.lineWidth=lw;x.beginPath();for(let px=from;px<=head;px+=2.5)px===from?x.moveTo(px,y(px)):x.lineTo(px,y(px));x.stroke()}x.restore();if(head<R+20){glow(head,y(head),26,'255,160,190',fade);glow(head,y(head),8,'255,255,255',fade)}}
 const grow=back(u(t,.08,.5),2),up=inn(u(t,3.1,3.8))*60,k=.86*grow*(1+beat);
 glow(0,cy,230*(1+beat*1.4),c,(.42+beat*1.6)*o*grow);stand(c,120*(1+beat),o*grow*(1-u(t,3.1,3.7)));
 // Each beat sends an echo of the heart outwards.
 for(const[i,b]of[...beats,burst].entries()){const p=u(t,b,b+(i===4?1.1:.8));if(p>0&&p<1)spr('heart',7,0,cy-up,k*(1+out(p)*(i===4?1.5:.55)),(1-p)**2*(i===4?.42:i%2?.14:.24)*o,0,1.06,.96,true)}
 // Little hearts, some behind it and some in front.
 const kids=(a,b)=>{for(let i=a;i<b;i++){const st=i<8?beats[i%4]+.02:burst+(i-8)*.006,q=t-st,l=1.1+rnd(i,12)*.7;if(q<=0||q>l)continue;const an=-Math.PI/2+mid(i,13)*(i<8?1.1:2.7),v=(i<8?230:640)*(.4+.8*rnd(i,14)),dr=(1-Math.exp(-q*2.4))/2.4,px=Math.cos(an)*v*dr*1.15+Math.sin(q*4+i)*8,py=cy+Math.sin(an)*v*dr-46*q*q+18*q,s=(.13+.3*rnd(i,15)**2)*back(q/.2,2);spr('heart',t*14+i*7,px,py,s,o*(1-inn(q/l)),Math.sin(q*3+i)*.35)}};
 kids(0,34);spr('heart',7.5+Math.round(9*Math.sin(t*2.1)),0,cy-up,k,o*(1-u(t,3.2,3.75)),0,1.06,.96);
 for(const[i,b]of[...beats,burst].entries())if(i!==1&&i!==3)glint(-46,cy-52,60+(i===4?70:0),ring(t,b+.02,.42)*.9*o);
 kids(34,58);sparks(t,burst,0,cy,56,31,{v:1050,g:300,life:1.05,col:'255,150,180'});flare(0,cy,190,ring(t,burst,.45)*.9*o,'255,120,160');motes(t,18,'255,120,160',o*.8);wash('255,120,160',ring(t,burst,.22)*.12*o)}

/** Crown: it comes down through its own light onto a cushion, then flies to the streamer's head. */
const CROWN={land:.95,lift:2.55,on:3.4};
function crown(t,o){const {land,lift,on}=CROWN,c='255,205,95',cy=-66;floorDark('90,55,8',o);
 const seat=out(u(t,.05,.6)),go=io(u(t,lift,on)),away=1-u(t,lift+.1,lift+.8),aim=TARGET||{x:0,y:Math.max(T+70,-330)},tk=TARGET?.24:.5;
 beams(0,cy-90,340,t,c,o*seat*away*.8,11);glow(0,cy-90,210,c,.42*o*seat*away);stand(c,170,o*seat*away);
 // Heralds left and right.
 const h=back(u(t,.15,.7),1.2)*(1-inn(u(t,lift+.1,lift+.7)));if(h>0)for(const s of[-1,1]){const gx=Math.min(W*.5-76,205);x.save();x.translate(s*(gx+(1-h)*230),-118+Math.sin(t*2.2+s)*2);x.scale(-s,1);spr('horn',0,0,0,.36,o,-.16+.05*ring(t,land-.1,.5));x.restore()}
 const sit=ring(t,land,.45);spr('cushion',0,0,cy+30+(1-seat)*160+sit*7,.62,o*seat*away,0,1+sit*.05,1-sit*.12);
 const p=u(t,.3,land),fall=p<1?(1-inn(p))*330:0,b1=t>land?Math.abs(Math.sin((t-land)*9))*Math.exp(-(t-land)*6)*22:0;
 const arc=Math.sin(go*Math.PI)*70,px=lerp(0,aim.x,go),py=lerp(cy-44-fall-b1,aim.y,go)-arc-(t>on?0:0),k=lerp(.74,tk,go)*(1+.16*ring(t,on,.4)),view=t<lift?7+t*9:7+lift*9+(t-lift)*30;
 if(go>0&&go<1)for(let i=1;i<16;i++){const g=io(u(t-i*.022,lift,on));glow(lerp(0,aim.x,g),lerp(cy-44,aim.y,g)-Math.sin(g*Math.PI)*70,40*(1-i/18),c,.34*(1-i/16)*o)}
 for(let i=0;i<40&&t>lift;i++){const st=lift+i*.02,q=t-st;if(q<0||q>.9||st>on)continue;const g=io(u(st,lift,on));glow(lerp(0,aim.x,g)+mid(i,8)*24*(1+q),lerp(cy-44,aim.y,g)-Math.sin(g*Math.PI)*70+mid(i,9)*22+90*q*q,4+rnd(i,10)*5,'255,225,150',(1-q/.9)*o)}
 if(t>=on)glow(aim.x,aim.y,150*(tk+.4),c,(.4+.5*ring(t,on,.6))*o);
 spr('crown',view,px,py,k,o*Math.min(1,p*6),t<land?.05*Math.sin(t*9)*(1-p):0);
 for(let i=0;i<7;i++){const w=Math.max(0,Math.sin(t*3.1+i*1.9))**10;glint(px+mid(i,20)*105*k/.74,py+mid(i,21)*62*k/.74,34*(.5+rnd(i,22))*k/.74,w*o*u(t,land,land+.3))}
 sparks(t,land,0,cy-10,40,41,{a0:-Math.PI*.98,a1:-.02*Math.PI,v:340,life:1,col:'255,214,120'});sparks(t,on,aim.x,aim.y,34,47,{v:260*(TARGET?.6:1),life:.9,col:'255,225,150'});
 flare(0,cy-50,190,ring(t,land,.5)*o,'255,210,120');flare(aim.x,aim.y,TARGET?110:180,ring(t,on,.6)*o,'255,220,140');wave(aim.x,aim.y,out(u(t,on,on+.6))*150,out(u(t,on,on+.6))*52,(t>on?1-u(t,on,on+.6):0)*.7*o);motes(t,16,c,o*.8*away)}

/** Magic Ring: it spins on the floor like a coin, stands up, and the stone throws light everywhere. */
const RING_AT={up:1.45,big:3.55};
function magicRing(t,o){const {up,big}=RING_AT,c='190,140,255';floorDark('48,18,90',o);
 const spin=t<up?14*TAU*.16*t*40/TAU*2.2:0,rise=io(u(t,up-.15,up+.65)),p=u(t,0,up),roll=out(u(t,0,.8)),wob=(1-p)*.55*(t<up?1:0),ang=Math.sin(t*15)*wob*.5,cy=lerp(-92,-190,rise),k=lerp(.58,.86,rise)*(1+.08*ring(t,up,.5)+.1*ring(t,big,.6)),px=lerp(-W*.62,0,roll)*(1-rise);
 stand(c,lerp(90,150,rise),o);const shine=io(u(t,up,up+.5));beams(0,cy-70*k/.86,360,t*1.6,'205,175,255',o*shine,12);glow(0,cy-70,200,c,o*(.28+.3*shine));
 // The stone splits the light.
 if(shine>0){x.save();x.globalCompositeOperation='lighter';x.translate(0,cy-92*k/.86);const RB=['255,80,90','255,170,60','255,240,90','90,255,140','80,190,255','170,110,255'];for(let s=0;s<2;s++)for(let i=0;i<6;i++){const a=(s?Math.PI:0)+(i-2.5)*.085*(s?-1:1)+Math.sin(t*.9+s*2)*.34,l=Math.hypot(W,H)*.6,g=x.createLinearGradient(0,0,Math.cos(a)*l,Math.sin(a)*l);g.addColorStop(0,`rgba(${RB[i]},0)`);g.addColorStop(.12,`rgba(${RB[i]},${.34*shine*o})`);g.addColorStop(1,`rgba(${RB[i]},0)`);x.fillStyle=g;x.beginPath();x.moveTo(0,0);x.lineTo(Math.cos(a-.045)*l,Math.sin(a-.045)*l);x.lineTo(Math.cos(a+.045)*l,Math.sin(a+.045)*l);x.fill()}x.restore()}
 // Sparks of light circle it: the far half first.
 const orbit=far=>{for(let i=0;i<34;i++){const a=t*(1.9+rnd(i,4)*.7)+i/34*TAU,z=Math.sin(a);if(z<0!==far)continue;const rr=(120+rnd(i,5)*52)*(.4+.6*shine),y=cy+18+z*30+mid(i,6)*44;glow(Math.cos(a)*rr,y,(4+7*rnd(i,7))*(1+.35*z),i%3?'205,170,255':'255,225,255',o*(.35+.65*shine)*(far?.55:1)*(.6+.4*Math.sin(t*7+i)))}};
 orbit(true);const view=t<up?t*46:up*46+(t-up)*15;spr('ring',view,px,cy,k,o*u(t,0,.12),ang);x.save();x.globalAlpha=.22;spr('ring',view,px,-2+(cy+2)*-1+20,k,o*(1-rise),-ang,1,-1);x.restore();orbit(false);
 if(t<up)for(let i=1;i<9;i++)glow(px+Math.cos(t*20-i*.35)*44,-8+Math.sin(t*20-i*.35)*8,9,'225,195,255',(1-i/9)*.6*o);
 const gx=0,gy=cy-104*k/.86;flare(gx,gy,250,(ring(t,up,.9)+ring(t,big,.8)*.9)*o,'215,190,255');glint(gx,gy,90,(.35+.65*Math.max(0,Math.sin(t*5.2))**6)*shine*o,'255,245,255',t*.35);
 sparks(t,up,gx,gy,44,61,{v:420,g:180,life:1.1,col:'220,190,255'});sparks(t,big,gx,gy,40,71,{v:380,g:140,life:1.1,col:'255,215,250'});for(const b of[up,big]){const q=u(t,b,b+.8);wave(0,cy,out(q)*260,out(q)*260,(q>0?1-q:0)*.22*o)}
 motes(t,20,'200,160,255',o)}

/** Champagne: shaken, the cork flies at you, foam everywhere, two glasses fill and clink. */
const POP={pop:1.35,fill:2.35,clink:3.75};
function champagne(t,o){const {pop,fill,clink}=POP,c='255,205,110';floorDark('80,52,10',o);
 const inn0=back(u(t,.02,.42),1.3),shake=u(t,.5,.7)*(t<pop?1:0),wild=Math.sin(t*46)*shake,off=io(u(t,2.3,2.95)),kick=ring(t,pop,.5),bx=wild*7+lerp(0,-W*.5-170,off),by=-150+Math.cos(t*39)*shake*4+(1-inn0)*330+kick*24,rot=wild*.07-.2*u(t,pop-.35,pop)+off*-.5+kick*-.06,k=.70,hot=u(t,.55,pop);
 glow(0,-190,230,c,(.25+.35*hot*(t<pop?1:0)+.5*kick)*o);stand(c,120,o*(1-off));
 const nx=bx+Math.sin(rot)*192*k*1.02,ny=by-Math.cos(rot)*192*k*1.02,jet=t>pop?Math.exp(-(t-pop)*1.15)*(1-off):0;
 // Foam: thick at the mouth, spray further out.
 if(t>pop){cloudy(()=>{for(let i=0;i<64;i++){const st=pop+i*.021,q=t-st,l=.75+rnd(i,3)*.6;if(q<=0||q>l||st>2.75)continue;const pw=Math.exp(-(st-pop)*.95),a=-Math.PI/2-.2+mid(i,4)*(.16+.22*(1-pw)),v=(560*pw+120)*(.65+.6*rnd(i,5)),dr=(1-Math.exp(-q*2.1))/2.1,px=nx+Math.cos(a)*v*dr,py=ny+Math.sin(a)*v*dr+430*q*q,p=q/l;puff(.1+p*.85,px,py,(34+rnd(i,6)*58)*(.45+1.35*p)*(.6+.5*pw),o*.92,rnd(i,7)*6+p*2,'255,246,220');if(i%2)puff(.1+p*.85,px,py,(30+rnd(i,6)*50)*(.45+1.2*p),o*.3*(1-p),rnd(i,7)*6,'255,190,80',true)}},2);
  for(let i=0;i<90;i++){const st=pop+i*.013,q=t-st,l=.95;if(q<=0||q>l)continue;const a=-Math.PI/2-.2+mid(i,14)*.5,v=(700*Math.exp(-(st-pop)*1.1)+150)*(.5+.8*rnd(i,15)),px=nx+Math.cos(a)*v*q*.62,py=ny+Math.sin(a)*v*q*.62+560*q*q,z=1.4+rnd(i,16)*3.2;glow(px,py,z*2.4,i%3?'255,235,180':'255,255,255',(1-q/l)*o)}}
 if(off<1)spr('bottle',1+wild,bx,by,k,o*(1-u(off,.8,1)),rot);
 if(jet>.02)glow(nx,ny,90*jet+20,'255,240,200',jet*o);
 // The cork comes straight at the viewer and is gone.
 const cq=u(t,pop,pop+.62);if(cq>0&&cq<1){const cx=lerp(0,W*.20,cq),cyy=-300-90*Math.sin(cq*2.4),z=.3+2.7*cq**2.2;for(let i=3;i>0;i--){const c2=Math.max(0,cq-i*.03);spr('cork',c2*22,lerp(0,W*.20,c2),-300-90*Math.sin(c2*2.4),.3+2.7*c2**2.2,.18*o*(1-cq**4))}spr('cork',cq*22,cx,cyy,z,o*(1-u(cq,.86,1)))}
 // The glasses.
 const g=back(u(t,2.35,2.95),1.2);if(g>0){const lvl=io(u(t,fill+.3,clink-.35))*11,near=io(u(t,clink-.28,clink)),apart=lerp(74,41,near)+ring(t,clink,.35)*16+u(t,clink,clink+.5)*16,tilt=.05+.17*near-.1*u(t,clink+.1,clink+.6),up=Math.sin(u(t,clink-.45,clink)*Math.PI*.5)*20;
  for(const s of[-1,1]){const gx=s*(apart+(1-g)*W*.7),gy=-128-up;glow(gx,gy-60,70,c,.35*o*g*(lvl/11));spr('flute',lvl,gx,gy,.66,o*g,-s*tilt,s,1);if(lvl>.5&&lvl<10.8){const top=gy-10-lvl*9;x.save();x.globalCompositeOperation='lighter';x.globalAlpha=.8*o;x.strokeStyle='rgb(255,205,95)';x.lineWidth=3.4;x.lineCap='round';x.beginPath();x.moveTo(gx+s*(26+Math.sin(t*20)*2),T+W*.1-200);x.quadraticCurveTo(gx+s*5,gy-200,gx,top);x.stroke();x.restore();glow(gx,top,17,'255,240,190',.8*o)}
   for(let i=0;i<12;i++){const p=(rnd(i,22)+t*(.5+rnd(i,23)*.5))%1;glow(gx+mid(i,24)*15,gy-2-p*lvl*9.5,1.8+rnd(i,25)*2,'255,250,225',.8*o*u(lvl,2,5)*(1-p*.4))}}
  const kx=0,ky=-232;flare(kx,ky,200,ring(t,clink,.55)*o,'255,230,170');sparks(t,clink,kx,ky,54,33,{v:560,g:460,life:1,col:'255,222,140'});for(let i=0;i<14;i++){const q=t-clink,l=.8+rnd(i,43)*.3;if(q<=0||q>l)continue;const a=-Math.PI/2+mid(i,44)*.8,v=230*(.5+rnd(i,45));const px=kx+Math.cos(a)*v*q,py=ky+30+Math.sin(a)*v*q+520*q*q;glow(px,py,5+rnd(i,46)*7,'255,214,120',o*(1-q/l));glow(px,py,2.4,'255,255,255',o*(1-q/l))}
  confetti(t,clink+.02,0,ky+20,46,55,{wide:1.5,v:640,cols:[[255,214,90],[255,240,190],[230,150,40],[255,255,255]],size:7,life:1.9})}
 for(let i=0;i<26;i++){const p=(rnd(i,52)+t*(.16+rnd(i,53)*.2))%1,px=L+rnd(i,54)*W+Math.sin(t*2+i)*7;glow(px,lerp(30,-400,p),2.2+rnd(i,55)*3.4,'255,232,170',o*.75*Math.sin(p*Math.PI)*u(t,pop,pop+.8))}
 flare(nx,ny,230,ring(t,pop,.4)*o,'255,240,200');wash('255,240,205',ring(t,pop,.2)*.3*o)}

/** Box of Chocolate: the lid swings back, gold light pours out and the truffles leap up. */
const CHOC={open:.85,out:1.25};
function chocolate(t,o){const {open,out:go}=CHOC,c='255,190,105';floorDark('70,34,10',o);
 const drop=u(t,0,.42),y0=-(1-inn(drop))*-0,fall=(1-drop**2)*-420,sq=ring(t,.42,.35),rattle=t>.5&&t<open?Math.sin(t*52)*.02*u(t,.5,open):0,lid=io(u(t,open,open+.5)),k=.70,by=-112+(drop<1?fall:0)+y0;
 const lit=lid*(1-u(t,3.6,4.1));beams(0,by-30,330,t*1.4,'255,200,110',lit*o*.8,11);glow(0,by-60,210,c,(.2+.5*lit)*o);stand(c,150,o*drop);
 cloudy(()=>{for(let i=0;i<10;i++){const q=u(t,.40,1.2+rnd(i,2)*.4);dust(q,(i%2?1:-1)*(70+out(q)*(40+rnd(i,3)*70)),-6-rnd(i,4)*10,(40+rnd(i,5)*34)*(.5+out(q)),o*.4,i,'214,178,140')}},3);
 const N=9,one=(i,far)=>{const st=go+i*.095,q=t-st;if(q<=0)return;const a=i/N*TAU*1.0+.4,rise=out(u(q,0,.75)),orb=t*.85+a,rx=(92+22*(i%3))*Math.min(1,W/390+.1),z=Math.sin(orb);if((z<0)!==far)return;const px=lerp(mid(i,11)*46,Math.cos(orb)*rx,io(u(q,.15,.8))),py=by-20-rise*(120+34*(i%3))+z*22+Math.sin(t*2.1+i)*6,s=(.50+.13*z)*back(u(q,0,.35),1.6)*(1-inn(u(t,3.55,4.05)));glow(px,py,46*s*1.4,c,.35*o);spr('tr'+(i%3+1),t*9+i*3,px,py,s,o,Math.sin(t*1.7+i)*.25);if(rnd(i,12)>.35)glint(px-14*s,py-18*s,26,Math.max(0,Math.sin(t*3.7+i*2.2))**12*o)};
 for(let i=0;i<N;i++)one(i,true);
 spr('chocbox',lid*17,0,by+sq*4,k*(1+.05*ring(t,open+.4,.4)),o,rattle,1+sq*.06,1-sq*.13);
 if(lit>0){glow(0,by-14,150,'255,214,140',.5*lit*o,60);for(let i=0;i<30;i++){const p=(rnd(i,31)+t*(.45+rnd(i,32)*.4))%1;glow(mid(i,33)*(70+70*p),by-20-p*230,2+rnd(i,34)*3.6,'255,226,150',lit*o*Math.sin(p*Math.PI))}}
 for(let i=0;i<N;i++)one(i,false);
 // Cocoa dust.
 for(let i=0;i<16;i++){const st=go-.1+i*.03,p=(t-st)/(1.5+rnd(i,41));if(p<=0||p>=1)continue;const a=-Math.PI/2+mid(i,42)*1.1,v=150*(.5+rnd(i,43));dust(p,Math.cos(a)*v*out(p),by-30+Math.sin(a)*v*out(p),(70+rnd(i,44)*60)*(.5+p),o*.6,i,'128,74,42')}
 sparks(t,go-.05,0,by-30,46,51,{a0:-Math.PI*.92,a1:-Math.PI*.08,v:520,g:520,life:1.1,col:'255,215,130'});flare(0,by-40,200,ring(t,open+.4,.6)*o,'255,215,140');motes(t,14,c,o)}

/** Bouquet: it blooms up out of a storm of petals, with butterflies. */
function bouquet(t,o){const c='255,140,175';floorDark('95,22,52',o);const g=back(u(t,.55,1.35),1.25),bye=inn(u(t,4.05,4.6)),cy=-200,k=.76*g*(1-bye*.5);
 beams(0,cy,340,t,'255,200,215',o*g*.55,10);glow(0,cy,230,c,.42*o*g);stand(c,120,o*g);
 const petals=(a,b,near)=>{for(let i=a;i<b;i++){const st=.9+i*.012,q=t-st,l=2.4+rnd(i,3)*1.2;if(q<=0||q>l)continue;const an=-Math.PI/2+mid(i,4)*2.2,v=(near?430:330)*(.4+.8*rnd(i,5)),dr=(1-Math.exp(-q*2.2))/2.2,px=Math.cos(an)*v*dr+Math.sin(q*2.2+i)*22,py=cy+Math.sin(an)*v*dr+46*q*q+16*q,s=(near?.30:.2)*(.6+.8*rnd(i,6));spr('petal',t*(9+rnd(i,7)*8)+i*3,px,py,s,o*(1-inn(q/l)),i+q*1.6)}};
 // Petals swirl in before it blooms.
 for(let i=0;i<34;i++){const p=u(t,i*.008,.75+i*.008);if(p>=1)continue;const a=i*.8+p*5.5,r=lerp(W*.62,14,io(p));spr('petal',t*15+i*3,Math.cos(a)*r,cy+Math.sin(a)*r*.62,.24*(1-p*.4),o*Math.min(1,p*5),a)}
 petals(0,30,false);const sway=Math.sin(t*1.5);spr('bouquet',9.5+9.5*Math.sin(t*1.7-1),0,-146+(1-g)*60-bye*30,k,o*(1-bye),sway*.03);petals(30,64,true);
 for(let i=0;i<3;i++){const q=u(t,1.3+i*.35,4.5),a=t*(1.25+.2*i)+i*2.2;if(q<=0)continue;const px=Math.cos(a)*(118+i*20)*Math.min(1,W/400),py=cy-62+Math.sin(a*1.6)*44-i*18;glow(px,py,34,'255,150,230',.32*o);spr('butterfly',t*24+i*5,px,py,.27-.03*i,o*Math.min(1,q*7),Math.sin(a)*.35)}
 for(let i=0;i<7;i++)glint(mid(i,20)*88,cy-40+mid(i,21)*62,34,Math.max(0,Math.sin(t*2.7+i*1.7))**12*o*g,'255,240,245');
 flare(0,cy-20,200,ring(t,1.05,.7)*o,'255,190,210');motes(t,22,'255,190,210',o)}

/** Spartans: an army marches out of the dust, then three shouts with every spear up. The last one is held. */
const WAR={shout:[1.6,2.45,3.3],hold:5.05};
function spartans(t,o){const {shout,hold}=WAR,c='255,130,55',last=shout[2];
 let sx=0,sy=0;for(const[i,b]of shout.entries()){const q=quake(t,b+.05,i===2?1.5:.5,i===2?9:6);sx+=q[0];sy+=q[1]}for(let i=0;i<5;i++){const q=quake(t,.18+i*.27,.2,2.4);sy+=q[1]}
 floorDark('110,34,10',o);if(!BOXED)shade([[0,'0,0,0',0],[.45,'60,14,6',.10],[.66,'120,38,10',.34],[1,'20,6,6',.55]],o);x.save();x.translate(sx,sy);
 glow(0,-196,W*.8,'255,110,40',.42*o,150);
 // Smoke of burning things on the skyline.
 cloudy(()=>{for(let i=0;i<9;i++){const p=(rnd(i,2)+t*.05)%1;puff(.35+.2*rnd(i,3),L+((i+.5)/9)*W+Math.sin(t*.4+i)*10,-190-p*130,190+rnd(i,4)*120,o*.4*Math.sin(p*Math.PI),rnd(i,5)*6+t*.1,'120,62,48')}},4);
 const come=out(u(t,0,1.45)),leave=io(u(t,hold,5.9));
 /** How far up a man's spear is: 0 marching, 1 shouting. */
 const roar=d=>{let v=0;shout.forEach((b,i)=>{const up=back(u(t,b-.04+d,b+.14+d),1.5),dn=i===2?1-io(u(t,hold-.1,hold+.25)):1-io(u(t,b+.5+d,b+.72+d));v=Math.max(v,up*dn)});return v};
 const man=(px,fy,k,i,al=1)=>{const d=rnd(i,7)*.07,r=roar(d),fr=r>.02?12+Math.min(8,Math.round(r*8)):Math.floor((t*1.85+(i%2)*.5)*12)%12,tremble=r>.9?Math.sin(t*50+i)*.8:0;haze(px,fy+2,62*k,9*k,'0,0,0',.75*al*o);spr('spartan',fr,px+tremble,fy-228*k-r*5*k,k*(1+.03*r),al*o)};
 const rows=[[Math.ceil(W/66)+2,66,-122,.37,.62],[Math.ceil(W/100)+1,100,-82,.53,.4],[Math.ceil(W/150)+1,150,-36,.74,.16]];
 rows.forEach(([n,gap,y,k,fog],r)=>{const e=out(u(t,.05+(2-r)*.0,1.2+r*.12)),z=lerp(.80,1,e);for(let i=0;i<n;i++){const px=(i-(n-1)/2)*gap+(r%2?0:gap*.0);if(r===2&&Math.abs(px)<56)continue;man(px*z,y-(1-e)*46+leave*0,k*z,r*20+i,Math.min(1,t*4))}
  haze(0,y+4,W*.75,58+r*10,'64,24,14',fog*o);
  cloudy(()=>{for(let i=0;i<9;i++){const p=(rnd(i+r*9,31)+t*(.42+rnd(i,32)*.2))%1;dust(p,L+rnd(i+r*9,33)*W,y+2-p*16,(60+rnd(i,34)*60)*(.6+.5*r*.4)*(.5+p),o*.34,i,'196,140,104')}},3);});
 // The leader steps out in front.
 const le=out(u(t,.45,1.5)),lk=.96*lerp(.72,1,le);if(le>0){man(0,lerp(-52,16,le),lk,99,Math.min(1,le*3))}
 const mouth=[4*lk,16-184*lk-78*lk];
 for(const[i,b]of shout.entries()){const big=i===2,q=t-b-.06;if(q<0)continue;
  const n=big?4:1;for(let j=0;j<n;j++){const p=(q-j*.3)/(big?.95:.7);if(p>0&&p<1&&(!big||t<hold))wave(mouth[0],mouth[1],40+out(p)*W*.85,30+out(p)*W*.5,(1-p)**1.5*.34*o)}
  cloudy(()=>{for(let j=0;j<18;j++){const p=q/(1.05+rnd(j,41)*.5);if(p<=0||p>=1)continue;const d=j%2?1:-1;dust(p,d*(30+out(p)*(60+rnd(j+i*7,42)*W*.42)),14-rnd(j,43)*16-p*20,(60+rnd(j,44)*66)*(.5+out(p)),o*.55,j,'214,158,118')}},3);}
 for(const[i,b]of shout.entries()){sparks(t,b+.04,0,10,i===2?46:22,51+i*9,{a0:-Math.PI,a1:0,v:i===2?620:420,g:520,life:1.1,col:'255,176,90'});wash('255,150,70',ring(t,b+.03,.28)*(i===2?.24:.15)*o)}
 // Embers.
 for(let i=0;i<34;i++){const p=(rnd(i,61)+t*(.13+rnd(i,62)*.16))%1;glow(L+rnd(i,63)*W+Math.sin(t*1.6+i)*16,lerp(26,-420,p),1.8+rnd(i,64)*3,'255,150,60',o*Math.sin(p*Math.PI)*(.6+.4*Math.sin(t*9+i)))}
 x.restore();
 // The roar in letters: short and small twice, then the long one, which keeps rolling outwards for as long as they hold it.
 const wy=Math.max(T+56,-470)+sy,ww=Math.min(W*.92,WIDE?430:400),wk=ww/SHEETS['t-awoo'].w,gone=1-io(u(t,hold,hold+.4));
 for(const b of shout.slice(0,2)){const q=(t-b)/.72;if(q>0&&q<1)spr('t-awoo',0,sx*1.4,wy+10,wk*(.42+.34*back(q*3,2)+.10*q),o*Math.min(1,q*8)*(1-inn(q)),Math.sin(t*40)*.012)}
 if(t>last+.5)for(let j=0;j<6;j++){const q=((t-last-.5)-j*.27)/.8;if(q>0&&q<1&&t-q*.8<hold)spr('t-awoo',0,sx,wy,wk*(1+.62*out(q)),(1-q)**1.6*.42*o,0,1,1,true)}
 title('t-awoo',t,last+.02,sx*1.4,wy,ww*(1+.03*Math.sin(t*38)*(t<hold?1:0)),o*gone,{gap:.075,sweep:9})}

/** Supercar: drifts in sideways, two revs with fire from the pipes, a burnout, gone. */
const CAR={stop:1.15,revs:[1.5,2.34],go:3};
/** A point on the car (forward, left, up, in car lengths) as sheet px, for a view turned `a` radians. */
const onCar=(f,s,z,a)=>{const c=Math.cos(a),n=Math.sin(a),X=f*c-s*n,Y=f*n+s*c,S=106;return[X*S,-(z-.45)*.982*S-Y*.191*S]};
function supercar(t,o){const {stop,revs,go}=CAR,c='255,110,55';floorDark('70,20,10',o);
 const inP=out(u(t,0,stop)),burn=u(t,go,go+.42),q=Math.max(0,t-go-.36),away=1100*q*q+140*q,k=.86,fy=-10;
 let ang=lerp(-3.7,-.62,back(u(t,.05,stop+.1),1.1));ang=lerp(ang,0,io(u(t,go-.05,go+.45)))+Math.sin(t*44)*.012*burn*(q?0:1);
 let rev=0;for(const b of revs)rev=Math.max(rev,ring(t,b,.62));const idle=t>stop&&t<go?Math.sin(t*52)*.7*(.3+rev):0,cx=lerp(-W*.72-150,0,inP)+away,cy=fy-50*k+idle-Math.abs(idle)*.3,spin=48*(((ang/TAU)%1)+1);
 const dirX=Math.cos(ang);
 // City lights, out of focus.
 for(let i=0;i<22;i++){const px=L+rnd(i,2)*W,py=-190-rnd(i,3)*170;glow(px-inP*20,py,12+rnd(i,4)*20,['255,90,60','255,190,90','120,170,255','255,80,160'][i%4],o*(.16+.13*Math.sin(t*2+i)))}
 glow(0,fy+8,W*.7,c,.36*o,60);haze(cx,fy+8,170*k,18,'0,0,0',.9*o*(q>1?0:1));
 // Rubber on the road, then fire along it.
 const x1=Math.min(cx-60,R+60),lit=u(t,go+.3,go+.55)*(1-u(t,4.9,5.9));if(t>.15){x.save();x.globalAlpha=.6*o*(1-u(t,5,6));x.strokeStyle='#070709';x.lineWidth=7;x.lineCap='round';for(const[y,b]of[[fy+3,14],[fy+17,-6]]){x.beginPath();x.moveTo(L-30,y+b);x.quadraticCurveTo(lerp(L,x1,.6),y+b*.2,x1,y);x.stroke()}x.restore()}
 if(lit>0)for(let i=0;i<30;i++){const px=-78+i*(R+90)/29;if(px>cx-120)break;const h=(.30+.34*rnd(i,6))*(.75+.25*Math.sin(t*9+i*2)),age=u(t,go+.3+i*.012,go+.5+i*.012);for(const y of[fy+4,fy+18]){spr('flame',t*22+i*5,px+(y>fy+10?9:0),y,h*.62,o*lit*age,Math.PI,1,.62)}spr('flame',t*22+i*5,px+4,fy+16,h*.62,.22*o*lit*age,0,1,.4,true);glow(px,fy+14,26,'255,176,70',.55*o*lit*age,11);if(i%3===0)glow(px,fy,46,'255,130,50',.3*o*lit*age)}
 // Tyre smoke.
 const smoke=(st,x0,i,big)=>{const p=(t-st)/(1.35+rnd(i,11)*.8);if(p<=0||p>=1)return;puff(p,x0-(18+rnd(i,12)*60)*out(p)*(big?1.8:1)+mid(i,13)*(big?34+W*.14:34),fy+10-out(p)*(22+rnd(i,14)*(big?110:52)),(62+rnd(i,15)*62)*(.4+1.5*out(p))*(big?1.25:1),o*.82,rnd(i,16)*6+p,i%2?'236,230,234':'204,196,204')};
 cloudy(()=>{for(let i=0;i<26;i++){const st=.05+i*.045,xx=lerp(-W*.72-150,0,out(u(st,0,stop)));smoke(st,xx-40,i,false)}},3);
 cloudy(()=>{for(let i=0;i<26;i++)smoke(go+i*.022,-84,40+i,true)},3);
 // Fire from the pipes.
 const pipe=onCar(-1.86,0,.44,ang),fire=Math.max(rev*rev,burn*(q>1.4?0:1));if(fire>.03)for(const s of[-.13,.13]){const p=onCar(-1.92,s,.44,ang),e=onCar(-3,s,.44,ang),a=Math.atan2(e[1]-p[1],e[0]-p[0])-Math.PI/2,L2=(.18+.34*fire)*(.85+.15*Math.sin(t*61));spr('flame',t*30+s*20,cx+p[0]*k,cy+p[1]*k,.44*k*(.7+.5*fire),o*Math.min(1,fire*1.8),a,1,L2*1.5);glow(cx+p[0]*k,cy+p[1]*k,70*fire,'255,150,60',.8*fire*o)}
 for(const b of revs)sparks(t,b+.02,cx+pipe[0]*k,cy+pipe[1]*k,16,21+b*9,{a0:Math.PI*.85,a1:Math.PI*1.25,v:420,g:300,life:.55,col:'255,190,110'});
 // Speed: ghosts of itself, then streaks.
 if(cx-260<R){const v=t<stop?(1-inP)*46:q*60;for(let i=4;i>0;i--)if(v>4)spr('car',spin,cx-i*v*.42,cy,k,.13*o);x.save();x.globalAlpha=.2;spr('car',spin,cx,fy*2+30-cy+20,k,o,0,1,-1);x.restore();spr('car',spin,cx,cy,k,o,rev*-.012*dirX+burn*-.02*(q?1:0),1,1)}
 // Lamps.
 const lamp=io(u(t,stop,stop+.2))*o*(q>1?0:1);if(lamp>0)for(const s of[-.7,.7]){const p=onCar(1.52,s,.46,ang),near=s<0?1:.6;flare(cx+p[0]*k,cy+p[1]*k,(58+60*rev+90*ring(t,stop+.05,.5))*near,lamp*(.75+.25*rev),'255,240,205')}
 if(q>0&&q<1.1)for(let i=0;i<26;i++){const px=R-((rnd(i,31)*W*2+(1-0)*0+t*2400)%(W+300))*-1-W-150+0,py=fy+10-rnd(i,32)*150,a=(1-q/1.1);x.save();x.globalCompositeOperation='lighter';x.globalAlpha=a*.6*rnd(i,33)*o;x.fillStyle='rgb(255,215,180)';x.fillRect(px,py,70+rnd(i,34)*150,1+rnd(i,35)*1.8);x.restore()}
 sparks(t,go+.3,-60,fy+8,40,71,{a0:Math.PI*.95,a1:Math.PI*1.35,v:760,g:420,life:.9,col:'255,190,100'});wash('255,150,80',(ring(t,revs[0],.2)*.10+ring(t,revs[1],.2)*.13+ring(t,go+.3,.3)*.2)*o);
 for(let i=0;i<18;i++){const p=(rnd(i,81)+t*(.12+rnd(i,82)*.14))%1;glow(L+rnd(i,83)*W,lerp(20,-360,p),1.6+rnd(i,84)*2.6,'255,150,80',o*lit*Math.sin(p*Math.PI))}}

/** A soft beam from a lamp at (x0,y0), `a` its angle and `w` its spread. */
function lampBeam(x0,y0,a,w,len,col,o){if(o<=.01)return;x.save();x.globalCompositeOperation='lighter';x.translate(x0,y0);x.rotate(a);const g=x.createLinearGradient(0,0,len,0);g.addColorStop(0,`rgba(${col},${.62*o})`);g.addColorStop(.35,`rgba(${col},${.24*o})`);g.addColorStop(1,`rgba(${col},0)`);x.fillStyle=g;for(const k of[1,.55]){x.beginPath();x.moveTo(0,-3);x.lineTo(len,-len*w*k);x.lineTo(len,len*w*k);x.lineTo(0,3);x.fill()}x.restore();glow(x0,y0,26,col,o)}
/** A thin laser line with a glow. */
function laser(x0,y0,a,len,col,o){if(o<=.01)return;x.save();x.globalCompositeOperation='lighter';x.lineCap='round';const x1=x0+Math.cos(a)*len,y1=y0+Math.sin(a)*len;for(const[w,k]of[[9,.12],[3.6,.35],[1.2,1]]){x.strokeStyle=k===1?'rgb(255,255,255)':`rgb(${col})`;x.globalAlpha=cl(o*k);x.lineWidth=w;x.beginPath();x.moveTo(x0,y0);x.lineTo(x1,y1);x.stroke()}x.restore()}

/** Party Celebration: the mirror ball drops, the lights sweep and the poppers go off on the beat. */
const PARTY={pops:[.7,.95,2.3,2.55,3.6],beat:60/124,first:.7};
const LAMPS=['255,60,140','70,190,255','255,205,70','150,95,255','70,255,170'];
function party(t,o){const {pops,beat,first}=PARTY,n=(t-first)/beat,b=t<first?0:(1-(n%1))**2.2,bi=Math.max(0,Math.floor(n)),on=u(t,.35,.9)*(1-u(t,5.2,5.75)),col=LAMPS[bi%5];
 wash('8,4,26',.46*o);shade([[0,'60,10,90',.34],[.5,'20,6,60',.05],[1,'120,20,90',.5]],o);
 const by=lerp(T-170,T+Math.min(172,H*.27),back(u(t,.1,.75),1.15))-inn(u(t,5.1,5.7))*300;
 // Spots of light thrown by the ball.
 for(let i=0;i<64;i++){const a=t*.55+i*2.399,r=(.25+.75*rnd(i,2))*Math.hypot(W,H)*.62,px=Math.cos(a)*r,py=by+Math.sin(a)*r*.92,z=5+11*rnd(i,3)*(r/400);if(py<T-20||py>B+20)continue;glow(px,py,z*1.7,LAMPS[i%5],on*o*(.35+.4*b),z)}
 for(let i=0;i<6;i++){const s=i%2?1:-1,px=s*(W*.5-14-Math.floor(i/2)*W*.13);lampBeam(px,B+8,-Math.PI/2-s*(.34+.32*Math.sin(t*1.7+i*1.3)),.085,H*.98,LAMPS[(i+bi)%5],on*o*(.45+.5*b))}
 for(let i=0;i<8;i++){const s=i%2?1:-1;laser(s*W*.5,T+H*.16,s>0?Math.PI-.15-.55*(.5+.5*Math.sin(t*2.3+i*.5))-i*.045:.15+.55*(.5+.5*Math.sin(t*2.3+i*.5))+i*.045,Math.hypot(W,H),i%3?'80,255,190':'255,80,200',on*o*u(t,1.2,1.6)*(bi%4<2?.75:.25))}
 glow(0,by,240,'255,255,255',.28*on*o*(1+b));x.save();x.strokeStyle=`rgba(210,210,225,${.7*o})`;x.lineWidth=1.6;x.beginPath();x.moveTo(0,T-10);x.lineTo(0,by-92);x.stroke();x.restore();spr('mirror',t*13,0,by,.78*(1+.02*b),o);for(let i=0;i<6;i++)glint(mid(i,8)*70,by+mid(i,9)*66,58,Math.max(0,Math.sin(t*5+i*1.9))**10*o,LAMPS[i%5]);
 const BL=['balloonA','balloonB','balloonC'];const balls=(a,e,near)=>{for(let i=a;i<e;i++){const p=u(t,.5+i*.2,3.9+i*.24);if(p<=0||p>=1)continue;const px=(rnd(i,20)-.5)*W*.96+Math.sin(t*1.4+i*2)*16,py=lerp(B+110,T-130,p**.94),k=(near?.62:.40)*(.8+.4*rnd(i,21)),lean=Math.cos(t*1.4+i*2)*.1;x.save();x.globalAlpha=.7*o;x.strokeStyle='rgba(255,255,255,.7)';x.lineWidth=1;x.beginPath();x.moveTo(px,py+88*k);x.quadraticCurveTo(px+14*Math.sin(t*3+i),py+130*k,px-6*Math.sin(t*2+i),py+178*k);x.stroke();x.restore();spr(BL[i%3],0,px,py,k,o,lean)}};
 balls(0,6,false);
 // The word lands on the beat and hops with it.
 const hop=b*13;title('t-party',t,1.15,0,Math.min(H*.03,40)-hop,Math.min(W*.84,430)*(1+.035*b),o*(1-u(t,5.1,5.5)),{gap:.10,from:'pop',sweep:1.94});
 pops.forEach((at,i)=>{const mid0=i===4,sides=mid0?[-1,1]:[i%2?1:-1];for(const s of sides){const px=s*(W*.5-34),py=B-86;confetti(t,at,px-s*18,py-34,mid0?96:84,i*31+(s>0?7:0),{a:-Math.PI/2-s*.42,wide:.42,v:mid0?1120:980,life:3,size:9});sparks(t,at,px-s*18,py-34,18,i*13+3,{a0:-Math.PI*.75,a1:-Math.PI*.25,v:640,life:.6});glow(px-s*18,py-40,170,'255,240,200',ring(t,at,.3)*o);for(let j=0;j<4;j++)dust(u(t,at,at+.9+j*.1),px-s*(20+j*13),py-46-j*22-u(t,at,at+1)*40,60+j*14,.9*o,j,'235,230,240')}});
 for(const s of[-1,1]){const at=s<0?.7:.95,k=pops.filter((q,i)=>i===4||(i%2?1:-1)===s).reduce((v,q)=>Math.max(v,ring(t,q,.35)),0),e=back(u(t,at-.55,at-.12),1.4)*(1-inn(u(t,5,5.6)));if(e>0)spr('popper',0,s*(W*.5-34)+s*k*10,B-62+(1-e)*190+k*14,.62*(1+k*.08),o,-s*.10,-s,1)}
 balls(6,12,true);wash(col,b*.055*on*o);for(const at of pops)wash('255,255,255',ring(t,at,.16)*.12*o)}

/** Smoke Out: a flick of the lighter and the room fills up. */
const HAZE={flick:.22,sign:1.5,clear:6.6};
function smokeOut(t,o){const {flick,sign,clear}=HAZE,fill=io(u(t,.5,2.6)),gone=io(u(t,clear,7.6)),a=o*(1-gone),beat=60/76;
 wash('3,14,8',.62*o*(1-gone*.6));shade([[0,'4,30,14',.35],[.6,'6,40,18',.2],[1,'10,70,30',.5]],a);
 // Slow stage lights: red, gold, green.
 const RGG=['255,60,50','255,200,60','70,255,110'];for(let i=0;i<6;i++){const s=(i-2.5)/2.5;lampBeam(s*W*.46,T-10,Math.PI/2-s*.42+Math.sin(t*.7+i*1.1)*.3,.10,H*1.05,RGG[i%3],a*.62*u(t,1,1.9))}
 const cloud=(from,to,front)=>cloudy(()=>{for(let i=from;i<to;i++){const life=3.4+rnd(i,2)*1.6,p=((t-.45)/life+rnd(i,3)*.999)%1,st=(t-.45)-p*life;if(t<.45||st<-.02&&t<.45+life&&p*life>t-.45)continue;const px=L+rnd(i+Math.floor((t-.45)/life+rnd(i,3))*7,4)*W,py=lerp(B+70,T+H*(front?.42:.02),p**.86),z=(front?390:520)*(.7+.6*rnd(i,5))*(.55+.75*p),dr=Math.sin(t*.5+i)*34,sh=Math.sin(Math.min(1,p*1.25+.08)*Math.PI)**.6,c=['120,225,140','165,235,170','190,215,195','110,210,170'][i%4];haze(px+dr,py-gone*260,z*.52,z*.42,c,a*fill*sh*(front?.20:.34));puff(.30+p*.5,px+dr,py-gone*260,z,a*(front?.30:.40)*fill*sh,rnd(i,6)*6+t*.12*(i%2?1:-1),c)}},4);
 cloud(0,17,false);
 // The lighter comes up, sparks, and burns.
 const le=out(u(t,0,.24))*(1-inn(u(t,1.35,1.8)));if(le>0){const ly=B-H*.24+(1-le)*260,k=.8,on=u(t,flick,flick+.14)*(1-u(t,1.3,1.42));spr('lighter',0,-20,ly,k,o,-.05);if(on>0){const h=.36*(.9+.1*Math.sin(t*47))*on;glow(-52,ly-104,210,'255,160,60',.55*on*o);spr('flame',t*24,-46,ly-86,.34,on*o,Math.PI+Math.sin(t*9)*.06,1,h*1.6);glow(-46,ly-92,34,'90,150,255',.7*on*o,22)}sparks(t,flick-.06,-46,ly-92,26,5,{a0:-Math.PI*.95,a1:-.05*Math.PI,v:340,life:.5,col:'255,225,150'})}
 // Munchies float by.
 const SN=['donut','cookie','pizza'];for(let i=0;i<9;i++){const p=u(t,1.95+i*.36,5.0+i*.36);if(p<=0||p>=1)continue;const s=i%2?1:-1,px=s*W*(.13+.31*rnd(i,31))+Math.sin(t*1.1+i*2)*22,py=lerp(B+110,T-120,p),k=(.62+.5*rnd(i,32))*(1-gone);glow(px,py,96*k,'140,255,160',.24*a);spr(SN[i%3],t*9+i*5,px,py,k,o*Math.min(1,(1-p)*6)*(1-gone),Math.sin(t*.9+i)*.5)}
 cloud(17,27,true);
 const pulse=t>sign?(1-((t-sign)/beat)%1)**2:0,ty=-H*.12;if(t>sign)glow(0,ty,W*.6,'80,255,120',(.28+.18*pulse)*a,120);title('t-smoke',t,sign,0,ty+Math.sin(t*1.6)*5,Math.min(W*.92,480)*(1+.02*pulse),a,{gap:.08,sweep:2.4});
 cloud(27,33,true);for(let i=0;i<22;i++){const p=(rnd(i,71)+t*(.07+rnd(i,72)*.08))%1;glow(L+rnd(i,73)*W+Math.sin(t+i)*22,lerp(B,T,p),2+rnd(i,74)*3.4,i%3?'150,255,170':'255,220,120',a*Math.sin(p*Math.PI)*fill)}wash('255,190,110',ring(t,flick,.25)*.12*o)}

// Frost: ferns of ice that grow in from the edges, drawn once.
let FROST=null;
function fern(g,sx,sy,a,len,d,sd){let px=sx,py=sy,an=a;const n=Math.max(2,Math.round(len/11));g.moveTo(px,py);for(let k=1;k<=n;k++){an+=(rnd(sd+k,81)-.5)*.22;const nx=px+Math.cos(an)*len/n,ny=py+Math.sin(an)*len/n;g.lineTo(nx,ny);if(k<n&&rnd(sd+k,82)>.18){const f=k/n,bl=len*(.2+rnd(sd+k,83)*.26)*(1-f*.65);for(const q of[-1,1]){if(rnd(sd+k,84+q)<.2)continue;const ba=an+q*(.75+rnd(sd+k,86+q)*.5);if(d<1&&bl>16){fern(g,nx,ny,ba,bl,d+1,sd*7+k*13+q);g.moveTo(nx,ny)}else{g.moveTo(nx,ny);g.lineTo(nx+Math.cos(ba)*bl,ny+Math.sin(ba)*bl);g.moveTo(nx,ny)}}}px=nx;py=ny}}
function frost(p,o){if(p<=0||o<=.01)return;if(!FROST||FROST.w!==W||FROST.h!==H){const c=canvasOf(Math.ceil(W*1.6),Math.ceil(H*1.6)),g=c.getContext('2d');g.scale(1.6,1.6);g.lineCap='round';g.lineJoin='round';const reach=Math.min(W,H),N=Math.max(26,Math.round((W+H)/32));
  for(let i=0;i<N;i++){const s=i%4,q=rnd(i,1),ln=reach*(.12+.26*rnd(i,2));let sx,sy,a;if(s===0){sx=q*W;sy=0;a=Math.PI/2}else if(s===1){sx=W;sy=q*H;a=Math.PI}else if(s===2){sx=q*W;sy=H;a=-Math.PI/2}else{sx=0;sy=q*H;a=0}g.beginPath();fern(g,sx,sy,a+(rnd(i,3)-.5)*1.1,ln,0,i*31+5);g.strokeStyle='rgba(150,210,255,.22)';g.lineWidth=4;g.stroke();g.strokeStyle='rgba(240,250,255,.8)';g.lineWidth=1.05;g.stroke()}
  const e=g.createRadialGradient(W/2,H/2,Math.min(W,H)*.34,W/2,H/2,Math.hypot(W,H)*.54);e.addColorStop(0,'rgba(215,240,255,0)');e.addColorStop(.6,'rgba(205,234,255,.18)');e.addColorStop(1,'rgba(235,248,255,.72)');g.fillStyle=e;g.fillRect(0,0,W,H);FROST={c,w:W,h:H,m:canvasOf(Math.ceil(W),Math.ceil(H))}}
 let pic=FROST.c;if(p<1){pic=FROST.m;const g=pic.getContext('2d'),r=Math.hypot(W,H)/2,far=r*(1.05-.95*p);g.globalAlpha=1;g.globalCompositeOperation='copy';g.drawImage(FROST.c,0,0,W,H);g.globalCompositeOperation='destination-out';const v=g.createRadialGradient(W/2,H/2,Math.max(0,far-r*.3),W/2,H/2,far);v.addColorStop(0,'#000');v.addColorStop(1,'rgba(0,0,0,0)');g.globalAlpha=1-u(p,.85,1);g.fillStyle=v;g.fillRect(0,0,W,H)}
 x.save();x.globalAlpha=cl(o);x.drawImage(pic,L,T,W,H);x.restore()}
/** Cracks run out from where something hit the ice. */
function crack(cx,cy,i,q,o,size=1){const g=out(u(q,0,.16));if(g<=0||o<=.01)return;x.save();x.lineJoin='round';x.lineCap='round';for(let pass=0;pass<2;pass++){x.beginPath();for(let r=0;r<9;r++){const a=r/9*TAU+rnd(i*9+r,21)*.6,ln=(54+rnd(i*9+r,22)*120)*g*size;x.moveTo(cx,cy);let ox=cx,oy=cy;for(let k=1;k<=5;k++){const f=k/5,j=(rnd(i*9+r,23+k)-.5)*20*f;ox=cx+Math.cos(a)*ln*f-Math.sin(a)*j;oy=cy+Math.sin(a)*ln*f+Math.cos(a)*j;x.lineTo(ox,oy);if(k===3){const b=a+(rnd(i*9+r,30)-.5)*1.6;x.lineTo(ox+Math.cos(b)*ln*.24,oy+Math.sin(b)*ln*.24);x.moveTo(ox,oy)}}}x.strokeStyle=pass?`rgba(255,255,255,${.92*o})`:`rgba(110,190,255,${.42*o})`;x.lineWidth=pass?1.2:4.6;x.stroke()}x.restore()}

/** Ice Out: the screen freezes over, diamonds smash into it on the beat, then all of it breaks. */
const ICE={gem:.3,first:1.8,step:.34,hits:13,sign:1.5,smash:6.7};
function iceOut(t,o){const {gem,first,step,hits,sign,smash}=ICE,up=t<smash,grow=out(u(t,0,1.3)),keep=1-u(t,smash,smash+.12),gy=-H*.10;
 let sx=0,sy=0;for(let i=0;i<hits;i++){const q=quake(t,first+i*step,.28,i%4===0?6:3.4);sx+=q[0];sy+=q[1]}{const q=quake(t,smash,.7,13);sx+=q[0];sy+=q[1]}
 wash('4,12,28',(.42+.2*grow)*o*(up?1:1-u(t,smash,smash+.9)));shade([[0,'40,130,220',.34],[.5,'20,70,150',.12],[1,'60,160,240',.42]],o*grow*keep);x.save();x.translate(sx,sy);
 // Cold breath rolls in low.
 cloudy(()=>{for(let i=0;i<14;i++){const p=(rnd(i,2)+t*(.10+.05*rnd(i,3)))%1;puff(.2+p*.6,L+((rnd(i,4)+t*.03*(i%2?1:-1))%1+1)%1*W,B-30-p*170,(220+rnd(i,5)*160)*(.7+.5*p),o*.34*grow*keep*Math.sin(p*Math.PI),rnd(i,6)*6,'190,226,255')}},4);
 for(let i=0;i<hits;i++){const at=first+i*step,q=t-at;if(q<0)continue;crack(mid(i,12)*W*.40,mid(i,13)*H*.40,i,q,o*keep*(1-u(q,1.6,2.6)),W>600?1.25:1)}
 frost(grow,o*.95*keep);
 // The big stone.
 const g=back(u(t,gem,gem+.55),1.5)*keep,b=t>first?(1-((t-first)/step/2)%1)**2:0;if(g>0){beams(0,gy,Math.hypot(W,H)*.5,t*1.7,'170,222,255',o*g*(.55+.3*b),13);glow(0,gy,240,'120,200,255',(.5+.25*b)*o*g);const k=1.02*g*(1+.03*b);spr('diamond',t*11,0,gy+Math.sin(t*1.5)*6,k,o,Math.sin(t*1.1)*.05);for(let i=0;i<6;i++)glint(mid(i,41)*96,gy-24+mid(i,42)*56,72,Math.max(0,Math.sin(t*4.4+i*2.1))**10*o*g,'225,244,255',t*.2);flare(-30,gy-46,250,(ring(t,gem+.4,.7)+.3*b)*o*g,'200,232,255')}
 // Diamonds fly past the stone and into the glass.
 for(let i=0;i<hits;i++){const at=first+i*step,p=(t-at)/.36+1,tx=mid(i,12)*W*.40,ty=mid(i,13)*H*.40,z=(.40+.22*rnd(i,14))*(W>600?1.2:1);if(p<=0)continue;
  if(p<1){const e=p**2.2;for(let j=2;j>=0;j--){const f=Math.max(0,p-j*.06)**2.2;spr('diamond',t*34+i*5,lerp(mid(i,15)*30,tx,f),lerp(gy,ty,f),z*(.08+.95*f),o*(j?.2:1),(1-f)*4+i)}glow(lerp(0,tx,e),lerp(gy,ty,e),70*e,'170,225,255',.5*o)}
  else if(up||t-smash<.05){const q=t-at;flare(tx,ty,150,ring(t,at,.3)*o,'210,238,255');for(let j=0;j<7;j++){const a=j/7*TAU+rnd(i*7+j,50),v=150+rnd(i*7+j,51)*300,px=tx+Math.cos(a)*v*q*.7,py=ty+Math.sin(a)*v*q*.6+620*q*q;if(py>B+30||q>1)continue;spr('shard',q*30+j*3,px,py,.10+.16*rnd(i*7+j,52),o*(1-q),a)}if(q<1.25)spr('diamond',t*20+i*3,tx+mid(i,17)*110*q,ty-60*q+700*q*q,z*(1-.2*q),o*(1-u(q,.8,1.2)),i+q*3*mid(i,18))}}
 for(let i=0;i<34;i++){const p=(rnd(i,61)+t*(.12+rnd(i,62)*.14))%1,z=1.4+rnd(i,63)*3;glow(L+rnd(i,64)*W+Math.sin(t*1.3+i)*18,lerp(T-10,B+10,p),z*1.7,'235,247,255',o*.9*grow*keep*(.5+.5*Math.sin(t*3+i)))}
 x.restore();if(up)title('t-ice',t,sign,sx*1.3,H*.20+sy*1.3,Math.min(W*.92,470),o,{gap:.10,sweep:2});
 // It all goes: big pieces fall past the viewer.
 if(!up){const q=t-smash;crack(0,0,77,q,o*(1-u(q,.1,.3)),3.4);for(let i=0;i<46;i++){const z=.35+1.5*rnd(i,75)**2,px=mid(i,70)*W*.55*(1+q*.9*z),py=mid(i,72)*H*.55+(mid(i,73)*120-60)*q+900*q*q*(.55+rnd(i,74)*.7);if(py>B+140)continue;spr('shard',q*(14+rnd(i,76)*26)+i*3,px,py,z*(1+q*.9),o*(1-u(q,.85,1.25)),rnd(i,77)*6+q*mid(i,78)*5)}cloudy(()=>{for(let i=0;i<8;i++)puff(u(q,.02,1.2+rnd(i,81)*.3),mid(i,82)*W*.4,mid(i,83)*H*.36,260+rnd(i,84)*200,.3*o,i,'120,180,235',true)},3);}
 wash('225,244,255',(ring(t,smash,.34)*.75+ring(t,gem+.35,.3)*.2)*o)}

/** Nice: a neon sign stutters on, and somebody blows kisses. */
const NEON={on:[.35,.52,.62,.95,1.12],kiss:[1.9,2.75,3.6,4.45,5.3],off:7.15};
function nice(t,o){const {on,kiss,off}=NEON,c='255,50,130';let lit=0;if(t>on[4])lit=1;else if((t>on[0]&&t<on[1])||(t>on[2]&&t<on[3]))lit=.75;if(t>off)lit=(Math.sin(t*70)>.2&&t<off+.25)?.6:0;const hum=lit*(.94+.06*Math.sin(t*63)*Math.sin(t*17)),sy=-H*(WIDE?.20:.255),k=Math.min(W*1.02,560)/720;
 wash('12,2,18',.52*o);shade([[0,'70,8,60',.40],[.5,'40,4,40',.05],[1,'110,12,80',.5]],o*(.4+.6*lit));
 cloudy(()=>{for(let i=0;i<18;i++){const p=(rnd(i,2)+t*.05)%1;puff(.3+.3*rnd(i,3),L+rnd(i,4)*W+Math.sin(t*.4+i)*30,lerp(B+60,T,p),230+rnd(i,5)*140,.15*o*Math.sin(p*Math.PI),rnd(i,6)*6+t*.08,lit?'255,110,170':'90,50,80')}},4);
 glow(0,sy,Math.min(W*.8,420),c,.5*hum*o,230);
 // The sign, and its light on the floor.
 spr('t-nice',0,0,sy,k,o*(.16+.84*Math.min(1,hum+.03)));if(hum>0){spr('t-nice',0,0,sy,k,.45*hum*o,0,1,1,true);x.save();x.globalAlpha=.20*hum;spr('t-nice',0,0,B-H*.02,k,o,0,1,-.36);x.restore()}
 for(const a of[on[0],on[2],on[4]])sparks(t,a,W*.26,sy+44,14,a*50|0,{a0:0,a1:Math.PI,v:240,g:520,life:.7,col:'255,190,220'});
 // Lips: they pucker, kiss the glass and leave a print.
 const ly=H*.16,le=back(u(t,1.25,1.75),1.5)*(1-inn(u(t,off-.15,off+.3)));let near=0;for(const q of kiss)near=Math.max(near,Math.sin(u(t,q-.34,q+.3)*Math.PI)**2);
 kiss.forEach((q,i)=>{const e=t-q;if(e<0)return;const px=(i%2?1:-1)*W*(.14+.20*rnd(i,31)),py=ly*.2+mid(i,32)*H*.30+(i===2?-H*.05:0),pk=.42*(1+.5*ring(t,q,.25)),fade=1-u(e,2.2,3);spr('lips',4,px,py,pk,.75*o*fade,mid(i,33)*.5,1,1.1,false,'255,60,130');flare(px,py,140,ring(t,q,.45)*o,'255,150,200');for(let j=0;j<11;j++){const l=1.5+rnd(j,41)*.7,p=e/l;if(p<=0||p>=1)continue;const a=-Math.PI/2+mid(j+i*11,42)*1.5,v=170*(.5+rnd(j,43));spr('heart',t*14+j*5,px+Math.cos(a)*v*out(p)+Math.sin(t*3+j)*9,py+Math.sin(a)*v*out(p)-90*p*p,(.10+.17*rnd(j,44))*back(p*6,2),o*(1-inn(p)),Math.sin(t*2+j)*.4)}});
 if(le>0){glow(0,ly,190*le,c,.45*o);stand(c,120,o*le,ly+92);spr('lips',Math.round(6+6*Math.sin(t*1.9))+0,0,ly-near*22,.80*le*(1+near*.55),o,Math.sin(t*1.5)*.05,1-near*.18,1+near*.12);glint(-46,ly-46-near*20,64,(.35+.65*Math.max(0,Math.sin(t*3.4))**8)*o*le,'255,235,245')}
 motes(t,26,'255,120,180',o,7,T+20);wash('255,70,150',(ring(t,on[0],.12)+ring(t,on[2],.12)+ring(t,on[4],.3))*.10*o)}

/** Golden Screen: three sevens, and the machine pays out until the screen is full. */
const GOLD={sevens:1.0,pay:1.55,full:5.6};
function gold(t,o){const {sevens,pay,full}=GOLD,c='255,200,80',fill=u(t,pay+.25,full)**.85,W0=Math.max(W,390),pk=Math.max((W+60)/1400,.62),ph=620*pk,sy=-H*.24,sink=inn(u(t,6.6,7.3))*0;
 wash('22,12,2',.62*o);shade([[0,'90,54,6',.4],[.45,'60,34,4',.12],[1,'150,92,10',.55]],o);
 beams(0,sy,Math.hypot(W,H)*.62,t*1.5,c,o*u(t,sevens,sevens+.5)*.8,14);glow(0,sy,250,c,(.35+.25*Math.sin(t*8)**2*u(t,pay,pay+.1))*o);
 // Coins rain. The far ones are small and dim.
 const rain=(a,b,near)=>{for(let i=a;i<b;i++){const st=pay-.1+rnd(i,2)*4.6,l=(near?.95:1.35)*(.85+.3*rnd(i,3)),p=(t-st)/l;if(p<=0||p>=1)continue;const px=mid(i,4)*W*.54,py=lerp(T-70,B-ph*.42*fill+30,p*p*.7+p*.3),k=near?.52+.34*rnd(i,5):.26+.2*rnd(i,5);if(!near){spr('coin',t*(22+rnd(i,6)*16)+i*5,px,py,k,.85*o)}else spr(i%7===0?'goldbar':'coin',t*(i%7===0?12:26+rnd(i,6)*14)+i*5,px,py,i%7===0?k*.95:k,o,rnd(i,7)*TAU)}};
 rain(0,70,false);
 // The heap climbs up the screen.
 const top=lerp(B+40,B-H*.50,fill),bob=Math.sin(t*23)*1.3*u(t,pay,pay+.2)*(1-u(t,full,full+.2));if(fill>0){const y=top+ph*.42+bob;spr('pile',0,W*.05,y-40*pk,pk*1.0,.96*o,0,-1,1);spr('pile',0,0,y+26,pk*1.06,o);for(let n=1;y+(n*.40-.42)*ph<B+20;n++)spr('pile',0,(n%2?-.04:.04)*W,y+26+n*ph*.40,pk*1.06,o,0,n%2?-1:1)
  for(let i=0;i<14;i++)glint(mid(i,51)*W*.48,top+30+rnd(i,52)*(B-top-30),50+rnd(i,53)*40,Math.max(0,Math.sin(t*3.6+i*2.3))**12*o,'255,244,205')
  for(let i=0;i<22;i++){const st=pay+.5+i*.2,q=t-st;if(q<0||q>.7||st>full)continue;const px=mid(i,56)*W*.46,a=-Math.PI/2+mid(i,57)*.7,v=260;spr('coin',q*60+i,px+Math.cos(a)*v*q,top+34+Math.sin(a)*v*q+700*q*q,.42,o*(1-u(q,.5,.7)),i)}}
 title('t-777',t,sevens-.42,0,sy,Math.min(W*.74,340)*(1+.04*Math.sin(t*16)*u(t,pay,pay+.1)*(1-u(t,full,full+.3))),o,{gap:.21,sweep:1.6});
 rain(70,128,true);for(let i=0;i<3;i++){const at=sevens-.42+i*.21+.2;wash('255,220,120',ring(t,at,.16)*.12*o)}
 flare(0,sy,320,ring(t,pay,.8)*o,'255,220,130');sparks(t,pay,0,sy,70,91,{v:1100,g:420,life:1.3,col:'255,220,130'});flare(0,top+60,300,ring(t,full,.9)*o,'255,230,160');confetti(t,full,L,top+40,44,95,{a:-1.05,wide:.4,v:950,cols:[[255,214,90],[255,240,190],[230,150,40]]});confetti(t,full,R,top+40,44,99,{a:-Math.PI+1.05,wide:.4,v:950,cols:[[255,214,90],[255,240,190],[230,150,40]]});motes(t,20,c,o,9,T+20)}

/** Ultimate Celebration: a full stadium, the trophy, fireworks and the sender's name. */
const TOP={land:1,sign:1.5,shells:[1.5,2,2.6,3.3,3.9,4.6,5.3,5.9,6.4],throwAt:[1.1,3.4,5.6]};
let CROWD=null;
/** Rows of heads and raised arms, drawn once. */
function crowd(cx,y,o,t){if(!CROWD){CROWD=canvasOf(1100,190);const g=CROWD.getContext('2d');g.fillStyle='#fff';g.strokeStyle='#fff';g.lineCap='round';for(let i=0;i<58;i++){const px=i*19+rnd(i,1)*9,py=112+rnd(i,2)*26,r=10.5+rnd(i,3)*3;g.beginPath();g.arc(px,py,r,0,7);g.fill();g.beginPath();g.ellipse(px,py+42,19,36,0,0,7);g.fill();g.lineWidth=7.5;for(const s of[-1,1])if(rnd(i,s+6)>.38){const h=42+rnd(i,s+9)*34;g.beginPath();g.moveTo(px+s*14,py+22);g.quadraticCurveTo(px+s*(24+rnd(i,11)*6),py-8,px+s*(13+rnd(i,12)*12),py-h);g.stroke();g.beginPath();g.arc(px+s*(13+rnd(i,12)*12),py-h-3,5.4,0,7);g.fill()}}g.fillRect(0,150,1100,40)}
 const w=Math.max(W+90,WIDE?560:830);for(let r=0;r<3;r++){const j=Math.abs(Math.sin(t*5.2+r*1.1))*(7+r*3),c=['58,34,96','30,17,56','10,6,22'][r],id='crowd'+r;let m=TINTS[id];if(!m){m=TINTS[id]=canvasOf(1100,190);const g=m.getContext('2d');g.drawImage(CROWD,0,0);g.globalCompositeOperation='source-in';g.fillStyle=`rgb(${c})`;g.fillRect(0,0,1100,190)}x.save();x.globalAlpha=cl(o);const k=w/1100*(1.05+r*.22),sh=(r-1)*38;x.drawImage(m,cx-550*k+sh,y-190*k+r*34-j+20,1100*k,190*k);x.restore()}}
function ultimate(t,o){const {land,sign,shells,throwAt}=TOP,c='255,205,100',cy=-H*.02,p=u(t,.25,land),fall=(1-inn(p))*-H*.72,sq=ring(t,land,.4),[qx,qy]=quake(t,land,.7,9),up=o*io(u(t,0,.6));
 wash('6,3,20',.74*o);shade([[0,'30,10,80',.45],[.55,'50,20,90',.12],[1,'150,60,120',.45]],up);x.save();x.translate(qx,qy);
 for(let i=0;i<8;i++){const s=i%2?1:-1,px=s*W*(.5-.10*Math.floor(i/2));lampBeam(px,T-6,Math.PI/2+s*(.36+.26*Math.sin(t*1.15+i*.9)),.07,H*1.1,i%3===0?'255,220,150':i%3===1?'170,190,255':'255,150,220',up*.6)}
 const pl=[[-.30,-.32,'255,90,150'],[.31,-.34,'90,190,255'],[0,-.42,'255,210,90'],[-.36,-.20,'170,120,255'],[.36,-.18,'80,240,160'],[-.12,-.40,'255,140,70'],[.22,-.42,'90,190,255'],[-.30,-.36,'255,90,150'],[.30,-.30,'255,210,90']];shells.forEach((at,i)=>{const[a,b,k]=pl[i];firework(t,at-.55,a*W,b*H,(120+34*(i%3))*(WIDE?1.3:1.2),k,i*11+3,64)});
 // Cameras flashing in the stands.
 for(let i=0;i<20;i++){const f=Math.max(0,Math.sin(t*7.3+i*4.7))**28;glint(mid(i,61)*W*.5,B-H*.17-rnd(i,62)*46,46,f*up,'255,255,255')}
 crowd(0,B,o*io(u(t,.1,.7)),t);
 beams(0,cy,Math.hypot(W,H)*.52,t*1.4,c,up*u(t,land,land+.4)*.85,14);glow(0,cy,280,c,(.3+.35*sq)*o*p);
 const k=WIDE?.88:1.06,base=cy+142*k;haze(0,base+2,120,13,'0,0,0',.7*o*p);glow(0,base,230,c,.5*o*u(t,land,land+.2),46);spr('trophy',t*8.5,0,cy+fall+sq*6,k*(1+.03*Math.sin(t*2)),o,0,1+sq*.05,1-sq*.08);
 for(let i=0;i<8;i++)glint(mid(i,41)*92,cy-30+mid(i,42)*104,70,Math.max(0,Math.sin(t*3.8+i*1.9))**11*o*u(t,land,land+.3),'255,246,215',t*.15);
 const w=u(t,land,land+.75);wave(0,base,60+out(w)*W*.75,16+out(w)*W*.2,(w>0?1-w:0)*.75*o);cloudy(()=>{for(let i=0;i<16;i++){const d=i%2?1:-1,q=u(t,land,land+1+rnd(i,46)*.5);dust(q,d*(30+out(q)*(80+rnd(i,47)*W*.34)),base-rnd(i,48)*10-q*16,(56+rnd(i,49)*56)*(.5+out(q)),.5*o,i,'255,226,190')}},3);
 flare(0,cy-60,360,ring(t,land,.7)*o,'255,225,150');sparks(t,land,0,base-20,70,81,{a0:-Math.PI,a1:0,v:900,g:560,life:1.3,col:'255,220,130'});x.restore();
 title('t-ultimate',t,sign,qx,WIDE?Math.max(T+62,cy-H*.31):Math.max(T+74,cy-262),Math.min(W*.93,500),o,{gap:.065,sweep:2.2});
 // The sender's name on a gold plate.
 const e=back(u(t,2.15,2.65),1.3)*(1-inn(u(t,7.9,8.4)));if(e>0&&NAME){x.save();x.translate(0,base+44);x.scale(e,e);x.globalAlpha=o;x.font="800 29px Manrope, system-ui, sans-serif";x.textAlign='center';x.textBaseline='middle';const nw=Math.min(W-70,x.measureText(NAME).width),w2=nw/2+24;const g=x.createLinearGradient(0,-23,0,23);g.addColorStop(0,'#fff0b8');g.addColorStop(.45,'#f5bd3c');g.addColorStop(1,'#a8650a');x.fillStyle='rgba(0,0,0,.45)';x.beginPath();plate(-w2,-20,w2*2,46,10);x.fill();x.fillStyle=g;x.beginPath();plate(-w2,-23,w2*2,46,10);x.fill();x.fillStyle='rgba(38,14,60,.96)';x.beginPath();plate(-w2+3,-20,w2*2-6,40,7.5);x.fill();const g2=x.createLinearGradient(0,-13,0,13);g2.addColorStop(0,'#fffbe6');g2.addColorStop(1,'#ffcf5e');x.fillStyle=g2;x.fillText(NAME,0,1.5,nw);x.restore();const q=((t-2.7)%2.2)/.7;if(t>2.7&&q<1)glow(lerp(-w2,w2,q),base+44,34,'255,255,255',Math.sin(q*Math.PI)*.8*o,26)}
 for(const at of throwAt)for(const s of[-1,1])confetti(t,at+(s>0?.12:0),s*(W*.5+4),B-60,66,at*70+(s>0?5:0)|0,{a:-Math.PI/2-s*.34,wide:.42,v:WIDE?1180:1650,life:3.3,size:10.5});
 for(let i=0;i<26;i++){const st=1.4+rnd(i,71)*5,l=2.2+rnd(i,72),q=(t-st)/l;if(q<=0||q>=1)continue;spr('coin',t*24+i*7,mid(i,73)*W*.5+Math.sin(t*2+i)*10,lerp(T-40,B+40,q),.2+.2*rnd(i,74),o,i)}
 wash('255,235,190',ring(t,land,.24)*.32*o);for(const[i,at]of shells.entries())wash(pl[i][2],ring(t,at,.3)*.07*o)}

export const SCENES={
heart:{D:3.9,amt:1000,name:'Love Heart',still:1.2,needs:['heart'],draw:heart},
applesauce:{D:3.6,amt:1500,name:'AppleSauce',still:1.45,needs:['applesauce'],draw:applesauce},
chocolate:{D:4.2,amt:10000,name:'Box of Chocolate',still:2.2,needs:['chocbox','tr1','tr2','tr3','smoke'],draw:chocolate},
bouquet:{D:4.6,amt:25000,name:'Bouquet of Flowers',still:2.1,needs:['bouquet','petal','butterfly'],draw:bouquet},
crown:{D:4.8,amt:50000,mid:-130,name:'Crown',still:1.8,needs:['crown','cushion','horn'],draw:crown},
champagne:{D:5.6,amt:75000,name:'Champagne',still:1.9,needs:['bottle','cork','flute','smoke'],draw:champagne},
magicRing:{D:5,amt:100000,name:'Magic Ring',still:2.4,needs:['ring'],draw:magicRing},
spartans:{D:6,amt:200000,name:'Spartans Army',still:3.7,needs:['spartan','smoke','t-awoo'],draw:spartans},
supercar:{D:6.4,amt:250000,name:'Supercar',still:1.55,needs:['car','smoke','flame'],draw:supercar},
party:{D:5.8,amt:300000,name:'Party Celebration',full:true,still:1.9,needs:['mirror','balloonA','balloonB','balloonC','popper','smoke','t-party'],draw:party},
smokeOut:{D:8,amt:420000,name:'Smoke Out',full:true,still:3.6,needs:['smoke','lighter','flame','donut','cookie','pizza','t-smoke'],draw:smokeOut},
moon:{D:8.6,amt:500000,name:'To the Moon',full:true,still:7.4,needs:['rocket','flame','smoke','burst','tower','moonball','earth','ground','flag','t-moon'],draw:moon},
iceOut:{D:8,amt:600000,name:'Ice Out',full:true,still:3.6,needs:['diamond','shard','smoke','t-ice'],draw:iceOut},
nice:{D:8,amt:690000,name:'Nice',full:true,still:3.2,needs:['t-nice','lips','heart','smoke'],draw:nice},
gold10:{D:7.5,amt:750000,name:'Golden Screen',full:true,still:3.6,needs:['pile','coin','goldbar','t-777'],draw:gold},
ultimate:{D:8.6,amt:1000000,name:'Ultimate Celebration',full:true,still:3,needs:['trophy','smoke','coin','t-ultimate'],draw:ultimate},
};

/**
 * Draws scene `key`, `t` seconds in, on a canvas `w` x `h` CSS px. A full gift
 * covers the picture. The rest stand in the bottom half of a phone, or on a
 * floor low in a wide picture, and leave the top of the live clear.
 */
export function drawScene(ctx,key,t,w,h,opts={}){const s=SCENES[key];x=ctx;BOXED=!!opts.boxed;WIDE=w>h;NAME=String(opts.name||'').trim().slice(0,18);
 let k,ox,oy;if(s.full){k=Math.min(w/390,h/620);ox=w/2;oy=h/2}
 else if(WIDE||BOXED){k=Math.min(h/470,w/390);ox=w/2;oy=h*.84}
 else{k=Math.min(w/390,h/640);ox=w/2;oy=h-Math.max(62,(opts.lift||0)+8)-34*k}
 W=w/k;H=h/k;L=-ox/k;R=L+W;T=-oy/k;B=T+H;TARGET=opts.target?{x:(opts.target.x-ox)/k,y:(opts.target.y-oy)/k}:null;
 x.save();x.clearRect(0,0,w,h);x.translate(ox,oy);x.scale(k,k);const o=Math.min(io(u(t,0,.3)),1-io(u(t,s.D-.45,s.D-.02)));
 // The more was given, the stronger the light: from half at the first of these gifts to all of it at the Crown.
 GT=t;GY=s.mid||-190;GOLDEN=s.amt>=5e4?1:s.amt>=1e4?.75:.5;s.draw(t,o);x.restore();goldenEdge(w,h,o);
 // Everything goes out together, so nothing is still bright when the gift is taken away.
 const left=(s.D-.03-t)/.4;if(left<1){x.save();x.globalAlpha=1;x.globalCompositeOperation='destination-in';x.fillStyle=`rgba(0,0,0,${cl(left)})`;x.fillRect(0,0,w,h);x.restore()}}
