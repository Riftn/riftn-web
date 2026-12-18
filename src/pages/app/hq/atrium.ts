import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { desks } from './floor';

export function surface(w:number,h:number) {
  const tile=document.createElement('canvas');
  tile.width=w;tile.height=h;
  const ctx=tile.getContext('2d')!;
  const map=new T.CanvasTexture(tile);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return {ctx,map};
}

export function fitOut(scene:T.Scene, sky:T.Texture, compact:boolean) {
  const iron=0x202841, gold=0xc591ff, ice=0x45faff;
  const shapes={box:new T.BoxGeometry(),leaf:new T.SphereGeometry(1,8,6),tube:new T.CylinderGeometry(.5,.5,1,24)};
  const groups=new Map<string,{shape:T.BufferGeometry,material:T.Material,poses:T.Matrix4[]}>();
  const pose=new T.Object3D();
  function part(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,lit=false,
      shape:keyof typeof shapes='box',pitch=0,yaw=0,roll=0) {
    const key=[shape,tint,lit].join('/');
    if(!groups.has(key))groups.set(key,{shape:shapes[shape],poses:[],
      material:lit?new T.MeshBasicMaterial({color:tint}):new T.MeshStandardMaterial({
        color:tint,roughness:tint===iron ? .33 : .58,metalness:tint===iron ? .58 : .1,
      })});
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(pitch,yaw,roll);
    pose.updateMatrix();
    groups.get(key)!.poses.push(pose.matrix.clone());
  }
  function sign(x:number,y:number,z:number,w:number,h:number,map:T.Texture,yaw=0) {
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    mesh.position.set(x,y,z);mesh.rotation.y=yaw;scene.add(mesh);return mesh;
  }
  const halo=surface(128,128);
  const ramp=halo.ctx.createRadialGradient(64,64,0,64,64,64);
  ramp.addColorStop(0,'#fff');ramp.addColorStop(.24,'#ffffff55');ramp.addColorStop(1,'#ffffff00');
  halo.ctx.fillStyle=ramp;halo.ctx.fillRect(0,0,128,128);
  function glow(x:number,y:number,z:number,w:number,h:number,color:number,intensity:number){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:halo.map,color,opacity:intensity,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false}));
    sprite.position.set(x,y,z);sprite.scale.set(w,h,1);scene.add(sprite);
  }
  const polish=surface(1024,1536);
  const c=polish.ctx;
  c.fillStyle='#10132c';c.fillRect(0,0,1024,1536);
  function pool(x:number,z:number,r:number,color:string) {
    const gradient=c.createRadialGradient(x,z,0,x,z,r);
    gradient.addColorStop(0,color);gradient.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=gradient;c.fillRect(x-r,z-r,r*2,r*2);
  }
  for(const d of desks) {
    const x=512+d.x*85,z=768+d.z*85;
    pool(x,z+61,175,d.x<0?'#6b29da':'#097ead');
    pool(x,z,144,'#03060a');
    c.fillStyle='#070d15';c.fillRect(x-114,z-54,228,108);
  }
  for(let i=0;i<18;i++) {
    c.fillStyle='#060b12aa';c.fillRect(i*1024/12,0,1.3,1536);c.fillRect(0,i*1536/18,1024,1.3);
    c.fillStyle='#b9def410';c.fillRect(i*1024/12+1,0,1,1536);c.fillRect(0,i*1536/18+1,1024,1);
  }
  for(let i=0;i<15000;i++){
    c.fillStyle=i%2?'#ffffff08':'#00000012';c.fillRect(Math.random()*1024,Math.random()*1536,Math.random()*6,1);
  }
  const plane=new T.PlaneGeometry(12,18);
  const ground=new T.Mesh(plane,new T.MeshStandardMaterial({map:polish.map,metalness:.39,roughness:.31,emissiveMap:polish.map,emissive:0x888888}));
  ground.rotation.x=-Math.PI/2;scene.add(ground);
  // A soft low-resolution reflection preserves the contact between desks and stone.
  const mirror=compact?null:new Reflector(plane,{textureWidth:512,textureHeight:320,clipBias:.003,color:0x989da6,multisample:0});
  if(mirror){
    mirror.position.y=.006;mirror.rotation.x=-Math.PI/2;
    const material=mirror.material as T.ShaderMaterial;
    material.transparent=true;material.depthWrite=false;
    material.fragmentShader=material.fragmentShader.replace('#include <colorspace_fragment>','#include <colorspace_fragment>\n gl_FragColor.a = 0.24;');
    scene.add(mirror);
  }
  const glass=new T.MeshPhysicalMaterial({color:0x6abbbb,metalness:.4,roughness:.12,
    transparent:true,opacity:.115,side:T.DoubleSide,depthWrite:false});
  const pane=new T.PlaneGeometry(1,1);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    sign(-Math.sin(a)*22,2,-Math.cos(a)*22,44.1,22,sky,a);
  }
  // Open the spine of the canopy to the skyline.
  sign(0,12,-2,34,32,sky).rotation.x=Math.PI/2;
  for(const s of [-1,1]){
    const tint=s<0?gold:ice;
    part(s*4.32,4,0,3.54,.18,18,iron);
    part(s*6,2,0,.1,.1,18,iron);
    for(const y of [.12,3.86]){
      part(s*6,y,0,.12,.19,18,iron);part(0,y,s*9,12,.19,.12,iron);
      part(s*5.93,y,0,.024,.026,18,tint,true);
      part(0,y,s*8.93,12,.026,.024,ice,true);
    }
    for(const x of [.74,.82,5.63]){
      part(s*x,.012,0,.018,.009,18,tint,true);
      for(let j=0;j<18;j++) if(x===.74)part(s*.65,.014,j-8.5,.1,.008,.024,tint,true);
    }
    for(let i=-3;i<=3;i++){
      const z=i*2.88;
      for(const inset of [0,.068]){
        const beam=inset===0?.19:.038;
        part(s*(5.83-inset),1.48,z,beam,2.96,.21, inset?tint:iron,!!inset);
        part(s*(4.97-inset),3.64,z,2.3,beam,.21,inset?tint:iron,!!inset,'box',0,0,-s*.69);
        part(s*(2.08-inset),4.37,z,4.24,beam,.21,inset?tint:iron,!!inset);
      }
      glow(s*4.31,4.01,z,2,1.3,tint,.5);
    }
    for(const x of [1.32,1.42,2.53]){
      part(x*s,4.22,0,.04,.05,18,tint,true);
    }
    for(const z of [-7,-2.5,2.1,7]){
      part(5.83*s,1.93,z,.35,3.86,.51,iron);
      part(5.649*s,1.93,z,.022,3.51,.031,gold,true);
      glow(5.61*s,1.93,z,.48,4.2,gold,.28);
      const screen=new T.Mesh(pane,glass);
      screen.position.set(s*4.68,1.92,z);screen.scale.set(2.42,3.6,1);scene.add(screen);
      part(s*3.47,1.94,z,.056,3.87,.05,iron);
      part(s*4.65,.18,z,2.38,.05,.05,iron);
      part(s*4.65,1.23,z,2.38,.018,.018,0xa18b69);
    }
  }
  // Suspended orbital display beyond the observation glass.
  const orbit=new T.Group();
  orbit.position.set(0,2.48,-11.8);
  scene.add(orbit);
  const points=new Float32Array(5400*3);
  for(let i=0;i<5400;i++){
    const y=1-2*(i+.5)/5400,a=i*2.399963;
    const r=Math.sqrt(1-y*y)*(1+.04*Math.sin(10*y+4*a));
    points.set([r*Math.cos(a),y,r*Math.sin(a)],i*3);
  }
  const field=new T.BufferGeometry();
  field.setAttribute('position',new T.BufferAttribute(points,3));
  const globe=new T.Points(field,new T.PointsMaterial({color:ice,size:.036,transparent:true,
    opacity:.86,depthWrite:false,blending:T.AdditiveBlending}));
  globe.scale.setScalar(1.86);orbit.add(globe);
  for(let i=0;i<5;i++){
    const arc=new T.Mesh(new T.TorusGeometry(2.2+i*.27,i===0?.042:.014,6,112,Math.PI*(1.3+i*.15)),
      new T.MeshBasicMaterial({color:i%2?gold:ice}));
    arc.rotation.set(.95+i*.09,.3,i*.75);orbit.add(arc);
  }
  glow(0,2.5,-12,9,9,0x3461ff,.94);
  glow(-1.3,2.5,-11,5,4,gold,.52);
  glow(.74,2.72,-10,3.6,3,ice,.38);
  for(const d of desks){
    const {x,z}=d,s=Math.sign(x),accent=s<0?gold:ice;
    part(x,.86,z,2.74,.087,1.09,0x192138);
    part(x,.81,z,2.68,.016,1.04,accent,true);
    part(x,.415,z,1.76,.76,.83,iron);
    part(x,.15,z,2.48,.14,.95,0x101426);
    for(const side of [-1,1]){
      part(x+side*1.04,.49,z,.13,.83,.88,iron,false,'box',0,0,-side*.47);
      part(x+side*1.04,.49,z+.45,.027,.75,.03,accent,true,'box',0,0,-side*.47);
    }
    const panel=surface(768,200),p=panel.ctx;
    p.fillStyle='#0a0f26';p.fillRect(0,0,768,200);
    p.font='bold 80px system-ui';p.fillStyle='#effaff';p.fillText(d.name,44,98);
    p.font='500 38px system-ui';p.fillStyle=s<0?'#dcaaff':'#74ffff';p.fillText(d.role.toUpperCase(),48,158);
    p.font='300 112px system-ui';p.fillText('0'+(desks.indexOf(d)+1),560,139);
    sign(x,.498,z+.418,1.74,.47,panel.map);
    part(x,.094,z,2.42,.022,.92,accent,true);
    glow(x,.107,z+.506,3.6,.47,accent,.65);
    const mx=x+s*.54;
    part(mx,1.026,z,.073,.25,.07,iron);part(mx,.916,z,.46,.026,.26,iron);
    part(mx,1.38,z,1.39,.74,.072,0x10151a);
    part(mx+.57,.986,z+.042,.032,.006,.008,ice,true);
    part(x-s*.56,.916,z-.23,.56,.02,.22,iron);
    for(let row=0;row<5;row++)for(let j=-7;j<=7;j++)
      part(x-s*.56+j*.034,.929,z-.298+row*.034,.029,.009,.029,row===0?0x687680:0x343e45);
    part(x+s*1.105,1.015,z+.305,.127,.21,.127,0xd1a878,false,'tube');
    part(x+s*1.105,1.12,z+.305,.115,.008,.115,0x302722,false,'tube');
    const edge=x-s*1.064;
    if(d.name==='Juno'){
      // Studio monitor speakers with recessed cones.
      for(const sx of [edge, x+s*1.24]){
        part(sx,1.116,z-.25,.216,.417,.235,iron);
        for(const y of [1.052,1.235]){
          const size=y>1.2 ? .061 : .156;
          part(sx,y,z-.125,size,.022,size,0x070b0e,false,'tube',Math.PI/2);
          part(sx,y,z-.112,size*.66,.007,size*.66,0xad8750,false,'tube',Math.PI/2);
          part(sx,y,z-.101,size*.37,.017,size*.37,iron,false,'tube',Math.PI/2);
        }
      }
      part(edge,.932,z+.23,.403,.053,.244,iron);
      for(let j=0;j<6;j++)for(let k=0;k<3;k++)
        part(edge-.155+j*.062,.965,z+.171+k*.059,.049,.015,.045,[ice,gold,0x687c90][k],true);
    }else if(d.name==='Kai'){
      part(edge,1.202,z,.35,.594,.45,iron);
      for(let j=0;j<7;j++){
        part(edge,.982+j*.074,z+.231,.315,.063,.021,0x0b121d);
        part(edge-.11,.984+j*.074,z+.245,.035,.01,.006,j===3?gold:ice,true);
        for(let k=0;k<9;k++)part(edge-.048+k*.021,.982+j*.074,z+.245,.006,.034,.007,iron);
      }
    }else if(d.name==='Mira'){
      for(const k of [-1,1]){
        const px=edge+k*.115;
        part(px,1.085,z+.126,.19,.356,.024,iron,false,'box',-.19);
        part(px,1.085,z+.141,.162,.322,.009,k<0?0x184363:0x502e29,true,'box',-.19);
        for(let j=0;j<3;j++)part(px,1.14-j*.056,z+.15+j*.011,.122,.018,.009,k<0?ice:gold,true,'box',-.19);
      }
    }else{
      for(let j=0;j<3;j++)part(edge,.925+j*.037,z+.16,.327,.036,.22,[0x614135,0xb7af98,0x194350][j],false,'box',0,j*.06);
      if(d.name==='Atlas'){
        for(let j=0;j<6;j++){
          const px=x-.57+j*.117;
          part(px,.938,z+.27,.075,.05,.075,iron,false,'tube');
          part(px,.994,z+.27,.04,.089,.04,0xc0ad82,false,'tube');
          part(px,1.058,z+.27,.034,.034,.034,0xe6bf8c,false,'leaf');
        }
      }
    }
    const lx=x+s*1.145;
    part(lx,2.99,z,.015,1.67,.015,iron);
    part(lx,2.19,z,.356,.16,.356,iron,false,'tube');
    part(lx,2.1,z,.308,.018,.308,0xf2eeff,true,'tube');
    glow(lx,2.05,z,.94,.71,accent,.52);
  }
  for(const s of [-1,1])for(const z of [-7.95,-.22,5.05]){
    const x=5.28*s;
    part(x,.36,z,.54,.72,.54,0x312f30,false,'tube');
    part(x,.711,z,.546,.034,.546,0xc79962,false,'tube');
    for(let j=0;j<24;j++){
      const a=j*2.39, extent=.18+.24*(j%5)/5;
      part(x+Math.cos(a)*extent,1.03+.25*Math.sin(j*8),z+Math.sin(a)*extent,.082,.55,.033,
        [0x193e2f,0x296146,0x497246][j%3],false,'leaf',0,-a,-.25-.77*(j%5)/5);
    }
  }
  for(const {shape,material,poses} of groups.values()){
    const mesh=new T.InstancedMesh(shape,material,poses.length);
    poses.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh);
  }
  return {mirror,orbit};
}
