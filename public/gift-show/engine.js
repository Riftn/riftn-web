/**
 * Gift shows: the animation a tip gift plays over a live.
 *
 * One player for web and app. Every gift is drawn on a 2D canvas from the time
 * since it started, so the same code draws the same frame anywhere. The gifts
 * from 1,000 Tokens up are the scenes in scenes.js, made of rendered 3D pieces;
 * the ones under that are the icons in small.js.
 */
import {SMALL_KEYS,SMALL_SECONDS,drawSmall,flySmall,loadSmallArt,loadCrowd} from './small.js?v=12';
import {SCENES,drawScene,readyScene,warmScene,dropScenes} from './scenes.js?v=21';
export {flySmall,flyInto,giftPicture} from './small.js?v=12';

/** Seconds each gift plays for. */
export const GIFT_SECONDS={...Object.fromEntries(Object.entries(SCENES).map(([k,s])=>[k,s.D])),...SMALL_SECONDS};
export const GIFT_KEYS=[...Object.keys(SCENES),...SMALL_KEYS];
/* A gift that was replaced: an app or a page that has not updated yet still asks for it by its old name. */
const OLD_KEYS={gold3:'moon'};
const keyOf=key=>OLD_KEYS[key]||key;
const clamp=v=>Math.max(0,Math.min(1,v));

let loading=null,warmed=false;
/** Gets the small gifts ready, then puts the big ones' pictures in the browser's cache while nothing else is going on. */
export function loadGiftArt(){return loading||(loading=Promise.resolve(loadSmallArt()).then(()=>{setTimeout(warm,1500)}))}
/** One gift at a time, the ones people send most first. Skipped on a slow line or when data is being saved. */
async function warm(){
 if(warmed||typeof fetch==='undefined'||typeof navigator==='undefined')return;
 const line=navigator.connection;if(line&&(line.saveData||/2g|3g/.test(line.effectiveType||'')))return;
 warmed=true;
 for(const key in SCENES){await warmScene(key);await new Promise(r=>setTimeout(r,400))}
}
/** Has a big gift's pictures ready to draw. Resolves false when some did not arrive. */
export const readyGift=key=>readyScene(keyOf(key));

/** Fades the finished drawing out towards the edges of its box. */
function feather(x,w,h){x.save();x.globalAlpha=1;x.globalCompositeOperation='destination-in';
 for(const[a,b]of[[w,0],[0,h]]){const g=x.createLinearGradient(0,0,a,b);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.08,'#000');g.addColorStop(.92,'#000');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,w,h)}
 x.restore()}

/**
 * Draws gift `key`, `t` seconds in, onto `ctx` for a canvas `w` x `h` CSS px.
 * `opts.name` is the sender (shown on the Ultimate plate); `opts.target` is
 * the middle of the streamer's picture in canvas CSS px (where the crown lands);
 * `opts.lift` is how much of the foot is covered, which the smaller scenes clear.
 * `opts.boxed` is for a box inside a bigger picture (a stream overlay): the
 * picture under it is not dimmed and the drawing fades out at the box's edges.
 */
export function drawGift(ctx,key,t,w,h,opts={}){
 key=keyOf(key);
 if(SCENES[key]){drawScene(ctx,key,t,w,h,opts);if(opts.boxed)feather(ctx,w,h);return}
 if(!SMALL_SECONDS[key])return;
 // The small gifts fly from the heart button (flySmall). Asked for here, one rises up the middle of its box: a stream overlay has no button.
 ctx.clearRect(0,0,w,h);const size=Math.min(w,h)*.26;
 drawSmall(ctx,key,t,{from:{x:w/2+size*.25,y:h-size*.7},rise:h-size*2,size,stage:{w,h}});
}

