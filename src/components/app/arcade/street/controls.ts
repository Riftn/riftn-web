import * as THREE from 'three';

type Keep = <T extends { dispose: () => void }>(resource: T) => T;

/** One indexed mesh shared by all the machines. Each turned part has a
 * different finish, but the glass, chrome and rubber share one draw call. */
export function controls(keep: Keep, height: number, small: boolean) {
  const positions: number[] = [], normals: number[] = [], tones: number[] = [], indices: number[] = [];
  const rubber = 0, chrome = 1, lacquer = 2, led = 3, graphite = 4;
  const add = (part: THREE.BufferGeometry, tint: number, finish: number) => {
    const colour = new THREE.Color(tint), offset = positions.length / 3;
    const p = part.getAttribute('position'), n = part.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      tones.push(colour.r, colour.g, colour.b, finish);
    }
    if (part.index) for (let i = 0; i < part.index.count; i++) indices.push(offset + part.index.getX(i));
    part.dispose();
  };
  const slope = .345, round = small ? 20 : 48;
  const mount = (x: number, z: number) => {
    const y = height - (z - .6) * Math.tan(slope);
    return (profile: [number, number][], colour: number, finish: number) => {
      const mesh = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), round);
      add(mesh.rotateX(slope).translate(x, y, z), colour, finish);
    };
  };
  add(new THREE.BoxGeometry(10.49, .19, 2.12).rotateX(slope).translate(0, height - .1, .6), 0x242336, graphite);
  const stick = mount(-3.04, .69);
  stick([[.78,-.03],[.78,.02],[.72,.09],[.56,.105],[.15,.1]], 0x0e0e16, rubber);
  stick([[.765,.023],[.765,.045],[.735,.072],[.725,.07]], 0xffd69a, chrome);
  stick([[.55,.1],[.51,.145],[.41,.15],[.4,.175],[.35,.206],[.23,.215],[.2,.26],[.12,.26]], 0x171424, rubber);
  add(new THREE.CylinderGeometry(.118, .125, .94, round).translate(-3.04, height + .6, .76), 0xe7ebff, chrome);
  add(new THREE.CylinderGeometry(.185, .16, .12, round).translate(-3.04, height + .9, .76), 0x241322, chrome);
  add(new THREE.SphereGeometry(.485, round, small ? 12 : 28).translate(-3.04, height + 1.36, .76), 0xef0020, lacquer);
  [0xffae00, 0x007aff, 0xff1436].forEach((colour, i) => {
    const press = mount(.62 + i * 1.46, .97 - .16 * i);
    press([[.63,-.04],[.63,.02],[.596,.082],[.55,.1],[.3,.09]], 0x090914, rubber);
    press([[.605,.06],[.603,.095],[.565,.124],[.52,.118]], 0xe3dae2, chrome);
    press([[.578,.116],[.573,.144],[.546,.167],[.48,.168]], colour, led);
    press([[.51,.16],[.502,.19],[.488,.196],[.438,.177]], 0x100b1b, rubber);
    press([[.462,.168],[.461,.24],[.451,.27],[.421,.298],[.39,.306],[.33,.304],[.2,.284],[0,.279]], colour, lacquer);
  });
  const geometry = keep(new THREE.BufferGeometry());
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('finish', new THREE.Float32BufferAttribute(tones, 4));
  const material = keep(new THREE.ShaderMaterial({
    vertexShader: `
      attribute vec4 finish;
      varying vec4 paint;
      varying vec3 n, v, local;
      void main(){
        paint=finish; local=position; n=normalMatrix*normal;
        vec4 pos=modelViewMatrix*vec4(position,1.);
        v=-pos.xyz; gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader: `
      varying vec4 paint;
      varying vec3 n, v, local;
      float lobe(vec3 r, vec3 source, float power){
        return pow(max(dot(r, normalize(source)),0.),power);
      }
      void main(){
        vec3 N=normalize(n), V=normalize(v), R=reflect(-V,N);
        float fresnel=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float strip=1.35*exp(-155.*(R.y-.55)*(R.y-.55))*smoothstep(-.4,.7,-R.x)
                    +.8*exp(-220.*(R.x+.71)*(R.x+.71))*smoothstep(-.2,.6,R.y);
        float shine=lobe(R,vec3(-.6,.8,.42),64.)*1.7+lobe(R,vec3(.85,.25,.25),120.);
        float sky=.5+.5*N.y;
        vec3 rgb=paint.rgb*(.18+sky*.85);
        if(paint.a<.5) rgb+=.04*fresnel+.055*strip;
        else if(paint.a<1.5){
          float bar=pow(.5+.5*sin(17.*R.x+2.*R.y),5.);
          rgb=paint.rgb*(.035+.75*bar+.42*fresnel+strip)+shine;
        }else if(paint.a<2.5){
          rgb=paint.rgb*(.23+sky*sky+.62*pow(max(0.,-N.y),4.));
          rgb+=vec3(.92,.97,1.)*(shine+.23*strip+.3*fresnel);
        }else if(paint.a<3.5) rgb=paint.rgb*1.85+vec3(.16);
        else{
          float x=local.x;
          rgb*=.52+.65*smoothstep(.15,1.4,local.z);
          rgb+=vec3(.19,.012,.018)*exp(-2.*length(local.xz-vec2(-3.04,.69)));
          rgb+=vec3(.45,.17,.01)*exp(-2.2*length(local.xz-vec2(.62,.97)));
          rgb+=vec3(.01,.12,.48)*exp(-2.2*length(local.xz-vec2(2.08,.81)));
          rgb+=vec3(.48,.01,.04)*exp(-2.2*length(local.xz-vec2(3.54,.65)));
          rgb+=.035*pow(max(0.,sin(1.7*x)),3.);
        }
        gl_FragColor=vec4(mix(rgb,vec3(.003,.0037,.0095),smoothstep(22.,78.,v.z)),1.);
        #include <colorspace_fragment>
      }`,
  }));
  return () => new THREE.Mesh(geometry, material);
}
