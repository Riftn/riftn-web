// Crownfall's pieces share a stepped plinth and two contrasting metal inlays.
function createCourt(table, grid) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ alpha:true, antialias:true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-4.5,4.5,4.5/1.14,-4.5/1.14,.1,50);
  const key = new T.DirectionalLight(0xffe3bc,3.1);
  key.position.set(-4,9,4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7});
  key.shadow.normalBias = .018;
  const rim = new T.DirectionalLight(0x76cfff,4);
  rim.position.set(4,3,-5);
  scene.add(key,rim,new T.HemisphereLight(0xfff4ec,0x6d92bc,1.7));
  function metal(color, shine=.32, glow=0) {
    return new T.MeshStandardMaterial({color,metalness:shine,roughness:.27,emissive:glow});
  }
  const brass = metal(0xe59c46,.48), stone = metal(0x101d31);
  const white = metal(0xffecd2,.12), black = metal(0x2f4d7c,.34);
  const ice = metal(0x69e5ff,.35,0x135c80), fire = metal(0xffb641,.4,0xb54509);
  function mesh(parent,geo,mat,x,y,z) {
    const m = new T.Mesh(geo,mat);
    m.position.set(x,y,z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function box(parent,mat,w,h,d,x,y,z) {
    return mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z);
  }
  box(scene,stone,8.54,.24,8.54,0,-.21,0);
  box(scene,brass,8.46,.035,8.46,0,-.105,0);
  box(scene,stone,8.39,.06,8.39,0,-.065,0);
  box(scene,brass,8.09,.018,8.09,0,-.03,0);
  for (const x of [-4.14,4.14]) for (const z of [-4.14,4.14])
    box(scene,brass,.19,.08,.19,x,0,z).rotation.y = Math.PI/4;

  function carve(kind, pale) {
    const g = new T.Group();
    const body = pale ? white : black, trim = pale ? brass : ice;
    const jewel = pale ? fire : ice;
    function lathe(mat,...profile) {
      mesh(g,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),32),mat,0,0,0);
    }
    function ring(y,r,t=.026) {
      mesh(g,new T.TorusGeometry(r,t,8,32),trim,0,y,0).rotation.x = Math.PI/2;
    }
    function gem(y,r,mat=jewel) {
      mesh(g,new T.OctahedronGeometry(r),mat,0,y,0);
    }
    lathe(body,[0,0],[.34,0],[.38,.05],[.36,.12],[.28,.18],[.28,.22],[.21,.26],[0,.26]);
    ring(.09,.365); ring(.218,.273,.019);
    if (kind==='n') {
      const s = new T.Shape();
      s.moveTo(-.29,.24);
      s.bezierCurveTo(-.33,.76,-.2,.98,.1,1.03);
      for(const [x,y] of [[.23,1.16],[.22,.96],[.43,.64],[.32,.53],[.1,.63],[.15,.44],[.27,.24]]) s.lineTo(x,y);
      s.closePath();
      mesh(g,new T.ExtrudeGeometry(s,{depth:.21,bevelSize:.036,bevelThickness:.036,bevelSegments:3}),body,0,0,-.105);
      for(const z of [-.15,.15]) mesh(g,new T.SphereGeometry(.043,12,8),jewel,.15,.86,z);
      for(let i=0;i<5;i++) box(g,trim,.13,.13,.19,-.11-.18*Math.sin(i*.36),.98-i*.108,0).rotation.z=.5;
      g.rotation.y=pale ? .44:Math.PI+.44;
      return g;
    }
    const h = {p:.46,r:.62,b:.68,q:.73,k:.83}[kind];
    lathe(body,[.23,.23],[.16,.32],[.115,h-.08],[.24,h],[.21,h+.055],[0,h+.055]);
    ring(h,.227);
    if(kind==='p') {
      mesh(g,new T.SphereGeometry(.211,24,16),body,0,h+.2,0);
      ring(h+.2,.21,.014);
    } else if(kind==='r') {
      lathe(body,[.22,h],[.31,h+.08],[.31,h+.2],[0,h+.2]);
      ring(h+.13,.31);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        box(g,body,.16,.17,.14,.24*Math.sin(a),h+.26,.24*Math.cos(a)).rotation.y=a;
      }
    } else if(kind==='b') {
      lathe(body,[.12,h],[.234,h+.18],[.2,h+.3],[0,h+.58]);
      gem(h+.56,.075);
      mesh(g,new T.TorusGeometry(.216,.023,8,32),trim,0,h+.235,0).rotation.x=1.05;
    } else if(kind==='q') {
      lathe(body,[.13,h],[.26,h+.23],[0,h+.23]);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        const spike=mesh(g,new T.ConeGeometry(.088,.34,5),trim,.242*Math.sin(a),h+.31,.242*Math.cos(a));
        spike.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(Math.sin(a)*.45,1,Math.cos(a)*.45).normalize());
      }
      gem(h+.4,.15);
    } else {
      lathe(body,[.14,h],[.27,h+.14],[.18,h+.25],[0,h+.25]);
      ring(h+.16,.26);
      box(g,trim,.11,.43,.11,0,h+.435,0);
      box(g,trim,.36,.11,.11,0,h+.49,0);
      gem(h+.49,.094);
    }
    return g;
  }
  const models={}, tiles=[], army=new T.Group();
  scene.add(army);
  for(const side of ['w','b']) for(const kind of 'prnbqk') models[side+kind]=carve(kind,side==='w');
  for(let i=0;i<64;i++){
    const color=(i+Math.floor(i/8))%2 ? 0x24394b : 0x958678;
    tiles.push(box(scene,metal(color,.16),.991,.08,.991,i%8-3.5,-.04,Math.floor(i/8)-3.5));
  }
  table.append(renderer.domElement);
  let frame;
  function draw(){renderer.render(scene,camera)}
  let angled=false;
  // The tap grid is laid over the drawn squares, so both follow the board's
  // shape: a tall phone looks from higher up, which gives bigger squares.
  function frameUp(){
    const ratio=table.clientWidth/table.clientHeight||1.1;
    const tilt=angled ? .73 : ratio<1.06 ? .93 : .86;
    camera.top=4.5/ratio;
    camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    camera.position.set(0,tilt*15,Math.sqrt(1-tilt*tilt)*15);
    camera.lookAt(0,0,0);
    grid.style.inset=((1-8*tilt*ratio/9)*50)+'% 5.55556%';
  }
  new ResizeObserver(()=>{
    renderer.setSize(table.clientWidth,table.clientHeight,false);
    frameUp();
    draw();
  }).observe(table);
  return (cells,angle,move)=>{
    cancelAnimationFrame(frame);
    angled=angle;
    frameUp();
    army.clear();
    let mover;
    cells.forEach(({piece,selected,last,danger},i)=>{
      const tile=tiles[i];
      tile.material.emissive.setHex(danger?0xbc1508:selected?0x087769:last?0x704112:0);
      if(!piece)return;
      const model=models[piece.color+piece.type].clone();
      model.position.set(tile.position.x,selected ? .13:0,tile.position.z);
      model.scale.y=angle ? .87:1;
      army.add(model);
      if(move && i===move.to)mover=model;
    });
    if(!mover || matchMedia('(prefers-reduced-motion: reduce)').matches)return draw();
    const start=performance.now();
    function animate(now){
      const t=Math.min(1,Math.max(0,(now-start)/285));
      mover.position.lerpVectors(tiles[move.from].position,tiles[move.to].position,t*t*(3-2*t));
      mover.position.y=Math.sin(Math.PI*t)*.43;
      draw();
      if(t<1)frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  };
}
