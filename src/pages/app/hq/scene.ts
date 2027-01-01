import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { luck } from './luck';
import { desks, LEGAL, nearby, table, tooClose, walkable, route } from './floor';
import { fitOut } from './atrium';
import { redAlert, type Status } from './alarm';
import { airBanner } from './banner';
import { deskScreen, type Screen, type Snippet } from './screens';
import { at, bake, block, crisp, RoomPass, ease, matte, put, surface } from './kit';
import { celebration } from './celebrate';
import { spaceGauge } from './gauge';
import { gear, sharedGear } from './gear';
import { cleaners } from './cleaners';
import { dayPlan, minutesNow } from './day';
import { bolt, cigarette, lunchTable, places, wisp } from './lunch';
import { television, TV, tvReach } from './tv';
import { PAD_LOOK, type PadLook } from '@/lib/pad-look';
import { BEAT, fixtures, LENGTH } from './lightshow';
import { breaks, dances, person, type Move } from './people';
import { hearing, voiceFrom } from './desk-sounds';
import { visitors, type Spot } from './visitors';
import { christmas } from './christmas';
import { jumpers } from './jumpers';
import { festive } from './season';
import { newYear } from './new-year';
import type { Sky } from './fireworks';
import { radioReach } from './radio';
import { glass, workWall, type Section } from './wall';
import skyline from './night.webp';

const looks=[
  {coat:'#5d4d92',trim:'#191a2a'},
  {coat:'#c9d6e6',trim:'#1d2740'},
  {coat:'#2b5f86',trim:'#141c2c'},
  {coat:'#b4533c',trim:'#231a24'},
  {coat:'#6d7486',trim:'#181b28'},
  {coat:'#0c0d11',trim:'#0a0b0e',shoe:'#0b0c0f',suit:true},
];

type Report={proximity:(index:number)=>void;inspect:(index:number)=>void;
  /** While with someone, you tapped somebody else, or nobody (-1). */
  turn:(index:number)=>void;
  /** The app the wall shows while you stand at it, or -1, and the piece of work you tapped. */
  wall:(section:number)=>void;pick:(id:string)=>void;
  /** Somebody tapped the television. */
  tv:()=>void;
  /** Someone pressed the celebrate key. */
  cheer:()=>void;
  /** Someone's finger went down on a key. */
  key:(who:number)=>void;
  /** The room is drawn, city and all, so the way in can open. */
  ready:()=>void};
/** The most the room catches up at once, in seconds: enough for a whole party and the cleaning after it. */
const LONGEST=45;
const SPARED='riftn.hqSpared';
/** Where you stand to read the wall. */
const front={x:0,z:glass.z+2.45+(glass.size-1)*2.8};

