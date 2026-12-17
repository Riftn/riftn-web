import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Cross sections are in metres, from the hem to the collar.
type Ring = [number, number, number, number?];
function cut(rings: Ring[]) {
  const pos:number[] = [], indices:number[] = [];
  const count = 32;
  rings.forEach(([height, width, depth, offset=0], row) => {
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count;
      pos.push(width*Math.sin(a), height, offset+depth*Math.cos(a));
      const n=row*count+i, next=row*count+(i+1)%count;
      if(row) indices.push(n-count,next-count,n, n,next-count,next);
    }
  });
  const result = new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  result.setIndex(indices);
  result.computeVertexNormals();
  return result;
}

export function colleague(index:number, accent:number) {
  const root=new T.Group(), head=new T.Group(), body=new T.Group();
  root.add(body);body.add(head);
  const cloth=new T.MeshStandardMaterial({color:[0x272a30,0x597384,0x374451,0x743c30,0x454954][index],roughness:.8});
  const collar=new T.MeshStandardMaterial({color:0x10151d,roughness:.7});
  const edge=new T.MeshStandardMaterial({color:0x555962,roughness:.42,metalness:.4});
  const shell=new T.MeshStandardMaterial({color:0x24262c,metalness:.76,roughness:.14,envMapIntensity:3.1});
  const metal=new T.MeshStandardMaterial({color:0xd9aa73,metalness:.62,roughness:.24});
  const light=new T.MeshBasicMaterial({color:accent});
  const groups = new Map<T.Group,Map<T.Material,T.BufferGeometry[]>>();
  function add(parent:T.Group,mat:T.Material,geo:T.BufferGeometry){
    if(!groups.has(parent))groups.set(parent,new Map());
    const batch=groups.get(parent)!;
    if(!batch.has(mat))batch.set(mat,[]);
    const flat=geo.index?geo.toNonIndexed():geo;
    if(flat!==geo)geo.dispose();
    flat.deleteAttribute('uv');
    batch.get(mat)!.push(flat);
  }
  function link(parent:T.Group,mat:T.Material,from:number[],to:number[],a:number,b:number) {
    const start=new T.Vector3().fromArray(from), end=new T.Vector3().fromArray(to);
    const dir=end.clone().sub(start);
    const geom=new T.CylinderGeometry(b,a,dir.length(),16);
    geom.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    geom.translate(...start.lerp(end,.5).toArray());
    add(parent,mat,geom);
  }
  function patch(mat:T.Material,points:number[][]){
    const geometry=new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3().fromArray(p)));
    geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
    mat.side=T.DoubleSide;add(body,mat,geometry);
  }
  add(body,cloth,cut([[.78,.197,.133],[.83,.21,.139],[1.06,.179,.121],[1.22,.19,.128],[1.36,.233,.145],[1.43,.235,.127],[1.47,.205,.104],[1.505,.1,.085],[1.51,0,0]]));
  add(body,collar,cut([[1.43,.11,.103],[1.52,.093,.092],[1.57,.087,.085],[1.58,0,0]]));
  patch(collar,[[-.093,1.485,.11],[.093,1.485,.11],[.019,1.155,.145],[-.019,1.155,.145]]);
  for(const s of [-1,1]){
    patch(cloth,[[.092*s,1.487,.11],[.166*s,1.42,.118],[.117*s,1.36,.148],[.004*s,1.126,.148]]);
    patch(cloth,[[.127*s,1.376,.151],[.156*s,1.357,.141],[.009*s,1.087,.15],[.004*s,1.126,.151]]);
    link(body,edge,[.089*s,1.483,.114],[.004*s,1.13,.15],.002,.002);
    link(body,cloth,[s*.194,1.395,0],[s*.279,1.118,.038],.09,.064);
    add(body,cloth,new T.SphereGeometry(.09,16,12).scale(1,.95,1.17).translate(.195*s,1.395,0));
    const arm=new T.Group();
    arm.position.set(s*.279,1.118,.038);body.add(arm);
    add(arm,cloth,new T.SphereGeometry(.064,14,10));
    link(arm,cloth,[0,0,0],[-.083*s,-.133,.214],.066,.046);
    link(arm,collar,[-.083*s,-.133,.214],[-.091*s,-.144,.235],.047,.042);
    if(s<0)link(arm,metal,[-.087*s,-.139,.224],[-.091*s,-.144,.235],.046,.046);
    add(arm,shell,new T.SphereGeometry(.05,16,12).scale(.95,.49,1.3).translate(-.105*s,-.159,.27));
    for(let f=0;f<4;f++){
      const x=-.105*s+(f-1.5)*.021;
      link(arm,shell,[x,-.158,.3],[x,-.179,.367-Math.abs(f-1)*.008],.011,.008);
    }
    link(arm,shell,[-.134*s,-.159,.265],[-.175*s,-.174,.319],.017,.012);
    link(root,collar,[s*.115,.065,0],[s*.113,.845,0],.075,.104);
    add(root,shell,new T.SphereGeometry(.1,16,10).scale(.85,.65,1.52).translate(.113*s,.06,.05));
  }
  for(const y of [1.01,1.095])add(body,edge,new T.SphereGeometry(.009,8,6).translate(.01,y,.139));
  link(body,metal,[.126,1.314,.13],[.179,1.318,.107],.004,.004);
  add(body,light,new T.BoxGeometry(.012,.036,.008).rotateZ(-.45).translate(.118,1.368,.156));
  head.position.set(0,1.693,.006);
  add(head,shell,cut([[-.144,.022,.038,.045],[-.137,.052,.059,.042],[-.105,.075,.084,.026],[-.053,.092,.099,.016],[.012,.104,.111,.007],[.069,.103,.112],[.098,.097,.106],[.122,.084,.094],[.142,.066,.074],[.156,.042,.049],[.164,0,0]]));
  if(index===3 || index===2){
    add(head,collar,new T.TorusGeometry(.138,.013,8,28,Math.PI).translate(0,.034,0));
    for(const s of [-1,1]){
      link(head,collar,[.095*s,0,0],[.143*s,0,0],.064,.061);
      link(head,light,[.142*s,0,0],[.146*s,0,0],.052,.052);
      link(head,edge,[.146*s,0,0],[.152*s,0,0],.045,.042);
    }
  }
  if(index===4)link(body,metal,[0,1.19,.15],[0,1.416,.154],.015,.023);
  const arms=body.children.filter(child=>child!==head);
  for(const [parent,batch] of groups)for(const [mat,parts] of batch){
    parent.add(new T.Mesh(mergeGeometries(parts),mat));
    parts.forEach(p=>p.dispose());
  }
  root.scale.set(index===0?1.09:.96,index===0?1.03:.99,1);
  return {root,head,body,arms};
}
