import * as THREE from 'three';
import { glow } from './paint';
import { ARCH } from './portal';

type Keep = <T extends { dispose: () => void }>(resource: T) => T;

/** Leave the opening clear all the way through to the portal film. */
export function plinth(width: number, height: number, x: number, door = 1) {
  const outline = new THREE.Shape(), r = ARCH.width * door / 2 + .12, spring = (ARCH.height - ARCH.width / 2) * door;
  outline.moveTo(-width / 2, 0);
  outline.lineTo(x - r, 0);
  outline.absarc(x, spring, r, Math.PI, 0, true);
  outline.lineTo(x + r, 0);
  outline.lineTo(width / 2, 0);
  outline.lineTo(width / 2, height);
  outline.lineTo(-width / 2, height);
  outline.closePath();
  return new THREE.ShapeGeometry(outline, 28);
}

/** The square is the only civic building. Batch the stonework, window grilles,
 * lanterns and clock into a single colour mesh, including the reflection. */
export function townHall(group: THREE.Group, keep: Keep) {
  const positions: number[] = [], rgb: number[] = [], indices: number[] = [];
  const stone = 0xc18a60, shadow = 0x553540, gold = 0xffc463, lamp = 0xffdf8a, slate = 0x282039;
  const key = new THREE.Vector3(-.44, .7, .56).normalize(), normal = new THREE.Vector3();
  function add(shape: THREE.BufferGeometry, hex: number, light = 1, transform?: THREE.Matrix4) {
    const colour = new THREE.Color(hex), start = positions.length / 3;
    const p = shape.getAttribute('position'), n = shape.getAttribute('normal');
    const vertex = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      normal.set(n.getX(i), n.getY(i), n.getZ(i));
      vertex.fromBufferAttribute(p,i);
      if (transform) {
        vertex.applyMatrix4(transform);
        normal.transformDirection(transform);
      }
      const {x,y,z} = vertex;
      const wash = Math.exp(-Math.abs(y - 1.1) * .75) + .5 * Math.exp(-Math.abs(y - 5.4) * 2);
      const power = light * (.32 + .65 * Math.max(0, key.dot(normal)) + wash * (.4 + .25 * Math.cos(x * 3)));
      positions.push(x, y, z);
      rgb.push(colour.r * power, colour.g * power, colour.b * power);
    }
    if (shape.index) for (let i = 0; i < shape.index.count; i++) indices.push(start + shape.index.getX(i));
    else for (let i = 0; i < p.count; i++) indices.push(start + i);
    if (!transform) shape.dispose();
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, colour: number, light = 1, tilt = 0) =>
    add(new THREE.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, y, z), colour, light);
  const column = (x: number, y: number, z: number, r: number, h: number, colour: number, light = 1) =>
    add(new THREE.CylinderGeometry(r * .95, r, h, 24).translate(x, y, z), colour, light);
  const brass = 0xc48039, bronze = 0x48251e, night = 0x171527;
  const halos: number[] = [];
  function halo(x: number, y: number, z: number, w: number, h: number, strength: number) {
    halos.push(x, y, z, w, h, strength);
  }
  function disk(x: number, y: number, z: number, r: number, tone: number, power = 1) {
    add(new THREE.CircleGeometry(r, 48).translate(x,y,z), tone, power);
  }
  function ring(x: number, y: number, z: number, r: number, tube: number, tone: number, arc = Math.PI*2) {
    add(new THREE.TorusGeometry(r,tube,8,56,arc).translate(x,y,z), tone, 1.4);
  }
  function relief(points: number[][], z: number, tone: number, light = 1) {
    const path = new THREE.Shape(points.map(([x,y]) => new THREE.Vector2(x,y)));
    add(new THREE.ExtrudeGeometry(path,{depth:.045, bevelEnabled:false}).translate(0,0,z),tone,light);
  }
  function crest(x: number, y: number, z: number, s: number) {
    relief([[-.44,.2],[-.2,0],[0,.37],[.2,0],[.44,.2],[.33,-.18],[-.33,-.18]]
      .map(([u,v]) => [x+u*s,y+v*s]),z,gold,2);
    box(x,y-.265*s,z+.025,.73*s,.055*s,.045,gold,2);
    for(const i of [-1,0,1]) disk(x+i*.44*s,y+(i?.26:.44)*s,z+.04,.045*s,lamp,2);
  }
  function windowBay(x: number, y: number, z: number, r: number, h: number) {
    const top = y+h;
    for (const [extra,depth,tone,light] of [[.135,0,stone,.68],[.085,.04,night,1],[0,.065,0xffad38,2.4]]) {
      disk(x,top,z+depth,r+extra,tone,light);
      box(x,y+h/2,z+depth-.02,2*(r+extra),h,.04,tone,light);
    }
    ring(x,top,z+.09,r+.11,.038,brass,Math.PI);
    box(x,top+r+.13,z+.09,.12,.19,.12,stone);
    box(x,y+(h+r)/2,z+.1,.036,h+r,.04,bronze);
    for (let j=1;j<=3;j++) box(x,y+h*j/3,z+.1,2*r,.038,.045,bronze);
    box(x,y-.08,z+.04,2*r+.35,.14,.29,stone);
    halo(x,y+h*.63,z+.16,3.8*r,2*h,.34);
  }

  // Recessed gallery, fanlight surround and the broad flight up to the portal.
  box(0,3,-3.18,10.8,6,5.8,night);
  box(0,4.32,-.17,10.7,2.57,.32,0x71463a);
  box(0,-.51,-1,16.3,1.02,4.96,shadow);
  for(let i=0;i<8;i++){
    const y = -i*.125, z = 1.49+i*.34, w = 6.32+i*.19;
    box(0,y-.075,z,w,.15,.36,0x85716e);
    box(0,y-.02,z+.17,w,.04,.05,0xc49970);
    for(const side of [-1,1]) box(side*(w/2-.16),y+.012,z+.18,.26,.04,.04,lamp,2);
  }
  box(0,-.04,.65,10.5,.08,1.65,stone);
  ring(0,1.47,.12,1.39,.12,stone,Math.PI);
  ring(0,1.47,.24,1.32,.028,gold,Math.PI);
  for (let i=0;i<=12;i++) {
    const a = i*Math.PI/12;
    box(1.42*Math.cos(a),1.47+1.42*Math.sin(a),.21,i===6?.21:.025,.25,.085,i===6?gold:bronze,1,a-Math.PI/2);
  }
  for(const x of [-.89,0,.89]) windowBay(x,3.34,.075,.29,1.07);
  box(0,3.17,.09,2.88,.11,.39,bronze);
  box(0,3.26,.15,2.98,.08,.42,brass);

  // Bronze dedication plaque on the street side of the left lamp pedestal.
  box(-4.22,-.5,4.46,1.25,.68,.12,bronze);
  box(-4.22,-.5,4.54,1.15,.51,.05,brass);
  halo(0,1.28,.55,3.8,4.1,.19);
  halo(0,.15,1.51,3.8,.66,.42);
  halo(0,10.6,-2.5,15,16,.12);
  const leaf = new THREE.OctahedronGeometry(.18).scale(.7,1.35,.32);
  const branch = new THREE.Matrix4(), angle = new THREE.Euler();
  for(const side of [-1,1]){
    box(side*1.4,.74,.1,.25,1.48,.29,stone);
    box(side*1.32,.74,.26,.055,1.48,.06,gold);
    const wing = side*6.58;
    box(wing,2.74,-3,3.48,5.48,4.6,0x815544,.76);
    for(const y of [.34,2.64,5.12,5.4]){
      box(wing,y,-.66,3.65,.18,.48,stone,.75);
      box(wing,y-.126,-.55,3.66,.08,.35,bronze);
    }
    box(wing,5.59,-2.62,3.77,.23,4.64,slate);
    for(const x of [side*5.77,side*7.37]){
      windowBay(x,.68,-.68,.37,1.11);
      windowBay(x,3.08,-.68,.37,1.11);
    }
    for(const x of [side*2.08,side*4.68]){
      box(x,.22,1,.76,.44,.78,stone);
      column(x,2.87,1,.304,4.6,0xe7b27c,1.08);
      for(let j=0;j<12;j++){
        const a = j*Math.PI/6;
        column(x+.289*Math.sin(a),2.85,1+.289*Math.cos(a),.024,4.19,0xad7752);
      }
      for(const [y,r,h] of [[.48,.42,.13],[.61,.36,.15],[.77,.34,.08],[4.99,.34,.09],[5.12,.39,.16],[5.26,.46,.12]]){
        column(x,y,1,r,h,stone,1.28);
        column(x,y+.046,1,r+.012,.033,gold,1.6);
      }
      box(x,5.33,1,.92,.11,.86,brass);
      halo(x,.74,1.48,1.6,3,.49);
      halo(x,5,1.48,1.33,1.35,.39);
    }
    const flag = side*3.37;
    box(flag,5.12,.4,1.68,.058,.09,brass);
    for(const [r,z,c] of [[.72,.34,gold],[.676,.4,0x670d32]]){
      const bottom = 2.03+(z-.34)*1.3;
      relief([[flag-r,5.09],[flag-r,bottom],[flag,bottom-.57],[flag+r,bottom],[flag+r,5.09]],z,c);
    }
    for(const dx of [-.53,-.42,.42,.53]) box(flag+dx,3.6,.46,.064,2.89,.035,0x490d2a);
    crest(flag,3.69,.5,1);
    disk(flag,1.44,.45,.065,gold);
    // Cast-iron lamp standards with individual glass lanterns.
    for(const [offset,z,base,h] of [[3.22,2.22,-.42,2.05],[4.02,4.1,-1,3.48]]){
      const x = side*offset;
      box(x,base+.22,z,.53,.44,.53,shadow);
      box(x,base+.46,z,.6,.07,.6,stone);
      column(x,base+h/2,z,.076,h,night);
      column(x,base+.66,z,.151,.37,night);
      column(x-side*.057,base+h*.55,z+.048,.012,h*.74,brass);
      for(const y of [.53,.81,.9,h-.61,h-.48,h-.08]) column(x,base+y,z,.126,.055,brass);
      for(const dx of offset>4?[-.46,0,.46]:[0]){
        const top = base+h+(dx?-.4:0), cx=x+dx;
        if(dx){
          const arm=new THREE.CubicBezierCurve3(new THREE.Vector3(x,top-.46,z),
            new THREE.Vector3(x+dx*.32,top-.13,z),new THREE.Vector3(cx,top-.34,z),
            new THREE.Vector3(cx,top,z));
          add(new THREE.TubeGeometry(arm,12,.041,6,false),night);
          ring(x+dx*.42,top-.154,z,.109,.019,brass);
        }
        column(cx,top,z,.141,.096,night);
        column(cx,top+.046,z,.154,.038,brass);
        add(new THREE.CylinderGeometry(.18,.12,.438,6).translate(cx,top+.28,z),0xffbd56,2.1);
        column(cx,top+.3,z+.125,.066,.32,lamp,3);
        for(const edge of [-1,1]) box(cx+edge*.15,top+.28,z+.08,.028,.47,.045,night,1,-edge*.13);
        column(cx,top+.505,z,.214,.06,bronze);
        add(new THREE.ConeGeometry(.26,.205,6).translate(cx,top+.628,z),night);
        column(cx,top+.75,z,.025,.11,gold);
        add(new THREE.SphereGeometry(.041,8,6).translate(cx,top+.818,z),brass);
        halo(cx,top+.28,z+.23,.93,1.26,.5);
        halo(cx,top+.28,z+.24,2.75,2.8,dx ? .18 : .28);
      }
      halo(x,base+.51,z+.33,1.18,.44,.28);
      halo(x,base+h-.31,z+.1,1.93,2.44,.14);
    }
    for(const [offset,z,y,r] of [[2.77,1.32,0,.43],[5.63,2.15,-1,.78],[6.88,1.4,-1,1.16]]){
      const x = side*offset;
      column(x,y+.27,z,r*.72,.54,bronze);
      column(x,y+.52,z,r*.81,.095,stone);
      const center = y+.51+r;
      const scale = new THREE.Vector3(r,r,r);
      add(new THREE.IcosahedronGeometry(r*.89,1).translate(x,center,z),0x182915);
      // Small angled sprays catch light on the outside of each topiary.
      for(let j=0;j<280;j++){
        const a = j*2.4, v = (j+.5)/140-1, d = Math.sqrt(1-v*v)*r*.88;
        branch.makeRotationFromEuler(angle.set(0,a,.8*Math.cos(j))).scale(scale);
        branch.setPosition(x+d*Math.sin(a),center+v*r*.88,z+d*Math.cos(a));
        add(leaf,[0x263e1d,0x405319,0x657028,0x314d21][j%4],1.25,branch);
      }
      halo(x,y+.65,z+r,1.45,1.68,.22);
    }
  }
  leaf.dispose();
  // Carved pediment with gilt crown and laurel branches.
  box(0,5.96,.28,10.96,1.16,1.89,0x331d22);
  for(const y of [5.4,6.53,6.72]){
    box(0,y,.38,11.46,.14,2,stone);
    box(0,y+.045,1.406,11.45,.045,.08,gold,1.68);
  }
  for(let i=-21;i<=21;i++) box(i*.253,6.63,1.42,.125,.11,.14,brass);
  relief([[-5.65,6.76],[0,8.94],[5.65,6.76]],1.08,0x825239);
  relief([[-4.32,6.91],[0,8.54],[4.32,6.91]],1.16,0x482b28);
  crest(0,7.53,1.3,1.18);
  for(const side of [-1,1]){
    box(2.84*side,7.89,-.84,6.4,.31,4.6,slate,1,-side*.369);
    box(2.84*side,7.9,1.51,6.41,.078,.09,gold,1.8,-side*.369);
    box(2.35*side,7.76,1.29,5.04,.084,.14,brass,1.6,-side*.369);
    for(let i=0;i<5;i++){
      const x = .65+i*.2;
      for(const up of [-1,1]) box(side*x,7.28+i*.069+up*.067,1.35,.248,.055,.06,gold,1.62,side*(.35+up*.62));
    }
    box(side*2.35,7.37,1.32,1.2,.034,.07,gold);
    disk(side*1.72,7.37,1.33,.069,gold);
  }
  // Lit dial, projecting cornices, octagonal lantern and ribbed dome.
  const cy = 10.83;
  box(0,10,-1.34,3.54,4.52,3.38,0x81533a);
  for(const x of [-1.6,1.6]){
    box(x,10.64,.42,.29,3.18,.27,stone);
    box(x,10.64,.57,.084,3.18,.07,brass);
    column(x,12.58,-.12,.071,.48,brass);
    disk(x,12.86,.02,.085,lamp,2);
    halo(x,9.78,.76,1.1,2.4,.74);
  }
  for(const y of [9.07,9.28,12.18,12.39]){
    box(0,y,-1.34,4.03,.185,4.18,stone);
    box(0,y+.075,.79,4.1,.048,.12,gold,1.56);
  }
  disk(0,cy,.48,1.34,night);
  ring(0,cy,.6,1.2,.114,brass);
  disk(0,cy,.66,1.102,0xffbb4e,2.25);
  ring(0,cy,.71,.792,.027,bronze);
  for(let i=0;i<60;i++){
    const a=i*Math.PI/30, major=i%5===0, r=major?.922:1.04;
    box(Math.sin(a)*r,cy+Math.cos(a)*r,.735,major?.076:.022,major?.22:.055,.044,bronze,1,-a);
  }
  box(-.28,cy+.19,.79,.78,.079,.06,night,1,-.61);
  box(.36,cy+.26,.81,.96,.067,.06,night,1,.62);
  disk(0,cy,.86,.107,bronze);
  halo(0,cy,.9,4.15,4.15,.42);
  column(0,13.16,-1.34,.864,1.35,0xffa335,2.35);
  for(let i=0;i<8;i++){
    const a = i*Math.PI/4;
    column(Math.cos(a)*1.12,13.16,-1.34+Math.sin(a)*1.12,.126,1.43,stone);
    const rib = new THREE.TorusGeometry(1.33,.028,5,20,Math.PI/2);
    add(rib.scale(1,1.05,1).rotateY(a).translate(0,13.96,-1.34),brass);
  }
  halo(0,13.17,.02,3.3,2.85,.85);
  column(0,13.87,-1.34,1.38,.2,gold,1.8);
  add(new THREE.SphereGeometry(1.33,32,14,0,Math.PI*2,0,Math.PI/2).scale(1,1.05,1).translate(0,13.96,-1.34),slate);
  column(0,15.77,-1.34,.049,1.36,gold,2);
  for(const y of [15.39,15.69]) add(new THREE.SphereGeometry(.152,16,12).translate(0,y,-1.34),gold,2);

  const geom = keep(new THREE.BufferGeometry());
  geom.setIndex(indices);
  geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  // Local-space lighting stays aligned in the inverted street reflection.
  const material = keep(new THREE.ShaderMaterial({
    vertexColors:true,
    vertexShader:`
      varying vec3 p, tint;
      void main(){
        p=position; tint=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 p, tint;
      void main(){
        float x=abs(p.x);
        float dx=min(abs(x-2.08),abs(x-4.68));
        float columns=exp(-3.8*dx*dx)*(2.6*exp(-abs(p.y-.52)*1.42)+1.85*exp(-abs(p.y-5.22)*2.1));
        float stairs=exp(-abs(p.y+.24)*1.9)*(.29+2.6*exp(-abs(x-3.25)*1.65));
        float dial=exp(-1.3*length(vec2(x,p.y-10.83)));
        float warmth=columns+stairs+dial+ .62*exp(-abs(p.y-7.35)*2.);
        float lamps=exp(-1.6*length(vec2(x-3.81,p.y-2.37)))*smoothstep(.2,2.,p.z);
        float arch=exp(-3.2*abs(length(vec2(x,max(p.y-1.47,0.)))-1.4));
        float moon=smoothstep(5.,12.,p.y)*smoothstep(.3,2.,x);
        vec3 light=vec3(.32,.31,.43)+vec3(.15,.23,.51)*moon
          +vec3(1.,.56,.21)*(warmth+lamps*2.7+arch*.63);
        vec3 result=tint*mix(light,vec3(1.),smoothstep(.72,1.44,tint.r));
        gl_FragColor=vec4(result,1.);
        #include <colorspace_fragment>
      }`
  }));
  group.add(new THREE.Mesh(geom,material));

  // Batch translucent lamp pools separately so the opaque trim occludes them.
  const vertices:number[]=[], uv:number[]=[], colours:number[]=[];
  for(let i=0;i<halos.length;i+=6){
    const [x,y,z,w,h,power]=halos.slice(i,i+6);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      vertices.push(x+(u-.5)*w,y+(v-.5)*h,z);
      uv.push(u,v);
      colours.push(power,power,power);
    }
  }
  const sprites=keep(new THREE.BufferGeometry());
  sprites.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  sprites.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  sprites.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  const map=keep(new THREE.CanvasTexture(glow('#ffd982','rgba(255,132,22,.39)')));
  const wash=keep(new THREE.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending}));
  const lights=new THREE.Mesh(sprites,wash);
  lights.raycast=()=>undefined;
  group.add(lights);
}