export function enter(host: HTMLElement, {proximity,inspect,...report}: Report) {
  const xmas = festive();
  const compact = matchMedia('(pointer:coarse)').matches || innerWidth<780;
  // Less motion keeps your own view steady. The team still moves, or the room would look broken.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.12;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60,1,.04,420);
  camera.rotation.order='YXZ';
  // Everyone comes in by the same door, a step apart.
  camera.position.set((Math.random()-.5)*1.6,1.56,7.3+Math.random());
  camera.rotation.set(-.064,0,0);
  scene.background=new T.Color(0x05101a);
  const composer=new EffectComposer(renderer,new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType}));
  const contact=compact?null:new GTAOPass(scene,camera,4,4);
  const room=new RoomPass(scene,camera,compact?2:4);composer.addPass(room);
  if(contact){
    contact.updateGtaoMaterial({radius:.5,distanceExponent:1.4,thickness:1.2,scale:1.2,samples:12});
    // Glass and glow sit out of the contact shading, or they would leave dark outlines.
    const shadeCorners=contact.render.bind(contact);
    contact.render=(...args)=>{
      const hidden:T.Object3D[]=[];
      scene.traverseVisible(o=>{if(o.userData.airy)hidden.push(o);});
      hidden.forEach(o=>{o.visible=false;});
      shadeCorners(...args);
      hidden.forEach(o=>{o.visible=true;});
    };
    composer.addPass(contact);
  }
  const bloom=new UnrealBloomPass(new T.Vector2(4,4),.38,.7,1);
  // One bad pixel must never spread over the whole picture.
  bloom.materialHighPassFilter.fragmentShader=bloom.materialHighPassFilter.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );','vec4 texel = texture2D( tDiffuse, vUv ); if (!(dot(texel, texel) < 1e7)) texel = vec4(0., 0., 0., 1.);');
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const edges=new ShaderPass(crisp);composer.addPass(edges);
  let citySeen=false, drawn=0, turn=0;
  const sky=new T.TextureLoader().load(skyline,({image})=>{mirror(image);citySeen=true;},undefined,()=>{citySeen=true;});
  sky.colorSpace=T.SRGBColorSpace;
  // What polished metal mirrors: the city outside, and the white strips inside.
  const env=surface(1024,512);
  const mirror=(city?:CanvasImageSource)=>{
    const g=env.ctx;
    g.fillStyle='#141b26';g.fillRect(0,0,1024,512);
    if(city){g.filter='brightness(1.7)';g.drawImage(city,0,70,1024,330);g.filter='none';}
    const ground=g.createLinearGradient(0,290,0,400);
    ground.addColorStop(0,'#0d111a00');ground.addColorStop(1,'#1b2130');
    g.fillStyle=ground;g.fillRect(0,290,1024,222);
    g.fillStyle='#f3f6ff';
    for(let i=0;i<8;i++)g.fillRect(i*128+20,84+i%3*14,i%3===0?20:6,96);
    g.fillRect(0,40,1024,13);
    env.map.needsUpdate=true;
  };
  mirror();
  env.map.mapping=T.EquirectangularReflectionMapping;
  scene.environment=env.map;scene.environmentIntensity=.8;
  scene.add(new T.HemisphereLight(0xe6ecff,0x4a5268,1.35));
  for(const [x,y,z,tint,power] of [[-5,6,2,0xf2f4ff,1.5],[4,5,-3,0xf2f4ff,1.1]]){
    const sun=new T.DirectionalLight(tint,power);
    sun.position.set(x,y,z);scene.add(sun);
  }
  // Every desk lamp throws light and shadow. A phone keeps one, which follows you from desk to desk.
  const lamps=(compact?desks.slice(0,1):desks).map(desk=>{
    const lamp=new T.SpotLight(0xfff6ea,26,5.5,1.12,.75,1.7);
    lamp.castShadow=true;lamp.shadow.mapSize.setScalar(compact?768:1024);
    lamp.shadow.camera.near=.12;lamp.shadow.bias=-.0006;lamp.shadow.normalBias=.012;lamp.shadow.radius=4;
    scene.add(lamp,lamp.target);
    return {lamp,light({x,z}:{x:number;z:number}){
      const s=Math.sign(x);
      lamp.position.set(x+s*1.145,2.1,z);lamp.target.position.set(x+s*.35,.7,z-.08);
    },desk};
  });
  lamps.forEach(({light,desk})=>light(desk));
  const {gloss,view}=fitOut(scene,sky,compact,xmas);
  const wall=workWall(scene,view.behind,compact);
  const banner=airBanner(scene), others=visitors(scene), tv=television(scene), thread=wisp(scene);
  lunchTable(scene);
  const people=desks.map(({x,z},i)=>{
    const s=Math.sign(x), dressed=xmas && (jumpers[i]?{coat:jumpers[i].base,jumper:jumpers[i]}:{holly:true}), actor=person({shoe:'#e8eefb',glow:'#ffffff',...looks[i],...dressed},i*1.7);
    const post=at(x-s*.56,0,z-.609);
    actor.root.position.copy(post);
    scene.add(actor.root);
    // Round the back of the desk and into the aisle.
    const free=s*Math.min(1,Math.abs(x)-1.72), way=[at(post.x,0,z-1.32),at(free,0,z-1.32),at(free,0,z-.4)];
    return {...actor,s,post,way,busy:false,trip:[...way,...places[i].by,places[i].spot],state:'desk' as 'desk'|'out'|'party'|'home'|'rush'|'lunch'|'back',leg:0,until:0,goal:at(),pause:0,routine:[dances[i]],began:0,move:undefined as Move|undefined,moved:0,moment:undefined as Move|undefined,answer:undefined as {move:Move;left:number}|undefined,rest:6+i*5+Math.random()*9};
  });
  // What they hold: something to eat, the remote, and what Kai smokes.
  const snacks=people.map(({hand})=>{const one=bolt(1.5);one.position.set(-.012,-.1,.03);one.visible=false;hand.add(one);return one;});
  const remote=put(people[4].hand,block(.034,.13,.018,.006),matte(0x0c0e13,.4,.2),-.03,-.07,.012,0,0,Math.PI/2);remote.visible=false;
  const inHand=cigarette(), inMouth=cigarette(), glowing=new T.Vector3();
  inHand.stick.position.set(-.018,-.125,.012);inHand.stick.rotation.set(.2,-Math.PI/2,0);people[2].hand.add(inHand.stick);
  inMouth.stick.position.set(.03,.062,.13);inMouth.stick.rotation.set(.12,.2,0);people[2].head.add(inMouth.stick);
  inHand.stick.visible=inMouth.stick.visible=false;
  let plan=dayPlan(minutesNow()), planned=0;
  // Whoever is having lunch when you come in is already at the table.
  people.forEach((actor,i)=>{if(plan[i].lunch){actor.state='lunch';actor.leg=actor.trip.length;actor.root.position.copy(places[i].spot);}});
  const eating=(i:number)=>people[i].state==='lunch' && people[i].leg>=people[i].trip.length;
  const displays=desks.map((desk,i)=>deskScreen(scene,desk,compact));
  const gauge=spaceGauge(scene,desks[4]);
  const tech=new T.Group(), common=sharedGear();scene.add(tech);
  desks.forEach(({z},i)=>gear(tech,people[i].post.x,z,i,displays[i].page,common));
  bake(tech);
  const festivities=xmas?christmas(scene,compact,still):undefined;
  const lit=fixtures(scene), party=celebration(scene,lit,compact,still,newYear()?.year), alert=redAlert(scene,lit,compact);
  const tidy=cleaners(scene,desks,party);
  let messy=false;
  const marker=new T.Mesh(new T.RingGeometry(.19,.225,40),new T.MeshBasicMaterial({color:0xffffff}));
  marker.rotation.x=-Math.PI/2;marker.visible=false;scene.add(marker);
  let path:ReturnType<typeof route>=[];
  const targets=desks.map(({x,z},i)=>{
    const shape=new T.Mesh(new T.BoxGeometry(2.72,2.17,1.44),new T.MeshBasicMaterial({visible:false}));
    shape.position.set(x,1.085,z-.18);shape.userData.index=i;
    scene.add(shape);return shape;
  });
  const keys=new Set<string>();
  const analog=new T.Vector2(),velocity=new T.Vector2();
  const leaveWall=()=>{ if(!atWall)return;atWall=false;holding=false;wall.pick('');report.wall(-1); };
  /** Walk up to the wall and face it. */
  const toWall=(section=wall.section())=>{
    if(paused)return;
    stop();
    if(!atWall){
      Object.assign(glide,{time:still?1:0,yaw:camera.rotation.y,pitch:camera.rotation.x});glide.from.copy(camera.position);
      glide.yaw=Math.atan2(Math.sin(glide.yaw),Math.cos(glide.yaw));
      atWall=true;wall.look(innerWidth<innerHeight?1:4);
    }
    wall.to(section);report.wall(section);
  };
  const stop=()=>{ path=[];marker.visible=false;keys.clear();analog.set(0,0);velocity.set(0,0); };
  const controls=new AbortController();
  const options={signal:controls.signal};
  // Looking up at you, just turning to you, and waving: that is only for coming in and for a wave.
  const hello=desks.map(()=>0), leaning=desks.map(()=>0), waving=desks.map(()=>0);
  let alarm=false, heavens:Sky='empty', revel=0;
  let clock=0, atWall=false, near=0, holding=false;
  const glide={time:1,from:at(),yaw:0,pitch:0};
  let paused=false, last=-1, previous=0, step=0;
  /** What was said while nobody was looking, in case it is still being said when you are back. */
  const missed=new Map<number,{text:string;until:number;about?:string}>();
  let focus=-1,remembered=false;
  const before=new T.Vector3(), rotation=new T.Euler();
  /** Everyone celebrates. The same occasion gives the same dances on every screen. */
  const cheer=(what:string,gold=false)=>{
    keepUp();messy=true;tidy.clear();others.dance(14);party.begin(camera,luck(what+' party'),gold);
    // Everyone leaves the desk for the aisle with a routine of three dances. One party in three they all do the same one.
    const roll=luck(what+' dances'), deck=[...dances];
    for(let i=deck.length;--i;){const j=Math.floor(roll()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
    const together=roll()<.34;
    people.forEach((actor,i)=>{
      actor.routine=[0,1,2].map(turn=>deck[(turn*5+(together?0:i))%deck.length]);actor.began=clock;actor.moment=undefined;actor.until=clock+11+i*.4;
      // Alan joins in from his chair.
      if(i===LEGAL){if(focus!==i)actor.answer={move:roll()<.5?'clap':'fists',left:banner.up()?16:12};return;}
      if(focus===i||actor.state!=='desk' && actor.state!=='home')return;
      if(actor.state==='desk')actor.leg=0;
      actor.state='out';
    });
  };
  window.addEventListener('keydown',e=>{
    if(paused || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea'))return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
    if(atWall && (e.code==='ArrowLeft'||e.code==='ArrowRight')){wall.nudge(e.code==='ArrowLeft'?-1:1);report.wall(wall.section());return;}
    if(e.code==='KeyE' && !e.repeat && last>=0)inspect(last);
    if(e.code==='KeyC' && !e.repeat)report.cheer();
    if(e.code==='KeyT' && !e.repeat)report.tv();
    keys.add(e.code);
  },options);
  window.addEventListener('keyup',e=>keys.delete(e.code),options);
  window.addEventListener('blur',stop,options);
  // The right stick of a controller.
  const turning=new T.Vector2();
  window.addEventListener(PAD_LOOK,e=>{const {x,y}=(e as PadLook).detail;turning.set(x,y);},options);
  let startX=0,startY=0,px=0,py=0;
  const ray=new T.Raycaster();
  /** Where a pointer touches the glass, if it does. */
  const touch=(e:MouseEvent)=>{
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    return ray.intersectObject(wall.pane,false)[0]?.point;
  };
  /** Who the last touch landed on, wherever they are standing, or else whose desk. -1 when it is nobody else's. */
  const middle=new T.Vector3();
  const whom=()=>{
    let found=-1,nearest=Infinity;
    people.forEach(({root},i)=>{
      for(const height of [.5,1,1.45]){
        middle.copy(root.position).y+=height;
        const away=middle.distanceTo(ray.ray.origin);
        // Far away they are small, so a near miss still counts.
        if(away<nearest && ray.ray.distanceToPoint(middle)<.19+away*.03){found=i;nearest=away;}
      }
    });
    return found>=0?found:ray.intersectObjects(targets,false).find(({object})=>object.userData.index!==focus)?.object.userData.index ?? -1;
  };
  const metres=(pixels:number)=>pixels*2*Math.tan(camera.fov*Math.PI/360)*Math.abs(camera.position.z-glass.z)/canvas.clientHeight;
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);px=startX=e.clientX;py=startY=e.clientY;
    if(!paused && (atWall || camera.position.z<-1) && touch(e)){holding=true;wall.grab();}
  },options);
  canvas.addEventListener('pointermove',e=>{
    if(paused||!canvas.hasPointerCapture(e.pointerId))return;
    if(holding)wall.drag(metres(e.clientX-px));
    else if(!atWall){
      camera.rotation.y-=(e.clientX-px)*.0042;
      camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-py)*.0037,-1.1,1);
    }
    px=e.clientX;py=e.clientY;
  },options);
  const release=()=>{ if(!holding)return;holding=false;wall.letGo();if(atWall)report.wall(wall.section()); };
  canvas.addEventListener('pointercancel',release,options);
  // A trackpad swipe or a wheel over the glass slides it along.
  canvas.addEventListener('wheel',e=>{
    if(paused||!touch(e))return;
    e.preventDefault();
    const amount=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    wall.wheel(amount*(e.deltaMode?.12:.004));
    if(atWall)report.wall(wall.section());
  },{...options,passive:false});
  canvas.addEventListener('pointerup',e=>{
    release();
    if(Math.hypot(e.clientX-startX,e.clientY-startY)>6)return;
    const spot=touch(e);
    if(paused){
      // Up close with someone: a tap on somebody else goes to them, a tap anywhere else steps back.
      if(focus<0)return;
      const who=whom();
      if(who!==focus)report.turn(who);
      return;
    }
    const hit=ray.intersectObjects(targets,false)[0];
    const set=ray.intersectObject(tv.screen,false)[0];
    if(set && !atWall && !(hit && hit.distance<set.distance)){report.tv();return;}
    if(hit && !atWall && (!spot || hit.distance<spot.distanceTo(camera.position))){inspect(hit.object.userData.index);return;}
    if(spot){
      if(!atWall){toWall(wall.app(spot));return;}
      const id=wall.find(spot)??'';
      wall.pick(id);report.pick(id);
      return;
    }
    if(atWall)return;
    const ground=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
    if(!ground)return;
    const steps=route(camera.position,ground);
    if(!steps.length)return;
    stop();path=steps;
    marker.position.set(ground.x,.026,ground.z);marker.visible=true;
  },options);
  let sharpness=1, turned=0;
  /** Wide enough up close to take in the whole wall, or one column of it on a phone. */
  function lens(){
    const normal=camera.aspect<1?74:61, gap=front.z-glass.z, tall=(camera.aspect<1?1.545:1.364)*glass.height, wide=camera.aspect<1?2.2*glass.size:glass.width+.2;
    const close=T.MathUtils.radToDeg(2*Math.atan(Math.max(tall,wide/camera.aspect)/2/gap));
    const fov=T.MathUtils.lerp(normal,close,near);
    if(Math.abs(fov-camera.fov)>.001||turned!==camera.aspect){turned=camera.aspect;camera.fov=fov;camera.updateProjectionMatrix();}
  }
  /** The team and the party move on by this many seconds, in small steps: after a slow picture, or all at once when you come back from another tab, so they never fall behind the music. */
  function live(behind:number){
    const parts=Math.max(1,Math.ceil(behind/.08));
    for(let n=0;n<parts;n++)advance(behind/parts);
  }
  /** Something starts while you are on another tab: first bring the room up to now. */
  function keepUp(){
    if(!document.hidden||!previous)return;
    const now=performance.now();live(Math.min(LONGEST,Math.max(0,now-previous)/1000));previous=now;
  }
  function advance(dt:number){
    const p=camera.position, active=focus>=0?focus:last;
    clock+=dt;
    if(clock-planned>1){planned=clock;plan=dayPlan(minutesNow());}
    // Nobody stops dancing under a banner that says there is something to dance about.
    const airing=banner.up()||clock<revel;
    people.forEach((actor,i)=>{
      const {root,s,post,way,act}=actor, here=root.position;
      hello[i]=Math.max(0,hello[i]-dt);leaning[i]=Math.max(0,leaning[i]-dt);waving[i]=Math.max(0,waving[i]-dt);
      const watched=i===active && actor.state==='desk';
      // At work they turn a little towards the big screen.
      let move:Move|undefined, heading=actor.state==='desk' && !watched?s*.24:0;
      if(actor.state==='out'||actor.state==='home'){
        const goal=actor.state==='out'?way[actor.leg]:actor.leg<0?post:way[actor.leg];
        const gap=goal.clone().sub(here).setY(0), pace=(alarm?2.9:1.55)*dt;
        move='walk';heading=Math.atan2(gap.x,gap.z);
        if(gap.length()<=pace){
          here.copy(goal);
          if(actor.state==='out'){ if(++actor.leg===way.length){actor.state=alarm?'rush':'party';actor.leg--;actor.goal.copy(here);actor.pause=0;} }
          else if(--actor.leg<-1)actor.state='desk';
        }else here.addScaledVector(gap.normalize(),pace);
      }else if(actor.state==='lunch'||actor.state==='back'){
        const {trip}=actor, going=actor.state==='lunch', here=root.position;
        if(going && (alarm||!plan[i].lunch)){actor.state='back';actor.leg=Math.min(actor.leg,trip.length)-1;}
        else if(going && actor.leg>=trip.length){
          // At the table: a bite, a chew, and a smoke after it for the one who does.
          const looks=hello[i]>0||leaning[i]>0;
          move=party.time<14 && clock<actor.until||airing?actor.routine[0]:actor.answer?actor.answer.move:plan[i].smoke?'smoke':'eat';
          if(actor.answer && (actor.answer.left-=dt)<=0)actor.answer=undefined;
          heading=looks||actor.answer?Math.atan2(p.x-here.x,p.z-here.z):Math.atan2(table.x-here.x,table.z-here.z);
        }else{
          const goal=actor.leg<0?post:trip[actor.leg], gap=goal.clone().sub(here).setY(0), pace=(alarm?2.9:1.45)*dt;
          move='walk';heading=Math.atan2(gap.x,gap.z);
          if(gap.length()<=pace){here.copy(goal);if(going)actor.leg++;else if(--actor.leg<-1)actor.state='desk';}
          else here.addScaledVector(gap.normalize(),pace);
        }
      }else if(actor.state==='rush'){
        // Up and down the aisle, each in a lane of their own, with a stop now and then to despair.
        const gap=actor.goal.clone().sub(here).setY(0), pace=2.9*dt;
        if(!alarm||focus===i){
          const [,,free]=way;
          if(here.distanceTo(free)<.1)actor.state='home';
          else{actor.goal.copy(free);actor.pause=0;}
        }
        if(actor.pause>0){actor.pause-=dt;heading=Math.atan2(p.x-here.x,p.z-here.z);}
        else if(gap.length()<=pace){
          here.copy(actor.goal);
          actor.goal.set(s*(.35+.3*(i%3)),0,Math.random()*11-6);actor.pause=Math.random()<.6?1.4+Math.random()*1.8:0;
        }else{here.addScaledVector(gap.normalize(),pace);move='walk';heading=Math.atan2(gap.x,gap.z);}
      }else if(actor.state==='party'){
        move=actor.routine[Math.floor((clock-actor.began)/(BEAT*8))%actor.routine.length];
        // Dance towards whoever is watching.
        heading=Math.atan2(p.x-here.x,p.z-here.z);
        if((clock>actor.until && !airing) || focus===i)actor.state='home';
      }else{
        here.lerp(post,ease(5,dt));
        // Between two lines of code: a stretch, a thought, a nod, or a try on the phone.
        if(!alarm && (!watched||plan[i].smoke) && !still && (actor.rest-=dt)<=0){
          actor.moment=actor.moment?undefined:plan[i].smoke?'smoke':breaks[Math.floor(Math.random()*breaks.length)];
          actor.rest=actor.moment?actor.moment==='smoke'?4.5:3.4:plan[i].smoke?6+Math.random()*5:11+Math.random()*22;
        }else if(alarm||watched)actor.moment=undefined;
        move=actor.moment;
        // Somebody said something to them: that comes before anything else but an emergency, and they turn to you for it.
        if(actor.answer && !alarm){move=actor.answer.move;heading=move==='remote'?Math.atan2(TV.x-here.x,TV.z-here.z):move==='beg'?Math.atan2(people[4].root.position.x-here.x,people[4].root.position.z-here.z):focus===i?0:Math.atan2(p.x-here.x,p.z-here.z);if((actor.answer.left-=dt)<=0)actor.answer=undefined;}
        // Off for something to eat, once nobody needs them.
        if(plan[i].lunch && !alarm && focus!==i && !actor.answer){actor.state='lunch';actor.leg=0;actor.moment=undefined;}
        // Echo, Kai and Juno can't sit still in an emergency.
        if(alarm && (i===0||i===2||i===3) && focus!==i && clock>actor.until){actor.state='out';actor.leg=0;}
      }
      if(i===LEGAL)heading=T.MathUtils.clamp(Math.atan2(Math.sin(heading),Math.cos(heading)),-.55,.55);
      const turn=heading-root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*ease(8,dt);
      if(move!==actor.move)actor.moved=clock;
      actor.move=move;
      const bite=(clock-actor.moved+i*1.7)%4.6;
      snacks[i].visible=move==='eat' && bite>.55 && bite<1.75;
    });
    remote.visible=people[4].move==='remote';
    party.step(dt,canvas.width,canvas.height);party.sky(dt,camera,alarm?'empty':heavens);
    if(messy && party.time>LENGTH+1.2 && clock>=revel){messy=false;tidy.begin();}
    tidy.step(dt);
  }
  const resize=()=>{
    const {clientWidth:w,clientHeight:h}=host;
    if(!w||!h)return;
    // Never below the screen's own pixels up to a 1440p window; beyond that the picture is capped.
    const ratio=Math.min(devicePixelRatio,2,Math.sqrt((compact?1500000:3700000)/(w*h)))*sharpness;
    edges.uniforms.texel.value.set(1/(w*ratio),1/(h*ratio));
    renderer.setPixelRatio(ratio);renderer.setSize(w,h);composer.setPixelRatio(ratio);composer.setSize(w,h);
    camera.aspect=w/h;lens();
  };
  const observer=new ResizeObserver(resize);
  observer.observe(host);
  const moving=new T.Vector2();
  let frameCount=0, measuredAt=0, odd=false, slow=0, settled=false, was=0, spared=0;
  /** Gives up one of the costliest extras. False when there is none left. */
  const spare=()=>{
    if(contact?.enabled)contact.enabled=false;
    else if(gloss.layer.visible)gloss.layer.visible=false;
    else return false;
    spared++;
    try{localStorage.setItem(SPARED,String(spared));}catch{/* Found out again next time. */}
    return true;
  };
  // A device that could not keep up last time starts one step from where it ended, so it isn't slow at first.
  try{for(let n=Number(localStorage.getItem(SPARED))||0;n>1;n--)spare();}catch{/* Starts with everything. */}
  function frame(time:number) {
    // Out of sight nothing is drawn, but the room goes on: see `live`.
    if(document.hidden){measuredAt=0;slow=0;return;}
    if(!previous)previous=time-16;
    if(time-previous<(compact?29:11))return;
    // Not while the way in is still in front of the room.
    if(!measuredAt||drawn<4){measuredAt=time;frameCount=0;}
    frameCount++;
    if(time-measuredAt>1800){
      const fps=1000*frameCount/(time-measuredAt);
      // The costliest extras go first when a device can't keep up.
      // Sharpness goes last and never far, and comes back if giving it up made no difference.
      if(was){
        if(fps<was*1.12){sharpness=Math.min(1,sharpness/.86);settled=true;resize();}
        was=0;slow=0;
      }else slow=fps<(compact?22:34)?slow+1:0;
      if(slow>1 && !settled){
        slow=0;
        if(!spare() && sharpness>.75){was=fps;sharpness*=.86;resize();}
      }
      measuredAt=time;frameCount=0;
    }
    const behind=Math.min(LONGEST,Math.max(0,time-previous)/1000), dt=Math.min(.095,behind);previous=time;
    const held=(code:string)=>Number(keys.has(code));
    const p=camera.position;
    if(!paused && !atWall)camera.rotation.y+=(held('ArrowLeft')-held('ArrowRight')-turning.x*1.3)*dt*1.85;
    if(!paused && !atWall && turning.y)camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-turning.y*dt*1.5,-1.1,1);
    if(!paused){
      const f=Math.max(held('KeyW'),held('ArrowUp'))-Math.max(held('KeyS'),held('ArrowDown'))-analog.y;
      const s=held('KeyD')-held('KeyA')+analog.x, a=camera.rotation.y;
      moving.set(s*Math.cos(a)-f*Math.sin(a),-f*Math.cos(a)-s*Math.sin(a)).clampLength(0,1);
      if(moving.lengthSq()>.02){leaveWall();path=[];marker.visible=false;}
      if(!path.length)velocity.lerp(moving,still?1:1-Math.exp(-20*dt));
      const speed=dt*(keys.has('ShiftLeft')?4.8:2.9);
      const goal=path[0];
      if(goal){
        velocity.set(goal.x-p.x,goal.z-p.z);
        if(velocity.length()<=speed){
          p.x=goal.x;p.z=goal.z;velocity.set(0,0);path.shift();
          marker.visible=path.length>0;
        }else velocity.normalize();
      }
      const x=p.x+velocity.x*speed,z=p.z+velocity.y*speed;
      if(walkable(x,p.z))p.x=x;
      if(walkable(p.x,z))p.z=z;
      step+=velocity.length()*speed*4;
      p.y+=((atWall?glass.y+(camera.aspect<1?.2:0):1.56)-p.y)*(still?1:ease(4,dt));
      if(!atWall)p.y+=(still?0:Math.sin(step)*.018*velocity.length())*.2;
      if(atWall){
        glide.time=Math.min(1,glide.time+dt/.9);
        const go=glide.time*glide.time*(3-2*glide.time);
        p.x=T.MathUtils.lerp(glide.from.x,front.x,go);p.z=T.MathUtils.lerp(glide.from.z,front.z,go);
        camera.rotation.set(T.MathUtils.lerp(glide.pitch,0,go),T.MathUtils.lerp(glide.yaw,0,go),0);
      }
      near+=(Number(atWall)-near)*(still?1:ease(5,dt));lens();
      // At the lunch table you are with whoever is eating there.
      const seat=Math.hypot(p.x-table.x,p.z-table.z)<2.5?people.findIndex((_,i)=>eating(i)):-1, next=seat>=0?seat:nearby(p.x,p.z);
      if(last!==next){last=next;proximity(next);if(next>=0)hello[next]=1.5;}
    }
    view.step(time/1000,canvas.height);festivities?.step(Math.min(.5,behind),p,canvas.height);
    const active=focus>=0?focus:last;
    const current=desks[active];
    if(current && compact)lamps[0].light(current);
    live(behind);
    people.forEach((actor,i)=>{
      const {root,s,move,act}=actor, watched=i===active && actor.state==='desk';
      const upset=alarm && actor.state==='desk' && Math.sin(clock*.8+i*2.4)>.55 && focus!==i;
      act({time:clock,dt:Math.min(.5,behind),move,alarm,rest:actor.state==='rush'||upset,typing:actor.busy||alarm,groove:watched?.7:1,wave:waving[i]>0 && !move,turn:s*.5,
        // Back to the keys while you watch, with a look up now and then.
        see:hello[i]>0||leaning[i]>0||(watched && Math.sin(clock*.55+i)>.25)?root.worldToLocal(p.clone()):undefined});
      for(let n=Math.min(2,actor.keys(clock,actor.busy||alarm));n>0;n--)report.key(i);
    });
    // Kai's cigarette is in his hand for a pull and between his lips while he types.
    const smoking=plan[2].smoke && !alarm && (people[2].state==='desk'||eating(2)), pull=smoking && people[2].move==='smoke';
    inHand.stick.visible=pull;inMouth.stick.visible=smoking && !pull;
    if(smoking){const lit=(pull?inHand:inMouth).ember;lit.updateWorldMatrix(true,false);glowing.setFromMatrixPosition(lit.matrixWorld);}
    thread.step(dt,smoking?glowing:undefined,canvas.height);tv.step(dt);
    wall.step(dt,clock,!atWall && !still && !holding,camera.position.distanceTo(wall.pane.position));
    displays.forEach((display,i)=>display.step(dt,p,people[i].state==='desk',still));gauge.step(dt,clock);
    for(const [who,{text,until,about}] of missed){const left=(until-time)/1000;if(left>.4)others.words(who,people[who].root.position,text,left,about);}
    missed.clear();
    others.step(behind,camera);banner.step(behind,clock,camera,near);alert.step(dt,clock,near,still);
    // One lamp redraws its shadows in each picture: the nearest every other time, the rest in turn. All of them at once cost more than the room itself.
    odd=!odd;
    if(drawn>3){
      const [first,...rest]=lamps.map(({lamp})=>lamp).sort((a,b)=>a.position.distanceToSquared(p)-b.position.distanceToSquared(p));
      for(const {shadow} of [first,...rest])shadow.autoUpdate=false;
      if(odd)first.shadow.needsUpdate=true;else if(rest.length)rest[turn=(turn+1)%rest.length].shadow.needsUpdate=true;
    }
    // Everything a party, an alarm or the first words need is made ready behind the way in, or the picture would stop for it later.
    if(citySeen && !drawn){renderer.compile(others.signs,camera);renderer.setRenderTarget(room.smooth);renderer.compile(scene,camera);renderer.setRenderTarget(null);}
    wall.render(renderer,camera);
    gloss.next();composer.render(dt);
    renderer.autoClear=false;renderer.render(others.signs,camera);renderer.autoClear=true;
    // A few pictures in, everything has reached the graphics card and it runs smoothly.
    if(citySeen && drawn<4 && ++drawn===4)report.ready();
  }
  renderer.setAnimationLoop(frame);
  return {
    analog,cheer,
    /** Something went live: a banner in the air for each, and everyone dances until the last one is gone. */
    announce(lines:string[],what:string){banner.say(lines);cheer(what);},
    /** The New Year: a line in gold for this many seconds. */
    gold(text:string,seconds:number){banner.now(text,seconds,camera);},
    /** Midnight. They keep dancing for this long, however many songs that takes. */
    midnight(what:string,seconds:number){revel=clock+seconds;cheer(what,true);},
    /** Fireworks over the city. */
    sky(mood:Sky){heavens=mood;},
    /** Red alert, or all clear. */
    alarm(on:boolean){
      if(on===alarm)return;
      keepUp();
      alarm=on;alert.set(on);
      people.forEach((actor,i)=>{actor.until=on?clock+.6+i*.9:0;});
    },
    /** How full the server is, on the bar over Atlas's screen. */
    space:gauge.show,
    /** What the sign over the wall says. */
    status(rows:Status){alert.write(rows);},
    /** One of the team says something, to the room or `quiet`, just to you. */
    words(who:number,text:string,seconds:number,about?:string,quiet=false){
      if(!text){missed.delete(who);others.words(who,people[who].root.position,'',0);return;}
      if(quiet)leaning[who]=seconds;else hello[who]=Math.min(1.5,seconds);
      // Nothing is drawn on another tab, so bubbles would pile up until you are back.
      if(document.hidden)missed.set(who,{text,until:performance.now()+seconds*1000,about});
      else others.words(who,people[who].root.position,text,seconds,about);
    },
    /** One of the team answers with a gesture. Someone on their way somewhere, or dancing, keeps doing that. */
    gesture(who:number,move:Move,seconds=2.8){const actor=people[who];if((actor.state==='desk' && (!still||move==='remote'))||eating(who))actor.answer={move,left:seconds};},
    /** The television, and how it sounds from where you are. */
    tv,
    screen:()=>tvReach({x:camera.position.x,z:camera.position.z,turn:camera.rotation.y}),
    /** The Christmas radio, while it is there. */
    radio:()=>xmas?radioReach({x:camera.position.x,z:camera.position.z,turn:camera.rotation.y}):undefined,
    /** The other people in here. */
    others,
    /** Someone else waved, or started the dancing. */
    did(id:string,kind:string){
      const spot=others.emote(id,kind);
      if(spot && kind==='dance')party.pop(at(spot.x,1.9,spot.z),60);
      // Whoever is closest to them waves back.
      if(spot && kind==='wave'){const who=nearby(spot.x,spot.z);if(who>=0)waving[who]=2;}
    },
    /** You came in: they look up and wave, those by the door first. */
    welcome(){desks.forEach((_,i)=>setTimeout(()=>{hello[i]=waving[i]=2.2;},300+i*260));},
    /** Someone else came in, and Echo sits closest to the door. */
    joined(){waving[0]=2;},
    /** You waved: the team looks up and waves back. */
    wavedAt(){hello.fill(2.4);waving.fill(2.4);},
    where():Spot{
      const {x,z}=camera.position;
      return [x,z,camera.rotation.y+Math.PI,Number(velocity.lengthSq()>.02||path.length>0),1];
    },
    /** How every desk sounds from where you are. */
    heard:()=>desks.map(desk=>hearing({x:camera.position.x,z:camera.position.z,turn:camera.rotation.y},desk)),
    /** How each of their voices reaches you, from wherever they are standing. */
    voices:()=>people.map(({root})=>voiceFrom({x:camera.position.x,z:camera.position.z,turn:camera.rotation.y},root.position)),
    /** Whose face you are in, wherever they are standing, or -1. */
    close:()=>atWall||focus>=0?-1:tooClose(camera.position.x,camera.position.z,people.map(({root})=>root.position)),
    wall:toWall,leaveWall,
    slide(amount:number){wall.nudge(amount);report.wall(wall.section());},
    pause(value:boolean,index=-1){
      const leaving=paused && !value;
      if(value)leaveWall();
      paused=value;focus=index;stop();
      if(leaving){camera.position.copy(before);camera.rotation.copy(rotation);}
      if(index>=0 && !leaving && !remembered){before.copy(camera.position);rotation.copy(camera.rotation);remembered=true;}
      if(leaving)remembered=false;
      if(index>=0){
        hello[index]=1.5;
        const {x,z}=desks[index];
        camera.position.set(x,1.57,z+1.17);
        camera.rotation.set(compact ? -.30 : -.052,Math.atan2(x-people[index].post.x,1.78)-(compact?0:.31),0);
      }
    },
    visit(i:number){
      stop();leaveWall();const d=desks[i];camera.position.set(d.x,1.56,d.z+2.45);camera.rotation.set(-.09,0,0);last=i;proximity(i);
    },
    stock(sections:Section[]){wall.update(sections);},
    update(screens:Screen[]){
      screens.forEach((screen,i)=>{people[i].busy=screen.busy;displays[i].show(screen);});
    },
    /** What each of the team is typing. */
    write(code:Snippet[][]){displays.forEach((display,i)=>display.load(code[i]??[]));},
    dispose(){
      renderer.setAnimationLoop(null);controls.abort();observer.disconnect();
      gloss.layer.getRenderTarget().dispose();festivities?.dispose();wall.dispose();tv.dispose();displays.forEach(display=>display.dispose());others.dispose();
      const resources=new Set<{dispose():void}>([sky,env.map]);
      scene.traverse(o=>{
        if(o instanceof T.InstancedMesh||o instanceof T.SpotLight)resources.add(o);
        if(o instanceof T.Mesh||o instanceof T.Sprite||o instanceof T.Points){
          resources.add(o.geometry);resources.add(o.material);
          if(o.material.map)resources.add(o.material.map);
        }
      });
      resources.forEach(r=>r.dispose());
      composer.passes.forEach(pass=>pass.dispose());composer.dispose();renderer.dispose();canvas.remove();
    },
  };
}
