import * as T from "three";
import type { Materials } from "./materials";

type P = readonly [number,number,number];
export const MALIBU_TERRACE_PARTY = {
  cart: { x:-3.28, z:.60 },
  // Refined French rose wreath station on the curved terrace rail.
  heart: { angle:Math.PI*.8, cx:-1.2, cz:.5, railRadius:2.40 },
} as const;

export function buildMalibuTerraceParty(m:Materials):T.Group {
  const root=new T.Group();root.name="malibu_terrace_party";
  const gold=new T.MeshStandardMaterial({color:0xe2d5e1,roughness:.36,metalness:.16,emissive:0xf4edf5,emissiveIntensity:.07});
  const dustyRose=new T.MeshStandardMaterial({color:0xd88ca1,roughness:.82});
  const blushPetal=new T.MeshStandardMaterial({color:0xf2d1da,roughness:.84});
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
  prop(cart,new T.OctahedronGeometry(.014).scale(1,.81,1),dustyRose,[-.078,.499,.004]);
  for(const [x,z,mat] of [[.031,-.031,dustyRose],[.092,.029,blushPetal],[.135,-.027,m.mintLeaf]] as const){
    cyl(cart,x,.414,z,.026,.024,.007,m.windowTrim,7,true);
    cyl(cart,x,.432,z,.020,.020,.028,mat,7);
    cyl(cart,x,.432,z,.021,.021,.006,m.windowTrim,7,true);
  }
  // Lower shelf linen and two plates, below the view to the reading nook.
  box(cart,-.087,.178,.014,.106,.024,.108,blushPetal);
  box(cart,-.077,.194,.020,.071,.008,.091,m.windowTrim);
  cyl(cart,.082,.178,.009,.051,.049,.024,m.windowTrim,9,true);
  cyl(cart,.080,.192,.010,.054,.051,.010,m.windowTrim,9,true);

  // Refined champagne-gold & dusty-rose floral rail medallion (replaces bright neon heart).
  const {angle,cx,cz,railRadius}=MALIBU_TERRACE_PARTY.heart;
  const nx=Math.cos(angle),nz=Math.sin(angle);
  const wreath=new T.Group();wreath.name="malibu_terrace_heart_fixture";
  wreath.position.set(cx+nx*railRadius,.485,cz+nz*railRadius);
  wreath.rotation.y=Math.atan2(nx,nz);
  root.add(wreath);
  for(const y of [-.048,.066]) box(wreath,0,y,.016,.038,.020,.068,m.brassMatte);
  const ring=prop(wreath,new T.TorusGeometry(.112,.011,6,20),gold,[0,.01,.056],"malibu_terrace_floral_ring");
  ring.userData.skipVillaPicking=true;
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5;
    const rx=Math.cos(a)*.112, ry=.01+Math.sin(a)*.112;
    const leaf=prop(wreath,new T.SphereGeometry(.026,6,5).scale(1.25,.65,.55),i%2?m.leaf:m.mintLeaf,[rx,ry,.064]);
    leaf.rotation.z=a;
    leaf.userData.skipVillaPicking=true;
    if(i%2===0){
      const bloom=prop(wreath,new T.SphereGeometry(.022,7,5).scale(1,1,.62),i%4===0?dustyRose:blushPetal,[rx,ry,.074]);
      bloom.userData.skipVillaPicking=true;
    }
  }
  const fairyDot=prop(wreath,new T.SphereGeometry(.010,6,5),m.terraceLampSoft,[0,.122,.072],"malibu_neon_lamp_core");
  fairyDot.userData.skipVillaPicking=true;
  return root;
}
