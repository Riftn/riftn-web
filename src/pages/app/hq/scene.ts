import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { luck } from './luck';
import { desks, nearby, walkable, route } from './floor';
import { fitOut } from './atrium';
import { airBanner } from './banner';
import { airy, at, confetti, crisp, ease, surface, wrap } from './kit';
import { dances, person, type Move } from './people';
import { visitors, type Spot } from './visitors';
import { glass, workWall, type Section } from './wall';
import skyline from './night.webp';

export type Screen = { title: string; count?: string; busy: boolean; rows: { text: string; note?: string; color?: string }[] };

const looks=[
  {coat:'#5d4d92',trim:'#191a2a'},
  {coat:'#c9d6e6',trim:'#1d2740'},
  {coat:'#2b5f86',trim:'#141c2c'},
  {coat:'#b4533c',trim:'#231a24'},
  {coat:'#6d7486',trim:'#181b28'},
];

type Report={proximity:(index:number)=>void;inspect:(index:number)=>void;
  /** The app the wall shows while you stand at it, or -1, and the piece of work you tapped. */
  wall:(section:number)=>void;pick:(id:string)=>void;
  /** Someone pressed the celebrate key. */
  cheer:()=>void};
/** Where you stand to read the wall. */
const front={x:0,z:-6.3};

