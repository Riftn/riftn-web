import * as T from 'three';
import { desks, nearby, walkable } from './floor';
import { fitOut, surface } from './atrium';
import { colleague } from './tailor';
import skyline from './night.webp';

export function enter(host: HTMLElement, proximity: (index: number) => void, inspect: (i: number) => void) {
  const compact = matchMedia('(pointer:coarse)').matches || innerWidth<780;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({antialias:!compact,powerPreference:'high-performance'});
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60,1,.04,86);
  camera.rotation.order='YXZ';
  camera.position.set(-.62,1.56,6.52);
  camera.rotation.set(-.102,compact ? .37 : .088,0);
  scene.background=new T.Color(0x05101a);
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
  scene.add(new T.HemisphereLight(0xffeed9,0x40516a,1.08));
  for(const [x,y,z,tint,power] of [[-5,4,2,0xffcf9a,2.1],[4,2,-3,0x71ddff,2.4]]){
    const sun=new T.DirectionalLight(tint,power);
    sun.position.set(x,y,z);scene.add(sun);
  }
  const lamp=new T.PointLight(0xffb36e,6,5,2);
  scene.add(lamp);
  const mirror=fitOut(scene,sky,compact);
  const people=desks.map(({x,z},i)=>{
    const actor=colleague(i,x<0?0xffc48a:0x83efff);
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
  const labels=desks.map(({x,z,name,role},i)=>{
    const badge=surface(512,100),c=badge.ctx;
    c.fillStyle='#061017e6';c.beginPath();c.roundRect(2,2,508,96,46);c.fill();
    c.strokeStyle='#b8ffff99';c.lineWidth=2;c.stroke();
    c.fillStyle='#8effed';c.beginPath();c.arc(40,50,7,0,2*Math.PI);c.fill();
    c.fillStyle='#f6fafb';c.font='600 39px system-ui';c.fillText(name,68,64);
    c.fillStyle='#b1c6d5';c.font='32px system-ui';c.fillText(role,211,62,264);
    const label=new T.Sprite(new T.SpriteMaterial({map:badge.map,depthWrite:false,transparent:true}));
    label.position.set(people[i].root.position.x,2.13,z-.593);
    label.scale.set(1.01,.197,1);scene.add(label);return label;
  });
  const targets=desks.map(({x,z},i)=>{
    const shape=new T.Mesh(new T.BoxGeometry(2.72,2.17,1.44),new T.MeshBasicMaterial({visible:false}));
    shape.position.set(x,1.085,z-.18);shape.userData.index=i;
    scene.add(shape);return shape;
  });
  const keys=new Set<string>();
  const analog=new T.Vector2(),velocity=new T.Vector2();
  const stop=()=>{ keys.clear();analog.set(0,0);velocity.set(0,0); };
  const controls=new AbortController();
  const options={signal:controls.signal};
  let paused=false, last=-1, previous=0, step=0;
  let focus=-1,remembered=false;
  const before=new T.Vector3(), rotation=new T.Euler();
  window.addEventListener('keydown',e=>{
    if(paused || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea'))return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
    if(e.code==='KeyE' && !e.repeat && last>=0)inspect(last);
    keys.add(e.code);
  },options);
  window.addEventListener('keyup',e=>keys.delete(e.code),options);
  window.addEventListener('blur',stop,options);
  let startX=0,startY=0,px=0,py=0;
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);px=startX=e.clientX;py=startY=e.clientY;
  },options);
  canvas.addEventListener('pointermove',e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return;
    camera.rotation.y-=(e.clientX-px)*.0042;
    camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-py)*.0037,-1.1,1);
    px=e.clientX;py=e.clientY;
  },options);
  canvas.addEventListener('pointerup',e=>{
    if(Math.hypot(e.clientX-startX,e.clientY-startY)>6)return;
    const r=canvas.getBoundingClientRect(), ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    const hit=ray.intersectObjects(targets,false)[0];
    if(hit)inspect(hit.object.userData.index);
  },options);
  const observer=new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h}=host;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,compact?1.55:1.75,Math.sqrt((compact?1000000:2200000)/(w*h))));
    renderer.setSize(w,h);camera.aspect=w/h;camera.fov=w<h?74:61;camera.updateProjectionMatrix();
  });
  observer.observe(host);
  const moving=new T.Vector2();
  let frameCount=0, measuredAt=0;
  function frame(time:number) {
    if(document.hidden || time-previous<(compact?29:14))return;
    if(time-previous>500 || !measuredAt){measuredAt=time;frameCount=0;}
    frameCount++;
    if(time-measuredAt>3000){
      const fps=1000*frameCount/(time-measuredAt);
      if(fps<26 && mirror?.visible)mirror.visible=false;
      else if(fps<22 && renderer.getPixelRatio()>.9) renderer.setPixelRatio(Math.max(.9,renderer.getPixelRatio()*.8));
      measuredAt=time;frameCount=0;
    }
    const dt=Math.min(.06,(time-previous)/1000);previous=time;
    const held=(code:string)=>Number(keys.has(code));
    const p=camera.position;
    if(!paused){
      camera.rotation.y+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.85;
      const f=Math.max(held('KeyW'),held('ArrowUp'))-Math.max(held('KeyS'),held('ArrowDown'))-analog.y;
      const s=held('KeyD')-held('KeyA')+analog.x, a=camera.rotation.y;
      moving.set(s*Math.cos(a)-f*Math.sin(a),-f*Math.cos(a)-s*Math.sin(a)).clampLength(0,1);
      velocity.lerp(moving,still?1:1-Math.exp(-15*dt));
      const speed=dt*(keys.has('ShiftLeft')?4.8:2.9);
      const x=p.x+velocity.x*speed,z=p.z+velocity.y*speed;
      if(walkable(x,p.z))p.x=x;
      if(walkable(p.x,z))p.z=z;
      step+=velocity.length()*speed*4;
      p.y=1.56+(still?0:Math.sin(step)*.018*velocity.length());
      const next=nearby(p.x,p.z);
      if(last!==next){last=next;proximity(next);}
    }
    const active=focus>=0?focus:last;
    const current=desks[active];
    if(current)lamp.position.set(current.x+Math.sign(current.x)*1.145,2.02,current.z+.32);
    lamp.intensity=current?5.4:0;
    people.forEach(({head,root,body,arms},i)=>{
      const subject=i===active;
      const tick=time*.001+i*3;
      const turn=Math.atan2(p.x-root.position.x,Math.max(.15,p.z-root.position.z));
      const alpha=still?1:1-Math.exp(-5*dt);
      head.rotation.y+=((subject?T.MathUtils.clamp(turn,-1.1,1):Math.sign(root.position.x)*.5)-head.rotation.y)*alpha;
      head.rotation.x+=((subject ? .06 : .32)-head.rotation.x)*alpha;
      body.position.y=still?0:Math.sin(tick*1.6)*.005;
      arms.forEach((arm,j)=>{
        arm.rotation.x=still?0:subject ? .03 : Math.sin(tick*13+j*3)*.035;
      });
      labels[i].visible=!paused&&subject;
      labels[i].material.opacity=subject?1:.66;
    });
    renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(frame);
  return {
    keys,analog,
    pause(value:boolean,index=-1){
      const leaving=paused && !value;
      paused=value;focus=index;stop();
      if(leaving){camera.position.copy(before);camera.rotation.copy(rotation);}
      if(index>=0 && !leaving && !remembered){before.copy(camera.position);rotation.copy(camera.rotation);remembered=true;}
      if(leaving)remembered=false;
      if(index>=0){
        const {x,z}=desks[index];
        camera.position.set(x,1.57,z+1.17);
        camera.rotation.set(compact ? -.30 : -.052,Math.atan2(x-people[index].root.position.x,1.78)-(compact?0:.31),0);
      }
    },
    visit(i:number){
      stop();const d=desks[i];camera.position.set(d.x,1.56,d.z+2.45);camera.rotation.set(-.09,0,0);
    },
    update(rows:string[][]){
      displays.forEach(({ctx:c,map},i)=>{
        const accent=desks[i].x<0?'#ffc486':'#78e0ef';
        const grad=c.createLinearGradient(0,0,875,440);
        grad.addColorStop(0,'#142d39');grad.addColorStop(1,'#060d16');c.fillStyle=grad;c.fillRect(0,0,896,448);
        c.fillStyle=accent;c.font='600 24px system-ui';c.fillText('R I F T N    /    0'+(i+1),42,53);
        c.font='600 47px system-ui';c.fillStyle='white';c.fillText(desks[i].feed,42,124);
        c.font='30px system-ui';
        rows[i].slice(0,4).forEach((line,j)=>{
          c.fillStyle='#9fb9c526';c.fillRect(42,158+j*66,810,2);
          c.fillStyle=accent;c.fillRect(44,187+j*66,9,9);
          c.fillStyle='#dae5e9';c.fillText(line.slice(0,47),78,202+j*66,767);
        });
        map.needsUpdate=true;
      });
    },
    dispose(){
      renderer.setAnimationLoop(null);controls.abort();observer.disconnect();
      mirror?.getRenderTarget().dispose();
      const resources=new Set<{dispose():void}>([sky,env.map]);
      scene.traverse(o=>{
        if(o instanceof T.InstancedMesh)resources.add(o);
        if(o instanceof T.Mesh||o instanceof T.Sprite){
          resources.add(o.geometry);resources.add(o.material);
          if(o.material.map)resources.add(o.material.map);
        }
      });
      resources.forEach(r=>r.dispose());renderer.dispose();canvas.remove();
    },
  };
}
