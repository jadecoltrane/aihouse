import * as T from "three";
import type { Materials } from "./materials";

type P = readonly [number,number,number];
export const MALIBU_TERRACE_PARTY = {
  cart: { x:-3.256, z:.612 },
  // Exact historic quarter-circle rail station, not a hanging asset floating in space.
  heart: { angle:Math.PI*.8, cx:-1.2, cz:.5, railRadius:2.40 },
} as const;

export function buildMalibuTerraceParty(m:Materials):T.Group {
  const root=new T.Group();root.name="malibu_terrace_party";
  const gold=new T.MeshStandardMaterial({color:0xe6bd53,roughness:.32,metalness:.35});
  const pinkJacket=new T.MeshStandardMaterial({color:0xf4519c,roughness:.75});
  const cart=new T.Group();cart.name="malibu_gold_pastry_trolley";
  cart.position.set(MALIBU_TERRACE_PARTY.cart.x,0,MALIBU_TERRACE_PARTY.cart.z);
  root.add(cart);
  function prop(g:T.Group,geo:T.BufferGeometry,mat:T.Material,p:P=[0,0,0],name=""){
    const mesh=new T.Mesh(geo,mat);mesh.name=name;mesh.position.set(...p);
    mesh.castShadow=false;mesh.receiveShadow=false;
    g.add(mesh);return mesh;
  }
  const box=(g:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,name="")=>
    prop(g,new T.BoxGeometry(w,h,d),mat,[x,y,z],name);
  const cyl=(g:T.Group,x:number,y:number,z:number,top:number,bottom:number,h:number,mat:T.Material,n=8,open=false)=>
    prop(g,new T.CylinderGeometry(top,bottom,h,n,1,open),mat,[x,y,z]);
  function bar(g:T.Group,p:P,q:P,rr:number,mat:T.Material,sides=5){
    const a=new T.Vector3(...p),b=new T.Vector3(...q).sub(a);
    const o=prop(g,new T.CylinderGeometry(rr,rr,b.length(),sides,1,true),mat);
    o.position.copy(a).addScaledVector(b,.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.normalize());
    return o;
  }

  // Brass banded, cream-lined trays on four actual castors.
  for(const x of [-.158,.158])for(const z of [-.070,.070]){
    bar(cart,[x,.052,z],[x,.426,z],.0106,gold);
    const tire=cyl(cart,x,.031,z,.031,.031,.015,m.walnut,7,true);
    tire.rotation.x=Math.PI/2;
    const hub=prop(cart,new T.CircleGeometry(.025,7),gold,[x,.031,z+Math.sign(z)*.0077]);
    hub.rotation.y=z<0?Math.PI:0;
  }
  for(const y of [.157,.402]){
    box(cart,0,y-.004,0,.384,.021,.176,gold);
    box(cart,0,y+.007,0,.356,.007,.149,m.windowTrim,y>.3?"malibu_pastry_tray_top":"malibu_pastry_tray_lower");
  }
  for(const z of [-.071,.071])bar(cart,[.158,.424,z],[.222,.476,z],.0105,gold);
  bar(cart,[.222,.476,-.072],[.222,.476,.072],.013,gold);
  // Small cake and pastel macarons: plates sit on the actual top tray.
  cyl(cart,-.079,.418,.005,.061,.056,.014,m.windowTrim,8,true);
  cyl(cart,-.079,.450,.005,.044,.049,.061,m.shutterPink,9);
  cyl(cart,-.079,.485,.005,.047,.047,.010,m.windowTrim,9);
  prop(cart,new T.OctahedronGeometry(.014).scale(1,.81,1),m.pinkDoor,[-.078,.499,.004]);
  for(const [x,z,mat] of [[.031,-.031,m.pinkDoor],[.092,.029,m.shutterPink],[.135,-.027,m.mintLeaf]] as const){
    cyl(cart,x,.414,z,.026,.024,.007,m.windowTrim,7,true);
    cyl(cart,x,.432,z,.020,.020,.028,mat,7);
    cyl(cart,x,.432,z,.021,.021,.006,m.windowTrim,7,true);
  }
  // Lower shelf linen and two plates, below the view to the reading nook.
  box(cart,-.087,.178,.014,.106,.024,.108,m.pinkDoor);
  box(cart,-.077,.194,.020,.071,.008,.091,m.shutterPink);
  cyl(cart,.082,.178,.009,.051,.049,.024,m.windowTrim,9,true);
  cyl(cart,.080,.192,.010,.054,.051,.010,m.windowTrim,9,true);

  const {angle,cx,cz,railRadius}=MALIBU_TERRACE_PARTY.heart;
  const nx=Math.cos(angle),nz=Math.sin(angle);
  const heart=new T.Group();heart.name="malibu_terrace_heart_fixture";
  heart.position.set(cx+nx*railRadius,.482,cz+nz*railRadius);
  heart.rotation.y=Math.atan2(nx,nz);
  root.add(heart);
  // Mounted across the rail, with the tube just outside the guard's face.
  for(const y of [-.052,.070]){
    box(heart,0,y,.018,.042,.024,.081,m.brassMatte);
  }
  bar(heart,[0,-.092,.052],[0,.106,.052],.0062,m.brassMatte,4);
  const outline:T.Vector3[]=[];
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,s=Math.sin(a);
    const x=16*s*s*s*.0096;
    const y=(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a)+2.3)*.0087;
    outline.push(new T.Vector3(x,y,.067));
  }
  const tubeCurve=new T.CatmullRomCurve3(outline,true,"centripetal");
  const jacket=prop(heart,new T.TubeGeometry(tubeCurve,24,.0155,4,true),pinkJacket,[0,0,0],"malibu_pink_neon_heart");
  // A tiny warm glass core sits on the front of the saturated pink diffuser;
  // it uses the same lamp pixels/material bucket as the terrace reading lamp.
  const core=prop(heart,new T.TubeGeometry(tubeCurve,24,.0048,3,true),m.lampWarm,[0,0,.014],"malibu_neon_lamp_core");
  jacket.userData.skipVillaPicking=core.userData.skipVillaPicking=true;
  return root;
}
