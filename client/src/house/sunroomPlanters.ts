import * as T from "three";

type Pt=[number,number,number];
const cream=0xfff8eb, shell=0xf3dcbe, gold=0xf0d9e3, brass=0xd8c2cc;
const wicker=0xf6d7a2, weave=0xe3bc88, soil=0x866247, sage=0x88b565, leaf=0x477e59;
const blush=0xf2ccd7, rose=0xd8839c, blue=0x96cfc9;
const tau=2*Math.PI;

/** An open étagère against the 0.45-high dado and small clusters inside
 * the glass arc. Coordinates relative to the first floor, not the garden. */
export function sunroomPlanters(materials:T.Material[]){
  const group=new T.Group();group.name="sunroom_planters";
  const buckets=new Map<number,number[]>();
  function tri(k:number,a:Pt,b:Pt,c:Pt){
    let p=buckets.get(k);
    if(!p){p=[];buckets.set(k,p);}
    p.push(...a,...b,...c);
  }
  function solid(k:number,g:T.BufferGeometry){
    const pos=g.getAttribute("position"),idx=g.index;
    const at=(i:number):Pt=>{const n=idx?.getX(i)??i;return [pos.getX(n),pos.getY(n),pos.getZ(n)];};
    for(let i=0;i<(idx?.count??pos.count);i+=3)tri(k,at(i),at(i+1),at(i+2));
    g.dispose();
  }
  const box=(k:number,x:number,y:number,z:number,w:number,h:number,d:number)=>
    solid(k,new T.BoxGeometry(w,h,d).translate(x,y,z));
  function rod(k:number,a:Pt,b:Pt,r:number,tip=r){
    const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A);
    const g=new T.CylinderGeometry(tip,r,v.length(),5,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    solid(k,g.translate(...A.lerp(B,.5).toArray()));
  }
  // Turned profiles; recessed ribs on porcelain, alternating stitches on cane.
  function lathe(x:number,y:number,z:number,n:number,profile:[number,number,number,number?][],cap:number){
    let prev:Pt[]=[];
    for(const [h,r,k,alt] of profile){
      const ring:Pt[]=Array.from({length:n},(_,i)=>[x+r*Math.cos(tau*i/n),y+h,z+r*Math.sin(tau*i/n)]);
      ring.forEach((p,i)=>{
        const j=(i+1)%n;
        if(prev.length){
          tri(k,prev[i]!,p,ring[j]!);
          tri(alt??k,prev[i]!,ring[j]!,prev[j]!);
        }
      });prev=ring;
    }
    prev.forEach((p,i)=>tri(cap,[x,p[1],z],prev[(i+1)%n]!,p));
  }

  function pot(x:number,y:number,z:number,r:number,h:number,basket:boolean,kind:"pink"|"white"|"rose"|"green",far=false){
    lathe(x,y,z,r>.10?14:9,basket?[
      [0,r*.77,weave],[h*.34,r*.94,wicker,weave],[h*.6,r*.98,weave,wicker],
      [h*.84,r*.92,wicker,weave],[h*.88,r,weave],[h,r,wicker],[h,.84*r,weave],[h*.93,.83*r,weave],
    ]:[
      [0,r*.73,cream],[h*.12,r*.77,shell],[h*.19,r*.64,cream],
      [h*.77,r*.94,cream,shell],[h*.82,r,gold],[h,r,cream],[h,.84*r,cream],[h*.93,.83*r,shell],
    ],soil);
    const root:Pt=[x,y+h*.926,z];
    for(let j=0;j<(far?7:12);j++){
      const a=j*2.40+x,b=j%3===0?1.24*r:r*(.84+.49*Math.sin(j*1.7)),height=r*(kind==="green"?2.55:1.19);
      const point=(s:number,rise:number,off=0):Pt=>[x+Math.cos(a)*s-Math.sin(a)*off,y+h+rise,z+Math.sin(a)*s+Math.cos(a)*off];
      const high=j%3===0?r*.32:height*(.6+.38*Math.cos(j*3.71));
      const w=j%3===0?.32:.24;
      const tip=point(b,high),left=point(b*.54,high*.68,r*w),right=point(b*.54,high*.68,-r*w);
      tri(leaf,root,left,tip);tri(sage,root,tip,right);
      tri(leaf,tip,left,root);tri(leaf,right,tip,root);
    }
    if(kind==="green")return;
    const pink=kind==="pink",single=kind==="rose";
    for(let j=0;j<(single||far?4:5);j++){
      const a=j*2.4+x,d=j?r*.79:0;
      const center:Pt=[x+d*Math.cos(a),y+h+r*(j?1.05+.18*Math.sin(j):1.5),z+d*Math.sin(a)];
      rod(leaf,root,center,r*.043);
      // Folded rose cups, or several small, offset florets per hydrangea head.
      for(let f=0;f<(single?1:far?3:6);f++){
        const u=a+f*tau/5,offset=f?r*.30:0;
        const p:Pt=[center[0]+Math.cos(u)*offset,center[1]+(f?-.07:.16)*r,center[2]+Math.sin(u)*offset];
        const R=r*(single?.48:.29),n=single?10:5;
        const edge=(i:number):Pt=>{
          const t=u+i*tau/n,w=single&&i%2===0?.76*R:R;
          return [p[0]+Math.cos(t)*w,p[1]+R*(i%2?.49:.16),p[2]+Math.sin(t)*w];
        };
        const top:Pt=[p[0],p[1]+R*(single?.12:.87),p[2]],bottom:Pt=[p[0],p[1]-R*.67,p[2]];
        for(let i=0;i<n;i++){
          const b=edge(i),c=edge((i+1)%n);
          tri(single?(i%2?blush:rose):pink?blush:cream,top,c,b);
          tri(single?rose:pink?0xe3a8b9:shell,bottom,b,c);
        }
      }
    }
  }

  // Keep central sunroom-to-dining walkway clear; hug outer curved glass and north dado.
  pot(-3.26,0,.98,.14,.30,false,"pink");
  pot(-3.16,0,1.44,.106,.19,false,"white",true);
  pot(-2.06,0,2.54,.112,.162,false,"pink",true);
  // Lower outer pair stays inside the existing curved planter band.
  pot(-3.68,-.200,1.61,.102,.185,false,"white",true);
  pot(-2.56,-.200,2.89,.110,.205,false,"pink",true);
  // Slim tiered shelf tucked right against the north dado so characters walk smoothly past.
  for(const x of [-2.92,-2.28]){
    box(cream,x,.275,.585,.032,.55,.032);
    box(cream,x,.142,.855,.032,.284,.032);
    rod(cream,[x,.525,.585],[x,.264,.855],.016);
    solid(gold,new T.IcosahedronGeometry(.025).translate(x,.562,.585));
  }
  for(const [y,z] of [[.505,.655],[.255,.815]] as const){
    box(cream,-2.60,y-.018,z,.72,.034,.195);
    box(gold,-2.60,y-.024,z+.098,.71,.008,.004);
  }
  pot(-2.83,.505,.660,.082,.132,false,"rose");
  pot(-2.36,.505,.660,.078,.116,true,"green");
  pot(-2.47,.255,.812,.070,.104,false,"pink");
  // A sea-glass jar with a pale glint, rendered in the same opaque batch.
  lathe(-2.59,.505,.660,10,[[0,.048,blue],[.124,.064,blue],[.152,.035,0xb6e0da],[.178,.035,blue],[.192,.044,gold]],gold);
  box(cream,-2.60,.590,.715,.011,.054,.006);
  // Brass watering can, tapered spout, flared rose and an arched handle.
  lathe(-2.74,.255,.815,10,[[0,.058,brass],[.03,.070,gold],[.110,.066,gold],[.116,.072,brass]],gold);
  rod(gold,[-2.69,.295,.815],[-2.59,.400,.815],.021,.010);
  rod(gold,[-2.59,.398,.815],[-2.57,.420,.815],.011,.026);
  const loop=(i:number):Pt=>[-2.74+.058*Math.cos(i*Math.PI/6),.365+.072*Math.sin(i*Math.PI/6),.815];
  for(let i=0;i<6;i++)rod(brass,loop(i),loop(i+1),.008);
  for(const [color,coords] of buckets){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(coords,3));
    geo.setAttribute("uv",new T.BufferAttribute(new Float32Array(coords.length/3*2),2));
    geo.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({color,roughness:.78});materials.push(mat);
    const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}
