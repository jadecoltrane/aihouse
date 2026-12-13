import * as T from "three";
import { archRingMesh, archShape, type Materials } from "./materials";
import { DRESSING_SALON } from "./firstFloorLayout";

type Point = [number,number,number];

export function buildDressingSalon(m:Materials){
  const materials:T.Material[]=[];
  const matte=(color:number,roughness=.83)=>{
    const mat=new T.MeshStandardMaterial({color,roughness});
    materials.push(mat);return mat;
  };
  const velvet=matte(0xfff1ec),pink=matte(0xd7abb0),straw=matte(0xd0ac71);
  const mirrorTint=matte(0xc2e3f1,.34);
  const shade=new T.MeshStandardMaterial({color:0xf7e3c8,emissive:0xffcd91,emissiveIntensity:.14,roughness:.91});
  shade.name="dressing_soft_lamp_shade";materials.push(shade);
  const ivory=m.windowTrim,fineGold=m.gold;
  function group(name:string,x:number,z:number,yaw=0){
    const out=new T.Group();out.name=name;out.position.set(x,0,z);out.rotation.y=yaw;return out;
  }
  function mesh(g:T.Group,geo:T.BufferGeometry,mat:T.Material,x=0,y=0,z=0,name=""){
    const out=new T.Mesh(geo,mat);
    out.name=name;out.position.set(x,y,z);out.castShadow=false;out.receiveShadow=true;g.add(out);return out;
  }
  const cone=(g:T.Group,rt:number,rb:number,h:number,mat:T.Material,x:number,y:number,z:number,n=8,open=false)=>
    mesh(g,new T.CylinderGeometry(rt,rb,h,n,1,open),mat,x,y,z);
  function rail(g:T.Group,a:Point,b:Point,at:number,bt:number,mat:T.Material,n=6){
    const ray=new T.Vector3(...b).sub(new T.Vector3(...a));
    const out=cone(g,bt,at,ray.length(),mat,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,n,true);
    out.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),ray.normalize());return out;
  }
  function rounded(g:T.Group,w:number,h:number,depth:number,r:number,mat:T.Material,x:number,y:number,z:number){
    const a=w/2,b=h/2,s=new T.Shape();
    s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);
    s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);
    s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
    return mesh(g,new T.ExtrudeGeometry(s,{depth,curveSegments:3,bevelEnabled:true,bevelSegments:1,bevelSize:.009,bevelThickness:.009}),mat,x,y,z);
  }
  const c=DRESSING_SALON.chaise;
  const chaise=group("dressing_tufted_chaise",c.x,c.z,c.yaw);
  // A shallow long seat and one raised scroll end keep the windows open.
  for(const x of [-.48,.48])for(const z of [-.164,.164]){
    rail(chaise,[x*1.055,.001,z*1.06],[x,.13,z],.019,.039,ivory,8);
    cone(chaise,.020,.019,.014,fineGold,x*1.053,.008,z*1.055,8);
  }
  const apron=rounded(chaise,1.19,.454,.065,.079,ivory,0,.114,0);apron.rotation.x=-Math.PI/2;
  const seat=rounded(chaise,1.14,.426,.112,.092,velvet,0,.178,-.003);seat.rotation.x=-Math.PI/2;
  // Wavy half-back and scroll bolster are actual silhouettes, not a planar decal.
  const back=new T.Shape();back.moveTo(-.535,.239);back.lineTo(.545,.239);
  back.quadraticCurveTo(.541,.365,.477,.418);back.quadraticCurveTo(.409,.476,.327,.441);
  back.quadraticCurveTo(.205,.362,.058,.355);back.quadraticCurveTo(-.105,.347,-.21,.363);
  back.quadraticCurveTo(-.397,.403,-.493,.336);back.quadraticCurveTo(-.532,.303,-.535,.239);
  mesh(chaise,new T.ExtrudeGeometry(back,{depth:.064,curveSegments:5,bevelEnabled:true,bevelSegments:1,bevelSize:.017,bevelThickness:.014}),velvet,0,0,-.232);
  const head=cone(chaise,.106,.106,.363,velvet,.436,.363,0,12);
  head.rotation.x=Math.PI/2;
  const pin=new T.SphereGeometry(1,5,4).scale(.015,.007,.015);
  for(const x of [-.437,-.285,-.132,.020,.172,.320])for(const z of [-.079,.067]){
    mesh(chaise,pin.clone(),ivory,x+(z>0?.034:0),.294,z,"dressing_tuft");
  }
  const pillow=rounded(chaise,.223,.215,.078,.043,pink,.273,.352,-.074);
  pillow.rotation.set(-.42,-.19,-.20);
  // Draped at the end, so the long cream upholstery remains visible.
  const blanket=rounded(chaise,.235,.415,.010,.022,pink,-.348,.299,.018);
  blanket.rotation.x=-1.48;
  const fall=rounded(chaise,.236,.119,.010,.022,pink,-.348,.247,.225);
  fall.rotation.x=-.18;

  const a=DRESSING_SALON.mirror;
  const mirror=group("dressing_arched_mirror",a.x,a.z,a.yaw);
  const w=.388,h=1.35,base=.037;
  mesh(mirror,new T.ExtrudeGeometry(archShape(w-.011,h-.006),{depth:.043,curveSegments:9,bevelEnabled:false}),ivory,0,base+h/2,-.023);
  mesh(mirror,new T.ShapeGeometry(archShape(w-.066,h-.063),11),mirrorTint,0,base+h/2,.021,"dressing_mirror_glass");
  const rim=archRingMesh(w,-h/2,h/2,w-.054,-h/2+.031,h/2-.029,.030,ivory,10);
  rim.position.set(0,base+h/2,.015);mirror.add(rim);
  const pinstripe=archRingMesh(w-.048,-h/2+.024,h/2-.022,w-.064,-h/2+.035,h/2-.035,.007,fineGold,10);
  pinstripe.position.set(0,base+h/2,.037);mirror.add(pinstripe);
  for(const x of [-.12,.12])rail(mirror,[x,.004,-.082],[x,.158,-.026],.013,.016,ivory);
  for(const x of [-.129,.129])cone(mirror,.026,.030,.019,ivory,x,.012,.019,8);
  rail(mirror,[0,.009,-.125],[0,.37,-.026],.016,.013,ivory);
  // An opaque hand-batched gleam implies polished glass without a realtime reflection pass.
  const gleam=new T.BufferGeometry();
  gleam.setAttribute("position",new T.Float32BufferAttribute([-.132,.66,.022,.113,1.02,.022,.113,.934,.022,-.132,.66,.022,.113,.934,.022,-.132,.574,.022],3));
  gleam.computeVertexNormals();
  // Flip winding to keep the pale window-reflection hint front-facing.
  gleam.setAttribute("uv",new T.Float32BufferAttribute([0,0,1,1,1,.8,0,0,1,.8,0,.2],2));
  gleam.setIndex([0,2,1,3,5,4]);gleam.computeVertexNormals();
  mesh(mirror,gleam,ivory);

  const r=DRESSING_SALON.rack;
  const rack=group("dressing_hat_rack",r.x,r.z,r.yaw);
  cone(rack,.104,.121,.026,ivory,0,.013,0,12);
  cone(rack,.086,.103,.022,ivory,0,.037,0,12);
  cone(rack,.017,.025,1.09,ivory,0,.572,0,9);
  cone(rack,.028,.018,.038,ivory,0,1.123,0,8);
  for(const s of [-1,1]) {
    rail(rack,[0,.956,0],[s*.075,.993,.008],.012,.009,ivory);
    rail(rack,[s*.075,.993,.008],[s*.080,1.049,.013],.009,.008,ivory);
  }
  const hat=new T.Group();hat.position.set(-.079,1.038,.023);hat.rotation.set(.83,.18,.24);rack.add(hat);
  cone(hat,.109,.104,.016,straw,0,.014,0,14);
  cone(hat,.057,.061,.067,straw,0,.049,0,12);
  cone(hat,.061,.063,.014,pink,0,.030,0,12);
  rounded(rack,.119,.115,.049,.019,pink,.079,.871,.018);
  rail(rack,[.045,.918,.041],[.055,.982,.027],.008,.007,pink);
  rail(rack,[.055,.982,.027],[.100,.982,.027],.007,.007,pink);
  rail(rack,[.100,.982,.027],[.115,.918,.041],.007,.008,pink);
  cone(rack,.011,.011,.01,fineGold,.078,.862,.071,6).rotateX(Math.PI/2);

  const l=DRESSING_SALON.lamp, lamp=group("dressing_warm_floor_lamp",l.x,l.z);
  cone(lamp,.072,.106,.027,ivory,0,.0135,0,12);
  cone(lamp,.054,.065,.018,fineGold,0,.028,0,12);
  cone(lamp,.012,.016,.873,ivory,0,.475,0,8,true);
  cone(lamp,.023,.023,.028,fineGold,0,.908,0,8);
  const lampCloth=new T.CylinderGeometry(.060,.108,.188,20,1,true);
  const v=lampCloth.getAttribute("position");
  for(let i=0;i<v.count;i++)if((i%21)%2===1)v.setXYZ(i,v.getX(i)*.91,v.getY(i),v.getZ(i)*.91);
  lampCloth.computeVertexNormals();
  mesh(lamp,lampCloth,shade,0,1.003,0,"dressing_lamp_shade");
  cone(lamp,.062,.061,.012,ivory,0,1.098,0,14);
  return {objects:[chaise,mirror,rack,lamp],mirror,rack,lamp,materials};
}