/** The most one frame moves a gift on, and the gap between frames that means the page was put away. */
const STEP_MS=100,AWAY_MS=4000;
/** The longest a gift waits for its pictures. After that it plays with the ones that came. */
const WAIT_MS=9000;
/** The most pixels a gift is drawn with, a phone screen at full sharpness. A big window is drawn a little softer instead of slower. */
const MAX_PIXELS=2.2e6;
/** A device that cannot keep up at this gap between frames gets fewer pixels, down to EASE_MIN of them per side. */
const SLOW_MS=21,EASE_FRAMES=14,EASE_MIN=.55;
let ease=1;
/** How long the still picture stays for a caller that asks for less motion, fades included. */
export const GIFT_STILL_SECONDS=2.8;
/** Gifts playing now, on any canvas: the pictures are let go when the last one ends. */
let playing=0;

/**
 * Plays gift `key` on `canvas` and resolves when it has finished. The canvas
 * is sized to its own box. Returns `{ done, stop, seconds }`.
 *
 * A gift plays in full for everyone, also on a device set to show less
 * motion: it is the whole point of sending one, and with nothing on screen a
 * paid gift reads as broken. `opts.calm` is there for a caller that wants one
 * still picture that fades in and out instead.
 */
export function playGift(canvas,key,opts={}){
 let raf=0,stopped=false,finish;const done=new Promise(r=>{finish=r});key=keyOf(key);
 if(!GIFT_SECONDS[key]||!canvas.getContext){finish();return{done,stop(){},seconds:0}}
 const stillJar=key==='applesauce'&&globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const calm=opts.calm===true||stillJar,seconds=calm?GIFT_STILL_SECONDS:GIFT_SECONDS[key],ctx=canvas.getContext('2d');
 playing++;
 // The drawing is let go once the gift ends, so a full-screen canvas does not sit in memory between gifts.
 const end=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(raf);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);if(calm)canvas.style.opacity='';canvas.width=canvas.height=1;if(!--playing)dropScenes();finish()};
 // The gift's own clock: it starts with the first frame that is drawn and never jumps. A busy
 // moment (a sheet closing, a slow phone) holds the gift for that moment instead of eating its
 // opening or skipping it. Only a long gap (the page was put away) ends it.
 const start=()=>{if(stopped)return;let t=0,last=0,drawn='',n=0,sum=0;
  /* Settles how sharp this device can draw and stay smooth, and remembers it for the next gift. */
  const pace=gap=>{if(calm||!gap||gap>STEP_MS)return;sum+=gap;if(++n<EASE_FRAMES)return;if(sum/n>SLOW_MS)ease=Math.max(EASE_MIN,ease*.8);n=sum=0};
  const frame=now=>{
   if(stopped)return;
   const gap=last?now-last:0;last=now;if(gap>AWAY_MS)return end();
   if(!gap&&!t)opts.onStart?.();
   t+=Math.min(gap,STEP_MS)/1000;pace(gap);if(t>=seconds)return end();
   const box=canvas.getBoundingClientRect(),w=box.width||canvas.clientWidth,h=box.height||canvas.clientHeight;
   if(w>0&&h>0){
    const dpr=Math.min(2,window.devicePixelRatio||1,Math.sqrt(MAX_PIXELS/(w*h)))*ease,pw=Math.round(w*dpr),ph=Math.round(h*dpr);
    if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
    const at=s=>{ctx.setTransform(pw/w,0,0,ph/h,0,0);drawGift(ctx,key,s,w,h,opts)};
    if(calm){canvas.style.opacity=String(clamp(Math.min(t,seconds-t)/.5));if(drawn!==pw+'x'+ph){drawn=pw+'x'+ph;at(SCENES[key]?.still??GIFT_SECONDS[key]/2)}}
    else at(t);
   }
   raf=requestAnimationFrame(frame)};
  raf=requestAnimationFrame(frame)};
 Promise.race([Promise.all([loadGiftArt(),key==='applause'?loadCrowd():readyScene(key)]),new Promise(r=>setTimeout(r,WAIT_MS))]).then(start,start);
 return{done,stop:end,seconds}}