export function enter(host: HTMLElement, {proximity,inspect,...report}: Report) {
  const compact = matchMedia('(pointer:coarse)').matches || innerWidth<780;
  // Less motion keeps your own view steady. The team still moves, or the room would look broken.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.12;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60,1,.04,86);
  camera.rotation.order='YXZ';
  // Everyone comes in by the same door, a step apart.
  camera.position.set((Math.random()-.5)*1.6,1.56,7.3+Math.random());
  camera.rotation.set(-.064,0,0);
  scene.background=new T.Color(0x05101a);
  const composer=new EffectComposer(renderer,new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:compact?2:4}));
  const contact=compact?null:new GTAOPass(scene,camera,4,4);
  composer.addPass(new RenderPass(scene,camera));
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
  composer.addPass(new UnrealBloomPass(new T.Vector2(4,4),.38,.7,1));
  composer.addPass(new OutputPass());
  const edges=new ShaderPass(crisp);composer.addPass(edges);
  const sky=new T.TextureLoader().load(skyline);
  sky.colorSpace=T.SRGBColorSpace;
  const env=surface(768,384);
  const g=env.ctx;
  g.fillStyle='#192533';g.fillRect(0,0,768,384);
  g.fillStyle='#070b11';g.fillRect(0,200,768,184);
  for(let i=0;i<8;i++){
    g.fillStyle=i%2?'#aaf4ff':'#ffd299';
    g.fillRect(i*96+12,68+i%3*20,i%3===0?36:8,104);
  }
  g.fillStyle='white';g.fillRect(30,40,705,18);
  env.map.mapping=T.EquirectangularReflectionMapping;
  scene.environment=env.map;scene.environmentIntensity=.52;
  scene.add(new T.HemisphereLight(0xceddff,0x4a5580,1.5));
  for(const [x,y,z,tint,power] of [[-5,4,2,0xbeaaff,2.1],[4,2,-3,0x71ddff,2.4]]){
    const sun=new T.DirectionalLight(tint,power);
    sun.position.set(x,y,z);scene.add(sun);
  }
  // Every desk lamp throws light and shadow. A phone keeps one, which follows you from desk to desk.
  const lamps=(compact?desks.slice(0,1):desks).map(desk=>{
    const lamp=new T.SpotLight(0xdce8ff,26,5.5,1.12,.75,1.7);
    lamp.castShadow=true;lamp.shadow.mapSize.setScalar(compact?768:1024);
    lamp.shadow.camera.near=.12;lamp.shadow.bias=-.0006;lamp.shadow.normalBias=.012;lamp.shadow.radius=4;
    scene.add(lamp,lamp.target);
    return {lamp,light({x,z}:{x:number;z:number}){
      const s=Math.sign(x);
      lamp.position.set(x+s*1.145,2.1,z);lamp.target.position.set(x+s*.35,.7,z-.08);
    },desk};
  });
  lamps.forEach(({light,desk})=>light(desk));
  // Two coloured lamps over the aisle that only wake up for a dance.
  const party=[[0xb36bff,-.9,2.4],[0x2ff0ff,.9,-2.2]].map(([tint,x,z])=>{
    const glow=new T.PointLight(tint,0,9,1.4);
    glow.position.set(x,3.1,z);scene.add(glow);
    return glow;
  });
  const {gloss,orbit,behind}=fitOut(scene,sky,compact);
  const wall=workWall(scene,behind,compact);
  const paper=confetti(scene), banner=airBanner(scene), others=visitors(scene);
  const people=desks.map(({x,z},i)=>{
    const s=Math.sign(x), actor=person({...looks[i],shoe:'#e8eefb',glow:x<0?'#c096ff':'#83efff'},i*1.7);
    const post=at(x-s*.56,0,z-.609);
    actor.root.position.copy(post);
    scene.add(actor.root);
    // Round the back of the desk and into the aisle.
    const free=s*Math.min(1,Math.abs(x)-1.72), way=[at(post.x,0,z-1.32),at(free,0,z-1.32),at(free,0,z-.4)];
    return {...actor,s,post,way,busy:false,state:'desk' as 'desk'|'out'|'party'|'home',leg:0,until:0,move:dances[i]};
  });
  const displays=desks.map(({x,z})=>{
    const display=surface(896,448);
    const screen=new T.Mesh(new T.PlaneGeometry(1.34,.687),new T.MeshBasicMaterial({map:display.map}));
    screen.position.set(x+Math.sign(x)*.54,1.38,z+.039);scene.add(screen);
    // Seen from across the room a screen shows its headline, big enough to read.
    const sign=surface(448,230);
    const headline=new T.Mesh(screen.geometry,new T.MeshBasicMaterial({map:sign.map,transparent:true,opacity:0}));
    headline.position.copy(screen.position);headline.position.z+=.002;headline.visible=false;scene.add(airy(headline));
    return {...display,sign,headline,far:0};
  });
  const marker=new T.Mesh(new T.RingGeometry(.19,.225,40),new T.MeshBasicMaterial({color:0x70ffff}));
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
  const hello=desks.map(()=>0);
  let clock=0, atWall=false, near=0, holding=false;
  const glide={time:1,from:at(),yaw:0,pitch:0};
  let paused=false, last=-1, previous=0, step=0;
  let focus=-1,remembered=false;
  const before=new T.Vector3(), rotation=new T.Euler();
  /** Everyone celebrates. The same occasion gives the same dances on every screen. */
  const cheer=(what:string)=>{
    others.dance(14);
    const ahead=at(0,0,-2.6).applyEuler(new T.Euler(0,camera.rotation.y,0)).add(camera.position);
    paper.throwAt(ahead.setY(1.9),130,3.4);
    // Everyone leaves the desk for the aisle, each with a dance of their own.
    const shuffle=Math.floor(luck(what+' dances')()*dances.length);
    people.forEach((actor,i)=>{
      actor.move=dances[(shuffle+i)%dances.length];actor.until=clock+11+i*.4;
      if(focus===i||actor.state==='out'||actor.state==='party')return;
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
    keys.add(e.code);
  },options);
  window.addEventListener('keyup',e=>keys.delete(e.code),options);
  window.addEventListener('blur',stop,options);
  let startX=0,startY=0,px=0,py=0;
  const ray=new T.Raycaster();
  /** Where a pointer touches the glass, if it does. */
  const touch=(e:MouseEvent)=>{
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    return ray.intersectObject(wall.pane,false)[0]?.point;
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
    if(paused||Math.hypot(e.clientX-startX,e.clientY-startY)>6)return;
    const spot=touch(e), hit=ray.intersectObjects(targets,false)[0];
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
    const normal=camera.aspect<1?74:61, gap=front.z-glass.z, tall=camera.aspect<1?5.1:4.5, wide=camera.aspect<1?2.2:glass.width+.2;
    const close=T.MathUtils.radToDeg(2*Math.atan(Math.max(tall,wide/camera.aspect)/2/gap));
    const fov=T.MathUtils.lerp(normal,close,near);
    if(Math.abs(fov-camera.fov)>.001||turned!==camera.aspect){turned=camera.aspect;camera.fov=fov;camera.updateProjectionMatrix();}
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
  let frameCount=0, measuredAt=0, odd=false, slow=0, settled=false, was=0;
  function frame(time:number) {
    if(document.hidden){previous=time;measuredAt=0;slow=0;return;}
    if(time-previous<(compact?29:11))return;
    if(!measuredAt){measuredAt=time;frameCount=0;}
    frameCount++;
    if(time-measuredAt>3000){
      const fps=1000*frameCount/(time-measuredAt);
      // The costliest extras go first when a device can't keep up.
      // Sharpness goes last and never far, and comes back if giving it up made no difference.
      if(was){
        if(fps<was*1.12){sharpness=Math.min(1,sharpness/.86);settled=true;resize();}
        was=0;slow=0;
      }else slow=fps<(compact?22:34)?slow+1:0;
      if(slow>1 && !settled){
        slow=0;
        if(contact?.enabled)contact.enabled=false;
        else if(gloss.layer.visible)gloss.layer.visible=false;
        else if(sharpness>.75){was=fps;sharpness*=.86;resize();}
      }
      measuredAt=time;frameCount=0;
    }
    const dt=Math.min(.095,(time-previous)/1000);previous=time;
    const held=(code:string)=>Number(keys.has(code));
    const p=camera.position;
    if(!paused && !atWall)camera.rotation.y+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.85;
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
      const next=nearby(p.x,p.z);
      if(last!==next){last=next;proximity(next);if(next>=0)hello[next]=1.5;}
    }
    orbit.rotation.y=time*.00018;
    const active=focus>=0?focus:last;
    const current=desks[active];
    if(current && compact)lamps[0].light(current);
    clock+=dt;
    people.forEach((actor,i)=>{
      const {root,s,post,way,act}=actor, here=root.position;
      hello[i]=Math.max(0,hello[i]-dt);
      const watched=i===active && actor.state==='desk';
      let move:Move|undefined, heading=0;
      if(actor.state==='out'||actor.state==='home'){
        const goal=actor.state==='out'?way[actor.leg]:actor.leg<0?post:way[actor.leg];
        const gap=goal.clone().sub(here).setY(0), pace=1.55*dt;
        move='walk';heading=Math.atan2(gap.x,gap.z);
        if(gap.length()<=pace){
          here.copy(goal);
          if(actor.state==='out'){ if(++actor.leg===way.length){actor.state='party';actor.leg--;} }
          else if(--actor.leg<-1)actor.state='desk';
        }else here.addScaledVector(gap.normalize(),pace);
      }else if(actor.state==='party'){
        move=actor.move;
        // Dance towards whoever is watching.
        heading=Math.atan2(p.x-here.x,p.z-here.z);
        if(clock>actor.until || focus===i)actor.state='home';
      }else{
        here.lerp(post,ease(5,dt));
      }
      const turn=heading-root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*ease(8,dt);
      act({time:clock,dt,move,typing:actor.busy,groove:watched?.7:1,wave:hello[i]>0 && !move,turn:s*.5,
        // Back to the keys while you watch, with a look up now and then.
        see:hello[i]>0||(watched && Math.sin(clock*.55+i)>.25)?root.worldToLocal(p.clone()):undefined});
    });
    const dancing=people.some(actor=>actor.state==='party');
    party.forEach((glow,i)=>{
      const beat=.72+.28*Math.cos(clock*1.8*Math.PI*2+i*Math.PI);
      glow.intensity+=((dancing?22*beat:0)-glow.intensity)*ease(6,dt);
      glow.position.x=Math.sin(clock*1.1+i*Math.PI)*1.3;
    });
    wall.step(dt,clock,!atWall && !still && !holding,camera.position.distanceTo(wall.pane.position));
    displays.forEach(display=>{
      const {headline}=display, gap=headline.position.distanceTo(p);
      // One face at a time: the screen dims to dark, then the other lights up. It never rests between the two.
      const wide=gap>(display.far>.5?4.7:5.1), pace=dt/.35;
      display.far=still?Number(wide):T.MathUtils.clamp(display.far+(wide?pace:-pace),0,1);
      headline.material.opacity=Math.min(1,display.far*2);
      headline.material.color.setScalar(Math.max(0,display.far*2-1));
      headline.visible=display.far>0;
    });
    others.step(dt,camera);paper.step(dt);banner.step(dt,clock,camera,near);
    // Phones refresh shadows every other picture.
    odd=!odd;renderer.shadowMap.autoUpdate=!compact||odd;
    wall.render(renderer,camera);
    gloss.next();composer.render(dt);
    renderer.autoClear=false;renderer.render(others.signs,camera);renderer.autoClear=true;
  }
  renderer.setAnimationLoop(frame);
  return {
    analog,cheer,
    /** Something went live: a banner in the air, and everyone dances. */
    announce(text:string,what:string){banner.say(text);cheer(what);},
    /** One of the team says something. */
    words(who:number,text:string,seconds:number,about?:string){others.words(who,people[who].root.position,text,seconds,about);hello[who]=Math.min(1.5,seconds);},
    /** The other people in here. */
    others,
    /** Someone else waved, or started the dancing. */
    did(id:string,kind:string){const spot=others.emote(id,kind);if(spot && kind==='dance')paper.throwAt(at(spot.x,1.9,spot.z),60,2.4);},
    /** You waved: the team looks up and waves back. */
    wavedAt(){hello.fill(2.4);},
    where():Spot{
      const {x,z}=camera.position;
      return [x,z,camera.rotation.y+Math.PI,Number(velocity.lengthSq()>.02||path.length>0),1];
    },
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
      displays.forEach(({ctx:c,map,sign},i)=>{
        const {title,count,rows}=screens[i], b=sign.ctx;
        b.fillStyle='#0b1c28';b.fillRect(0,0,448,230);
        b.fillStyle=desks[i].x<0?'#d3acff':'#78e0ef';b.fillRect(0,0,448,9);
        b.font='800 72px Manrope,system-ui';b.fillStyle='#fff';
        b.fillText(title,24,90,count===undefined?400:376-b.measureText(count).width);
        if(count!==undefined){b.textAlign='right';b.fillStyle='#5dffa8';b.fillText(count,424,90);b.textAlign='left';}
        b.font='700 42px Manrope,system-ui';b.fillStyle='#dcebf2';
        wrap(b,rows[0]?.text??'',400,2).forEach((line,j)=>b.fillText(line,24,154+j*48));
        sign.map.needsUpdate=true;
        people[i].busy=screens[i].busy;
        const accent=desks[i].x<0?'#d3acff':'#78e0ef';
        const grad=c.createLinearGradient(0,0,875,440);
        grad.addColorStop(0,'#142d39');grad.addColorStop(1,'#060d16');c.fillStyle=grad;c.fillRect(0,0,896,448);
        c.fillStyle=accent;c.font='600 24px Manrope,system-ui';c.fillText('R I F T N    /    0'+(i+1),42,53);
        c.font='600 47px Manrope,system-ui';c.fillStyle='white';c.fillText(title,42,124,count===undefined?810:750-c.measureText(count).width);
        if(count!==undefined){
          c.textAlign='right';c.fillText(count,852,124);
          c.fillStyle='#5dffa8';c.beginPath();c.arc(838-c.measureText(count).width-8,107,10,0,7);c.fill();
          c.textAlign='left';
        }
        rows.slice(0,4).forEach(({text,note,color},j)=>{
          c.fillStyle='#9fb9c526';c.fillRect(42,158+j*70,810,2);
          c.fillStyle=color??accent;c.fillRect(44,184+j*70,9,note?30:9);
          c.font='30px Manrope,system-ui';c.fillStyle='#dae5e9';
          let line=text;
          while(line && c.measureText(line).width>767)line=line.slice(0,-2).trimEnd()+'…';
          c.fillText(line,78,note?192+j*70:202+j*70);
          if(note){c.font='22px Manrope,system-ui';c.fillStyle=color??accent;c.fillText(note,78,219+j*70,767);}
        });
        map.needsUpdate=true;
      });
    },
    dispose(){
      renderer.setAnimationLoop(null);controls.abort();observer.disconnect();
      gloss.layer.getRenderTarget().dispose();wall.dispose();others.dispose();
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
