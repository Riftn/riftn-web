import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { desks, nearby, walkable, route } from './floor';
import { fitOut } from './atrium';
import { at, confetti, ease, surface } from './kit';
import { person } from './people';
import skyline from './night.webp';

export type Screen = { title: string; count?: string; busy: boolean; rows: { text: string; note?: string; color?: string }[] };

const looks=[
  {coat:'#4b3f74',trim:'#191a2a'},
  {coat:'#c9d6e6',trim:'#1d2740'},
  {coat:'#2b5f86',trim:'#141c2c'},
  {coat:'#b4533c',trim:'#231a24'},
  {coat:'#6d7486',trim:'#181b28'},
];

export function enter(host: HTMLElement, proximity: (index: number) => void, inspect: (i: number) => void) {
  const compact = matchMedia('(pointer:coarse)').matches || innerWidth<780;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.12;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60,1,.04,86);
  camera.rotation.order='YXZ';
  camera.position.set(0,1.56,7.45);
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
  const {gloss,orbit}=fitOut(scene,sky,compact);
  const paper=confetti(scene);
  const people=desks.map(({x,z},i)=>{
    const actor=person({...looks[i],shoe:'#e8eefb',glow:x<0?'#c096ff':'#83efff'});
    actor.finish();
    actor.root.position.set(x-Math.sign(x)*.56,0,z-.609);
    scene.add(actor.root);
    return actor;
  });
  const displays=desks.map(({x,z})=>{
    const display=surface(896,448);
    const screen=new T.Mesh(new T.PlaneGeometry(1.34,.687),new T.MeshBasicMaterial({map:display.map}));
    screen.position.set(x+Math.sign(x)*.54,1.38,z+.039);scene.add(screen);
    return display;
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
  const stop=()=>{ path=[];marker.visible=false;keys.clear();analog.set(0,0);velocity.set(0,0); };
  const controls=new AbortController();
  const options={signal:controls.signal};
  const busy=desks.map(()=>false), hello=desks.map(()=>0), facing=desks.map(()=>0);
  let paused=false, last=-1, previous=0, step=0;
  let focus=-1,remembered=false;
  const before=new T.Vector3(), rotation=new T.Euler();
  const cheer=()=>{
    if(!still){
      const ahead=at(0,0,-2.6).applyEuler(new T.Euler(0,camera.rotation.y,0)).add(camera.position);
      paper.throwAt(ahead.setY(1.9),130,3.4);
    }
    hello.fill(2.4);
  };
  window.addEventListener('keydown',e=>{
    if(paused || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea'))return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
    if(e.code==='KeyE' && !e.repeat && last>=0)inspect(last);
    if(e.code==='KeyC' && !e.repeat)cheer();
    keys.add(e.code);
  },options);
  window.addEventListener('keyup',e=>keys.delete(e.code),options);
  window.addEventListener('blur',stop,options);
  let startX=0,startY=0,px=0,py=0;
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);px=startX=e.clientX;py=startY=e.clientY;
  },options);
  canvas.addEventListener('pointermove',e=>{
    if(paused||!canvas.hasPointerCapture(e.pointerId))return;
    camera.rotation.y-=(e.clientX-px)*.0042;
    camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-py)*.0037,-1.1,1);
    px=e.clientX;py=e.clientY;
  },options);
  canvas.addEventListener('pointerup',e=>{
    if(paused||Math.hypot(e.clientX-startX,e.clientY-startY)>6)return;
    const r=canvas.getBoundingClientRect(), ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    const hit=ray.intersectObjects(targets,false)[0];
    if(hit){inspect(hit.object.userData.index);return;}
    const ground=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
    if(!ground)return;
    const steps=route(camera.position,ground);
    if(!steps.length)return;
    stop();path=steps;
    marker.position.set(ground.x,.026,ground.z);marker.visible=true;
  },options);
  let sharpness=1;
  const resize=()=>{
    const {clientWidth:w,clientHeight:h}=host;
    if(!w||!h)return;
    const ratio=Math.min(devicePixelRatio,compact?1.6:1.75,Math.sqrt((compact?1100000:2600000)/(w*h)))*sharpness;
    renderer.setPixelRatio(ratio);renderer.setSize(w,h);composer.setPixelRatio(ratio);composer.setSize(w,h);
    camera.aspect=w/h;camera.fov=w<h?74:61;camera.updateProjectionMatrix();
  };
  const observer=new ResizeObserver(resize);
  observer.observe(host);
  const moving=new T.Vector2();
  let frameCount=0, measuredAt=0, odd=false;
  function frame(time:number) {
    if(document.hidden){previous=time;measuredAt=0;return;}
    if(time-previous<(compact?29:11))return;
    if(!measuredAt){measuredAt=time;frameCount=0;}
    frameCount++;
    if(time-measuredAt>3000){
      const fps=1000*frameCount/(time-measuredAt);
      // The costliest extras go first when a device can't keep up.
      if(fps<(compact?24:38)){
        if(contact?.enabled)contact.enabled=false;
        else if(sharpness>.7){sharpness*=.82;resize();}
        else if(gloss.layer.visible)gloss.layer.visible=false;
        else if(sharpness>.5){sharpness*=.82;resize();}
      }
      measuredAt=time;frameCount=0;
    }
    const dt=Math.min(.095,(time-previous)/1000);previous=time;
    const held=(code:string)=>Number(keys.has(code));
    const p=camera.position;
    if(!paused){
      camera.rotation.y+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.85;
      const f=Math.max(held('KeyW'),held('ArrowUp'))-Math.max(held('KeyS'),held('ArrowDown'))-analog.y;
      const s=held('KeyD')-held('KeyA')+analog.x, a=camera.rotation.y;
      moving.set(s*Math.cos(a)-f*Math.sin(a),-f*Math.cos(a)-s*Math.sin(a)).clampLength(0,1);
      if(moving.lengthSq()>0){path=[];marker.visible=false;}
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
      p.y=1.56+(still?0:Math.sin(step)*.018*velocity.length());
      const next=nearby(p.x,p.z);
      if(last!==next){last=next;proximity(next);if(next>=0)hello[next]=1.5;}
    }
    if(!still)orbit.rotation.y=time*.00018;
    const active=focus>=0?focus:last;
    const current=desks[active];
    if(current && compact)lamps[0].light(current);
    const clock=still?0:time*.001;
    people.forEach(({head,root,pose},i)=>{
      const subject=i===active;
      hello[i]=Math.max(0,hello[i]-dt);
      facing[i]+=(Number(subject||hello[i]>0)-facing[i])*(still?1:ease(5,dt));
      // Hands type only at a desk with work in progress.
      pose({time:clock+(still?0:i*3),typing:1,tapping:busy[i]?1-facing[i]:0,hand:root.position.x>0?0:1,wave:still?0:Math.min(1,hello[i]*1.6)});
      const turn=Math.atan2(p.x-root.position.x,Math.max(.15,p.z-root.position.z));
      head.rotation.y=T.MathUtils.lerp(Math.sign(root.position.x)*.5,T.MathUtils.clamp(turn,-1.1,1.1),facing[i]);
      head.rotation.x=T.MathUtils.lerp(.28,.02,facing[i]);
    });
    paper.step(dt);
    // Phones refresh shadows every other picture.
    odd=!odd;renderer.shadowMap.autoUpdate=!compact||odd;
    gloss.next();composer.render(dt);
  }
  renderer.setAnimationLoop(frame);
  return {
    analog,cheer,
    pause(value:boolean,index=-1){
      const leaving=paused && !value;
      paused=value;focus=index;stop();
      if(leaving){camera.position.copy(before);camera.rotation.copy(rotation);}
      if(index>=0 && !leaving && !remembered){before.copy(camera.position);rotation.copy(camera.rotation);remembered=true;}
      if(leaving)remembered=false;
      if(index>=0){
        hello[index]=1.5;
        const {x,z}=desks[index];
        camera.position.set(x,1.57,z+1.17);
        camera.rotation.set(compact ? -.30 : -.052,Math.atan2(x-people[index].root.position.x,1.78)-(compact?0:.31),0);
      }
    },
    visit(i:number){
      stop();const d=desks[i];camera.position.set(d.x,1.56,d.z+2.45);camera.rotation.set(-.09,0,0);last=i;proximity(i);
    },
    update(screens:Screen[]){
      displays.forEach(({ctx:c,map},i)=>{
        const {title,count,rows}=screens[i];
        busy[i]=screens[i].busy;
        const accent=desks[i].x<0?'#d3acff':'#78e0ef';
        const grad=c.createLinearGradient(0,0,875,440);
        grad.addColorStop(0,'#142d39');grad.addColorStop(1,'#060d16');c.fillStyle=grad;c.fillRect(0,0,896,448);
        c.fillStyle=accent;c.font='600 24px Manrope,system-ui';c.fillText('R I F T N    /    0'+(i+1),42,53);
        c.font='600 47px Manrope,system-ui';c.fillStyle='white';c.fillText(title,42,124,count===undefined?810:640);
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
      gloss.layer.getRenderTarget().dispose();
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
