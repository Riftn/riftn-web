import * as T from 'three';
import { desks, nearby, walkable } from './floor';
import skyline from './night.webp';

export function enter(host: HTMLElement, proximity: (index: number) => void, inspect: (i: number) => void) {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(65, 1, .04, 100);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, 1.58, 7.4);
  camera.rotation.y = .32;
  const sky = new T.TextureLoader().load(skyline);
  sky.colorSpace = T.SRGBColorSpace;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.environment = sky;
  scene.environmentIntensity = 1.6;
  const cyan = 0x69f7ff, amber = 0xffbc73, dark = 0x17202a;
  const cube = new T.BoxGeometry();
  const sphere = new T.SphereGeometry(1, 24, 16);
  const batches = new Map<string, { material: T.Material; matrices: T.Matrix4[] }>();
  function box(x:number,y:number,z:number,w:number,h:number,l:number,color:number,lit=false) {
    const key = color + '/' + lit;
    if (!batches.has(key)) batches.set(key, {
      material: lit ? new T.MeshBasicMaterial({color}) : new T.MeshStandardMaterial({color, roughness:.38, metalness:.35}),
      matrices: [],
    });
    batches.get(key)!.matrices.push(new T.Matrix4().makeScale(w,h,l).setPosition(x,y,z));
  }
  function panel(w:number,h:number) {
    const sheet = document.createElement('canvas');
    sheet.width = w; sheet.height = h;
    const ctx = sheet.getContext('2d')!;
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return {ctx,map};
  }
  const floor = panel(1024,1536);
  const g = floor.ctx;
  g.fillStyle = '#293540'; g.fillRect(0,0,1024,1536);
  for (const d of desks) {
    const x = 512+d.x*85, z = 768+d.z*85;
    const light = g.createRadialGradient(x,z,0,x,z,210);
    light.addColorStop(0,d.x<0?'#a0663c':'#1b737e'); light.addColorStop(1,'transparent');
    g.fillStyle=light; g.fillRect(x-210,z-210,420,420);
    g.fillStyle='#070b10'; g.fillRect(x-115,z-49,230,98);
  }
  g.fillStyle='#101922';
  for(let i=0;i<18;i++){g.fillRect(i*1024/12,0,1,1536);g.fillRect(0,i*1536/18,1024,1);}
  const ground = new T.Mesh(new T.PlaneGeometry(12,18),new T.MeshStandardMaterial({
    map:floor.map,metalness:.47,roughness:.24, emissiveMap:floor.map,emissive:0x777777,
  }));
  ground.rotation.x=-Math.PI/2;scene.add(ground);
  box(0,4.1,0,12,.2,18,dark);
  for(const side of [-1,1]){
    for(let z=-9;z<=9;z+=1.5) box(side*6,2,z,.09,4,.11,dark);
    for(let x=-6;x<=6;x+=1.5) box(x,2,side*9,.09,4,.11,dark);
    for(const y of [.12,3.85]){
      box(side*6,y,0,.12,.2,18,dark);box(0,y,side*9,12,.2,.12,dark);
      box(side*5.92,y,0,.025,.022,18,amber,true);
    }
    box(side*1.26,3.96,0,.045,.035,18,cyan,true);
    for(let z=-8;z<9;z+=2) {
      box(side*3.65,3.92,z,3.7,.08,.17,dark);
      box(side*3.65,3.87,z,3.55,.02,.06,amber,true);
    }
  }
  scene.add(new T.HemisphereLight(0xe2faff,0x99816a,1.5));
  const rim = new T.DirectionalLight(0xffd3a4,2.2);
  rim.position.set(-5,5,3);scene.add(rim);
  const fill = new T.DirectionalLight(cyan,1.6);
  fill.position.set(5,2,-3);scene.add(fill);
  const heads:T.Group[]=[];
  const displays:ReturnType<typeof panel>[]=[];
  const labels:T.Sprite[]=[];
  const suit = new T.MeshStandardMaterial({color:0x242a34,roughness:.63});
  const obsidian = new T.MeshStandardMaterial({color:0x292e36,roughness:.13,metalness:.88});
  const trim = new T.MeshBasicMaterial({color:cyan});
  function oval(parent:T.Object3D,mat:T.Material,x:number,y:number,z:number,a:number,b:number,c:number){
    const part = new T.Mesh(sphere,mat);part.position.set(x,y,z);part.scale.set(a,b,c);parent.add(part);return part;
  }
  desks.forEach(({name,role,x,z},i)=>{
    const accent = x<0 ? amber:cyan;
    box(x,.82,z,2.7,.09,1.1,0x49352c);
    box(x,.4,z,2.56,.8,.93,dark);
    box(x,.748,z+.48,2.6,.018,.025,accent,true);
    for(let j=-12;j<=12;j++)box(x+j*.1,.38,z+.47,.036,.69,.035,0x654432);
    const mx=x+Math.sign(x)*.53;
    box(mx,1,z,.08,.3,.08,dark);box(mx,1.32,z,1.34,.72,.08,0x080d14);
    box(mx,.88,z+.32,.66,.024,.2,dark);
    const display=panel(768,384); displays.push(display);
    const screen=new T.Mesh(new T.PlaneGeometry(1.29,.65),new T.MeshBasicMaterial({map:display.map}));
    screen.position.set(mx,1.32,z+.043);scene.add(screen);
    const person=new T.Group();person.position.set(x-Math.sign(x)*.63,0,z-.61);scene.add(person);
    const head=new T.Group();head.position.y=1.7;person.add(head);heads.push(head);
    const cloth=i===0?suit:new T.MeshStandardMaterial({color:[0,0x346361,0x34435e,0x793e37,0x67616b][i]});
    oval(person,cloth,0,1.18,0,.258,.395,.157);
    oval(person,suit,0,1.44,0,.119,.16,.116);
    oval(head,obsidian,0,0,0,.144,.196,.154);
    if(i===3)for(const side of [-1,1])oval(head,trim,side*.145,0,0,.025,.082,.072);
    for(const side of [-1,1]){
      oval(person,cloth,side*.257,1.245,.02,.091,.219,.1).rotation.z=side*.25;
      oval(person,cloth,side*.299,1.031,.17,.077,.085,.221).rotation.x=.48;
      oval(person,obsidian,side*.294,.946,.369,.065,.05,.09);
      oval(person,suit,side*.12,.478,0,.113,.49,.128);
    }
    const badge=panel(512,118),c=badge.ctx;
    c.fillStyle='#07131eef';c.beginPath();c.roundRect(1,1,510,116,58);c.fill();
    c.strokeStyle=x<0?'#ffbc73':'#69f7ff';c.lineWidth=3;c.stroke();
    c.textAlign='center';c.fillStyle='white';c.font='600 46px sans-serif';c.fillText(name,256,53);
    c.font='30px sans-serif';c.fillStyle='#bcd3dc';c.fillText(role,256,93);
    const label=new T.Sprite(new T.SpriteMaterial({map:badge.map,transparent:true}));
    label.position.set(x,2.19,z);label.scale.set(1.65,.38,1);scene.add(label);labels.push(label);
  });
  for(const {material,matrices} of batches.values()){
    const mesh=new T.InstancedMesh(cube,material,matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh);
  }
  const keys = new Set<string>();
  const stop = () => keys.clear();
  const controls = new AbortController();
  const options = {signal:controls.signal};
  let paused=false, last=-1, previous=0;
  window.addEventListener('keydown',e=>{
    if(paused || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea'))return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
    if(e.code==='KeyE' && !e.repeat)inspect(last);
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
    camera.rotation.y-=(e.clientX-px)*.005;
    camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-py)*.004,-1.1,1);
    px=e.clientX;py=e.clientY;
  },options);
  canvas.addEventListener('pointerup',e=>{
    if(Math.hypot(e.clientX-startX,e.clientY-startY)>6)return;
    const r=canvas.getBoundingClientRect(), ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    const hit=ray.intersectObjects(labels)[0];
    if(hit)inspect(labels.indexOf(hit.object as T.Sprite));
    else if(last>=0)inspect(last);
  },options);
  const observer=new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h}=host;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2100000/(w*h))));
    renderer.setSize(w,h);camera.aspect=w/h;camera.fov=w<h?80:64;camera.updateProjectionMatrix();
  });
  observer.observe(host);
  function frame(time:number) {
    const dt=Math.min(.05,(time-previous)/1000);previous=time;
    if(paused||document.hidden)return;
    const held=(code:string)=>Number(keys.has(code));
    camera.rotation.y+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.85;
    const f=Math.max(held('KeyW'),held('ArrowUp'))-Math.max(held('KeyS'),held('ArrowDown'));
    const s=held('KeyD')-held('KeyA'), a=camera.rotation.y,p=camera.position;
    const speed=dt*3.2/Math.max(1,Math.hypot(f,s));
    const x=p.x+(s*Math.cos(a)-f*Math.sin(a))*speed,z=p.z-(f*Math.cos(a)+s*Math.sin(a))*speed;
    if(walkable(x,p.z))p.x=x;
    if(walkable(p.x,z))p.z=z;
    const next=nearby(p.x,p.z);
    if(last!==next){last=next;proximity(next);}
    heads.forEach((head,i)=>{
      const d=desks[i];
      head.rotation.y=T.MathUtils.clamp(Math.atan2(p.x-head.parent!.position.x,Math.max(.1,p.z-d.z)),-.85,.85);
      head.rotation.x=.04*Math.sin(time*.002+i)+(i===last?0:.18);
    });
    renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(frame);
  return {
    keys, pause(value:boolean){paused=value;stop();},
    visit(i:number){
      const d=desks[i];camera.position.set(d.x,1.58,d.z+2.45);camera.rotation.set(-.05,0,0);
    },
    update(rows:string[][]){
      displays.forEach(({ctx:c,map},i)=>{
        c.fillStyle='#07141e';c.fillRect(0,0,768,384);
        c.fillStyle='#80eff3';c.font='bold 46px sans-serif';c.fillText(desks[i].feed,40,72);
        c.font='32px sans-serif';c.fillStyle='#fff';
        rows[i].slice(0,4).forEach((line,j)=>c.fillText(line.slice(0,38),40,148+j*61,684));
        map.needsUpdate=true;
      });
    },
    dispose(){
      renderer.setAnimationLoop(null);controls.abort();observer.disconnect();
      const resources=new Set<{dispose():void}>([sky]);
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
