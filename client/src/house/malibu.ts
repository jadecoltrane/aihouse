import * as T from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { addVillagePier } from "./malibuVillagePier";
import { addVillageShops } from "./malibuVillageShops";
import { addVillageHomes } from "./malibuVillageHomes";
import { addMalibuCabriolet } from "./malibuCabriolet";
import { addMalibuPeninsula } from "./malibuPeninsula";
import { addShoreLightReflections, installNightWater } from "./malibuNightWater";
import { addFarShoreLights, installFarLightsFog, installRidgeHaze, MALIBU_FAR_LIGHTS } from "./malibuRidgeHaze";
import { addMalibuSceneryHills } from "./malibuSceneryHills";
import { addMalibuWestDock } from "./malibuSceneryWestDock";
import { addMalibuFlankHomes } from "./malibuSceneryFlankHomes";

type P=[number,number,number];
type Paint=number|T.Color;
const tau=Math.PI*2,cos=Math.cos,sin=Math.sin;
const lerp=T.MathUtils.lerp, clamp=T.MathUtils.clamp;
const smooth=(n:number)=>{const x=clamp(n,0,1);return x*x*(3-2*x);};
const SAND=0xf7dea7, SHORE=0xffebc2, SEA=0x368fda, CREAM=0xfff5e2;
const ROSE=0xf859a5, PINK=0xff85bf, DEEP=0xee4087;
export const MALIBU_POOL={x:10.45,z:4.10,rx:2.72,rz:1.76,water:.126,deck:.080} as const;

export class PaintBatch {
  p:number[]=[]; c:number[]=[]; colors=new Map<number,T.Color>();
  v(a:P,k:Paint){
    let C=typeof k==="number"?this.colors.get(k):k;
    if(!C){C=new T.Color(k);this.colors.set(k as number,C);}
    this.p.push(...a);this.c.push(C.r,C.g,C.b);
  }
  tri(a:P,b:P,c:P,k:Paint,kb=k,kc=k){this.v(a,k);this.v(b,kb);this.v(c,kc);}
  quad(a:P,b:P,c:P,d:P,k:Paint,kb=k,kc=k,kd=k){this.tri(a,b,c,k,kb,kc);this.tri(a,c,d,k,kc,kd);}
  geo(g:T.BufferGeometry,k:Paint){
    const p=g.getAttribute("position"),idx=g.index,L=idx?.count??p.count;
    for(let i=0;i<L;i++){const j=idx?.getX(i)??i;this.v([p.getX(j),p.getY(j),p.getZ(j)],k);}
    g.dispose();
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,k:Paint,a=0){
    this.geo(new T.BoxGeometry(w,h,d).rotateY(a).translate(x,y,z),k);
  }
  ball(x:number,y:number,z:number,rx:number,ry:number,rz:number,k:Paint,sub=0,a=0){
    this.geo(new T.IcosahedronGeometry(1,sub).scale(rx,ry,rz).rotateY(a).translate(x,y,z),k);
  }
  tube(a:P,b:P,ra:number,rb:number,c:Paint,n=7,open=false){
    const A=new T.Vector3(...a),B=new T.Vector3(...b),axis=B.clone().sub(A),length=axis.length();
    if(length<.00001)return;
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.divideScalar(length));
    const center=A.lerp(B,.5);
    this.geo(new T.CylinderGeometry(rb,ra,length,n,1,open).applyQuaternion(q).translate(center.x,center.y,center.z),c);
  }
  mesh(name:string,lit:boolean,ridgeVertices?:readonly [number,number],farMainland?:readonly [number,number]){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.p,3));
    g.setAttribute("color",new T.Float32BufferAttribute(this.c,3));
    g.computeVertexNormals();
    if(ridgeVertices){
      const membership=new Float32Array(this.p.length/3);
      membership.fill(1,ridgeVertices[0],ridgeVertices[1]);
      if(farMainland)for(let i=farMainland[0];i<farMainland[1];i++){
        membership[i]=smooth((-this.p[i*3+2]!-37)/39)*.66;
      }
      g.setAttribute("bayRidge",new T.BufferAttribute(membership,1));
    }
    const indexed=mergeVertices(g,.00002);g.dispose();
    const mat=lit?new T.MeshLambertMaterial({vertexColors:true}):new T.MeshBasicMaterial({vertexColors:true});
    mat.userData.noShadow=true;
    const m=new T.Mesh(indexed,mat);m.name=name;m.userData.skipVillaPicking=true;
    m.castShadow=false;m.receiveShadow=lit;
    return m;
  }
}

// A single asymmetric headland, not a rectangular ground plane.
// The bay opens behind the villa and curls around the western edge.
export function malibuShore(a:number){
  return 21.1+3.9*cos(a-.21)+2.3*cos(2*a+.55)+1.18*sin(3*a+.25)+.64*cos(5*a);
}
const HILLS=[
  // Far shore rises gently, with open water visible before every foot.
  [62,-18,18,15,3.80],[67,1,19,19,4.60],[65,22,17,17,3.55],[61,39,16,15,2.65],
  [48,53,17,17,2.12],[67,-45,18,15,2.50],
] as const;
const hill=(x:number,z:number)=>{
  let y=-.20;
  for(const [cx,cz,rx,rz,h] of HILLS){const r=((x-cx)/rx)**2+((z-cz)/rz)**2;if(r<1)y+=h*(1-r)**1.93;}
  return y;
};

export function buildMalibuNeighborhood():T.Group {
  const g=new T.Group();g.name="exterior_neighborhood";g.userData={fullH:1,baseY:0,style:"malibu"};
  const earth=new PaintBatch(),water=new PaintBatch(),night=new PaintBatch();
  const N=88,levels=[0,.36,.60,.74,.85,.905,.939,.971,1], az=(i:number)=>i/N*tau;
  const points=(u:number,i:number):P=>{
    const a=az(i),r=malibuShore(a)*u,y=.016-.172*smooth((u-.840)/.16);
    return [r*cos(a),y,r*sin(a)];
  };
  const terrainTint=(u:number,i:number)=>{
    const a=az(i),c=new T.Color(0x7bc577).lerp(new T.Color(0x97d284),.46+.29*sin(a*4+u*4));
    c.lerp(new T.Color(0x9dd185),smooth((u-.64)/.2)*.63);
    return c.lerp(new T.Color(u>.966?SHORE:SAND),smooth((u-.843)/.108));
  };
  for(let j=0;j<levels.length-1;j++)for(let i=0;i<N;i++){
    const u=levels[j]!,v=levels[j+1]!,a=points(u,i),b=points(u,i+1),c=points(v,i+1),d=points(v,i);
    if(j)earth.quad(a,b,c,d,terrainTint(u,i),terrainTint(u,i+1),terrainTint(v,i+1),terrainTint(v,i));
    else earth.tri(a,c,d,terrainTint(u,i),terrainTint(v,i+1),terrainTint(v,i));
  }
  const waterY=-.141;
  const waves=[-1.20,1.20,4.8,12,32,105], colors=[0x97efd2,0x56d6d6,0x43bddb,0x37aada,0x328cd5,SEA];
  const ocean=(o:number,i:number):P=>{const a=az(i),r=malibuShore(a)+o;return [r*cos(a),waterY,r*sin(a)];};
  for(let j=0;j<waves.length-1;j++)for(let i=0;i<N;i++){
    water.quad(ocean(waves[j]!,i),ocean(waves[j]!,i+1),ocean(waves[j+1]!,i+1),ocean(waves[j+1]!,i),
      colors[j]!,colors[j]!,colors[j+1]!,colors[j+1]!);
  }
  // Two foam runs break in the cove rather than looking like a perfect bezel.
  for(let i=0;i<N;i++)for(let n=0;n<2;n++){
    if((i+3*n)%(n===0?13:7)<(n===0?2:3))continue;
    const dist=.23+n*.82+.19*sin(i*.51+n);
    const p=ocean(dist,i),q=ocean(dist+.09*sin(i*.43+.5),i+1),r=ocean(dist+(n?.034:.073)+.09*sin(i*.43+.5),i+1),s=ocean(dist+(n?.034:.073),i);
    for(const point of [p,q,r,s])point[1]+=.003+n*.0005;
    water.quad(p,q,r,s,n===0?0xe8fff2:0xaaeee0);
  }
  // Sparse horizon glints; opaque alternate tint, not a reflection framebuffer.
  for(let i=0;i<64;i++){
    const a=(i*2.39996)%tau,r=malibuShore(a)+2.1+((i*13)%53)*.71;
    const x=r*cos(a),z=r*sin(a),y=waterY+.0038,w=.1+((i*7)%19)*.036,d=.014+(i%5)*.008;
    water.quad([x-w,y,z],[x-w*.5,y,z+d],[x+w,y,z+d*.55],[x+w*.45,y,z],i%3?0x62c6e4:0x83d4e8);
  }

  const ridgeStart=earth.p.length;
  // Hills form an irregular low green backdrop behind the turquoise bay.
  // Source contours overlap under the ocean plane, so no hard island seams.
  const sx=26,sz=33;
  const hp=(i:number,j:number):P=>{const x=29+i*2.72,z=-70+j*4.44;return [x,hill(x,z),z];};
  const hc=(p:P)=>new T.Color(0x8fc48a).lerp(new T.Color(0xa0c994),.27+.17*sin(p[0]*.15+p[2]*.14))
    .lerp(new T.Color(0x99c4ab),.37*smooth((p[0]-47)/31));
  for(let i=0;i<sx-1;i++)for(let j=0;j<sz-1;j++){
    const a=hp(i,j),b=hp(i,j+1),c=hp(i+1,j+1),d=hp(i+1,j);
    if(Math.max(a[1],b[1],c[1],d[1])<waterY+.005)continue;
    earth.quad(a,b,c,d,hc(a),hc(b),hc(c),hc(d));
  }

  // Opposing stretches of green coast remain visible behind the rear and
  // pool sides. Break up the open-water horizon, without walling the villa
  // in with an identical circular tree line.
  const headlands=[
    [-45,-26,17,13,2.38,.32],[-51,-12,15,11,1.80,-.24],[-46,-39,16,12,1.58,.41],
    [-36,-55,17,12,2.38,.21],[34,-55,20,17.5,2.56,.23],
  ] as const;
  for(const [cx,cz,rx,rz,height,turn] of headlands){
    const seg=20,rings=[0,.37,.65,.84,1];
    const c=T.MathUtils.degToRad(turn*110);
    const P=(q:number,i:number):P=>{
      const a=tau*(i%seg)/seg,r=q*(1+.035*sin(a*3+turn)+.022*cos(a*5));
      const x=rx*r*cos(a),z=rz*r*sin(a);
      return [cx+x*cos(c)-z*sin(c),-.21+height*Math.max(0,1-r*r)**1.95,cz+z*cos(c)+x*sin(c)];
    };
    const shade=(r:number,i:number)=>new T.Color(0x83bc85).lerp(new T.Color(0xa0c797),clamp(.29+.15*sin(i/seg*tau*3+turn)+r*.23,0,1));
    for(let j=1;j<rings.length;j++)for(let i=0;i<seg;i++){
      const r=rings[j-1]!,s=rings[j]!;
      const A=P(r,i),B=P(r,i+1),C=P(s,i+1),D=P(s,i);
      if(j===1)earth.tri(A,C,D,shade(r,i),shade(s,i+1),shade(s,i));
      else earth.quad(A,B,C,D,shade(r,i),shade(r,i+1),shade(s,i+1),shade(s,i));
    }
  }
  // Keep planting and the beacon on the actual faceted slopes, not on a
  // second analytic approximation of the hill. Only sample these land faces.
  const terrainEnd=earth.p.length;
  const ridgeHeight=(x:number,z:number)=>{
    let y=-Infinity;
    const p=earth.p;
    for(let i=0;i<terrainEnd;i+=9){
      const ax=p[i]!,az=p[i+2]!,bx=p[i+3]!-ax,bz=p[i+5]!-az,
        cx=p[i+6]!-ax,cz=p[i+8]!-az;
      const dx=x-ax,dz=z-az,den=bx*cz-bz*cx;
      if(Math.abs(den)<1e-8)continue;
      const u=(dx*cz-dz*cx)/den,v=(bx*dz-bz*dx)/den;
      if(u<-.00001||v<-.00001||u+v>1.00001)continue;
      const ay=p[i+1]!;
      y=Math.max(y,ay+(p[i+4]!-ay)*u+(p[i+7]!-ay)*v);
    }
    return y;
  };
  // Short salt-tolerant grasses follow a few ragged dune contours.
  for(let k=0;k<18;k++){
    const a=.1+k*1.13, r=malibuShore(a)*(.832+.014*(k%3)), x=r*cos(a),z=r*sin(a);
    if((x>4&&z>8&&z<15)||(x<-7&&z>4&&z<10))continue;
    for(let j=0;j<5;j++){
      const dx=sin(k+j*1.45)*(.17+j*.12),dz=cos(j*1.70+k)*(.25+j*.084);
      const X=x+dx,Z=z+dz,d=.095+(k+j)%4*.021;
      const v=T.MathUtils.degToRad(k*51+j*24);
      for(const offset of [0,.7,1.4]){
        const u=v+offset;
        const A:P=[X+.025*cos(u),-.012,Z+.025*sin(u)],B:P=[X-.025*cos(u),-.012,Z-.025*sin(u)],C:P=[X+.103*sin(u),d,Z+.103*cos(u)];
        earth.tri(A,B,C,j%2?0x8ab56d:0xa8bd72);
        earth.tri(B,A,C,j%2?0x83aa65:0xa7bc71);
      }
    }
  }

  // The main stone avenue exactly meets the original gate at y=.050.
  const path=(x0:number,x1:number,z0:number,z1:number,y:number,rows:number,cols:number,base:number)=>{
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const l=lerp(x0,x1,i/cols),r=lerp(x0,x1,(i+1)/cols),a=lerp(z0,z1,j/rows),b=lerp(z0,z1,(j+1)/rows);
      const c=new T.Color(base).lerp(new T.Color(0xfff9df),((i*7+j*11)%7)*.051);
      earth.quad([l,y,a],[l,y,b],[r,y,b],[r,y,a],c);
    }
  };
  path(-.25,1.35,7.15,11.45,.050,10,4,0xf5dcad);
  path(-4.9,-.25,10.13,11.45,.049,4,12,0xf6dfb0);
  path(1.35,12.9,10.13,11.45,.049,3,17,0xf6dfb0);
  path(10.02,11.15,7.52,10.13,.051,8,4,0xf8e7bd);
  path(-4.9,-3.85,11.45,15.70,.045,12,3,0xf8e2b8);
  // Two small zones have a visible purpose: a seaward bench off the walking
  // lane, and a poolside conversation nook with opposing seats and legroom.
  path(-6.53,-4.9,13.73,15.31,.050,5,6,0xf8e1b9);
  path(12.90,14.84,8.22,11.45,.052,9,6,0xf6dfbb);
  path(12.86,13.87,7.50,8.22,.054,4,4,0xf8e4be);
  const benchX=-5.81,benchZ=14.51;
  for(const zz of [-.56,.56]){
    earth.box(benchX,.139,benchZ+zz,.40,.178,.10,CREAM);
    earth.box(benchX+.167,.365,benchZ+zz,.048,.29,.064,CREAM);
  }
  for(let i=0;i<3;i++){
    earth.box(benchX-.15+i*.145,.258,benchZ,.127,.055,1.34,0xf3baaf);
    earth.box(benchX+.182,.353+i*.052,benchZ,.05,.043,1.34,0xf3baaf);
  }
  const tableX=13.97,tableZ=9.63;
  earth.geo(new T.CylinderGeometry(.365,.365,.065,18).translate(tableX,.564,tableZ),CREAM);
  earth.tube([tableX,.060,tableZ],[tableX,.54,tableZ],.075,.041,0xe5af9f,9);
  earth.geo(new T.CylinderGeometry(.14,.19,.046,10).translate(tableX,.078,tableZ),0xe5af9f);
  for(const sign of [-1,1]){
    const centerZ=tableZ+sign*.73;
    const shade=sign===1?0xff9fc5:0x94e0c9;
    for(const a of [-1,1])for(const b of [-1,1])earth.tube([tableX+a*.165,.054,centerZ+b*.162],[tableX+a*.142,.295,centerZ+b*.138],.021,.025,CREAM,5);
    earth.geo(new T.CylinderGeometry(.199,.218,.057,12).translate(tableX,.322,centerZ),shade);
    for(const a of [-1,1])earth.tube([tableX+.145*a,.323,centerZ+sign*.151],[tableX+.146*a,.56,centerZ+sign*.205],.023,.017,CREAM,5);
    earth.box(tableX,.515,centerZ+sign*.199,.31,.105,.046,shade);
  }
  earth.ball(tableX,.621,tableZ,.052,.038,.051,0xc0edf0);
  for(let i=0;i<4;i++){
    const a=i*2.4,xx=tableX+.036*cos(a),zz=tableZ+.036*sin(a),y=.68+(i%3)*.022;
    earth.tube([tableX,.624,tableZ],[xx,y,zz],.007,.004,0x76ad73,4);
    earth.ball(xx,y,zz,.023,.018,.024,PINK);
  }

  // Pool terrace is outside the original east fence and joins the gate promenade.
  // Molded rim, interior wall and one continuous shaded water surface.
  const {x,z,rx,rz,deck,water:poolY}=MALIBU_POOL;
  path(7.14,14.75,.46,7.52,deck,11,13,0xf5dfbe);
  const poolP=(a:number,u:number,y:number):P=>{
    // superellipse joins broad straight areas with generously rounded ends
    const c=cos(a),s=sin(a),q=(v:number)=>Math.sign(v)*Math.abs(v)**.67;
    return [x+rx*u*q(c),y,z+rz*u*q(s)];
  };
  const steps=52;
  for(let i=0;i<steps;i++){
    const a=tau*i/steps,b=tau*(i+1)/steps;
    const edge=poolP(a,1.075,.165),edge2=poolP(b,1.075,.165),rim=poolP(a,1,.165),rim2=poolP(b,1,.165);
    earth.quad(rim,rim2,edge2,edge,CREAM);
    earth.quad(edge,edge2,poolP(b,1.075,deck),poolP(a,1.075,deck),0xf1d7ae);
    earth.quad(rim2,rim,poolP(a,1,poolY-.012),poolP(b,1,poolY-.012),0x57c7c2);
    const c=new T.Color(0x5ee3d6).lerp(new T.Color(0x9bf1dd),.52+.29*sin(a+.39));
    water.tri([x,poolY,z],poolP(b,1,poolY),poolP(a,1,poolY),0x31c8d6,c,c);
  }
  for(let i=0;i<13;i++){
    const a=i*2.4,r=.32+(i%4)*.13,x1=x+cos(a)*rx*r,z1=z+sin(a)*rz*r,w=.13+(i%4)*.086;
    water.quad([x1-w,poolY+.002,z1],[x1-w*.5,poolY+.002,z1+.024],[x1+w,poolY+.002,z1+.019],[x1+w*.6,poolY+.002,z1],0x92eee1);
  }
  // Tiered pool steps, clipped to the contour and above the continuous water.
  for(let i=0;i<3;i++)earth.box(x-rx+.15+i*.16,poolY+.005+i*.016,z+.36,.13,.036,.82,0xd7f4e6);

  const slidePts:P[]=[[12.99,1.53,1.53],[13.45,1.47,1.72],[13.76,1.25,2.00],[13.80,.91,2.34],[13.59,.61,2.65],[13.18,.38,2.82],[12.72,.30,2.95]];
  function slideEdge(i:number,w:number,dy=0):P{
    const p=slidePts[i]!,a=slidePts[Math.max(0,i-1)]!,b=slidePts[Math.min(slidePts.length-1,i+1)]!,h=Math.hypot(b[0]-a[0],b[2]-a[2]);
    return [p[0]-(b[2]-a[2])/h*w,p[1]+dy,p[2]+(b[0]-a[0])/h*w];
  }
  for(let i=1;i<slidePts.length;i++){
    // Raised rails and underside turn the line into a proper molded chute.
    earth.quad(slideEdge(i-1,.25),slideEdge(i,.25),slideEdge(i,-.25),slideEdge(i-1,-.25),PINK);
    earth.quad(slideEdge(i,-.25,-.047),slideEdge(i,.25,-.047),slideEdge(i-1,.25,-.047),slideEdge(i-1,-.25,-.047),ROSE);
    for(const side of [-1,1]){
      earth.tube(slideEdge(i-1,.272*side,.018),slideEdge(i,.272*side,.018),.030,.030,DEEP,6);
      if(side>0)earth.quad(slideEdge(i-1,.25),slideEdge(i-1,.25,-.047),slideEdge(i,.25,-.047),slideEdge(i,.25),ROSE);
      else earth.quad(slideEdge(i,-.25),slideEdge(i,-.25,-.047),slideEdge(i-1,-.25,-.047),slideEdge(i-1,-.25),ROSE);
    }
  }
  for(const xx of [12.70,13.29]){
    earth.tube([xx,deck,1.06],[xx,1.65,1.57],.035,.025,CREAM);
    earth.tube([xx,deck,1.76],[xx,1.45,1.56],.028,.028,CREAM);
  }
  for(let i=0;i<6;i++)earth.tube([12.70,.23+i*.21,1.11+i*.071],[13.29,.23+i*.21,1.11+i*.071],.022,.022,CREAM);
  earth.tube([13.54,deck,2.15],[13.65,1.13,2.16],.033,.025,CREAM);

  // Flamingo float has a full open ring, recognizable curved neck, eye and bill.
  const fx=10.91,fz=3.53;
  earth.geo(new T.TorusGeometry(.34,.089,7,26).rotateX(-Math.PI/2).scale(1.12,.97,.91).translate(fx,.206,fz),ROSE);
  const neck:P[]=[[fx+.34,.229,fz],[fx+.53,.323,fz-.02],[fx+.57,.505,fz-.03],[fx+.53,.615,fz-.02],[fx+.44,.625,fz-.01]];
  for(let i=1;i<neck.length;i++)earth.tube(neck[i-1]!,neck[i]!,.058-i*.006,.052-i*.006,i%2?ROSE:PINK,7);
  earth.ball(fx+.431,.605,fz-.015,.084,.064,.059,PINK,1);
  earth.ball(fx+.385,.598,fz-.018,.055,.043,.045,0xffd7b2);
  earth.ball(fx+.357,.583,fz-.019,.031,.028,.031,0x574555);
  earth.ball(fx+.426,.626,fz-.068,.012,.012,.009,0x503647);

  function lounger(x:number,z:number,a:number){
    const point=(u:number,y:number,v:number):P=>[x+u*cos(a)+v*sin(a),y,z+v*cos(a)-u*sin(a)];
    for(const [u,v] of [[-.26,-.49],[.26,-.49],[-.26,.46],[.26,.46]] as const)earth.tube(point(u,deck,v),point(u,.235,v),.030,.030,CREAM,5);
    earth.box(x,.218,z,.59,.064,1.28,CREAM,a);
    for(let i=0;i<7;i++){
      const l=-.28+i*.08,r=l+.08,k=i%2?CREAM:PINK;
      earth.quad(point(l,.259,-.69),point(l,.259,.19),point(r,.259,.19),point(r,.259,-.69),k);
      earth.quad(point(l,.259,.19),point(l,.51,.66),point(r,.51,.66),point(r,.259,.19),k);
      earth.quad(point(r,.259,.19),point(r,.51,.66),point(l,.51,.66),point(l,.259,.19),k);
    }
    for(const t of [-.30,.30])earth.tube(point(t,.23,.17),point(t,.509,.68),.024,.020,CREAM,5);
  }
  function parasol(x:number,z:number,a:number){
    earth.tube([x,deck,z],[x,1.70,z],.044,.035,CREAM,7);
    earth.ball(x,1.71,z,.058,.067,.058,ROSE);
    const n=12;
    for(let i=0;i<n;i++){
      const t=a+i/n*tau,b=a+(i+1)/n*tau;
      const P=(r:number,y:number,u:number):P=>[x+r*cos(u),y,z+r*sin(u)];
      const c=i%2?CREAM:PINK;
      earth.tri([x,1.69,z],P(.38,1.61,b),P(.38,1.61,t),c);
      earth.quad(P(.38,1.61,t),P(.38,1.61,b),P(.86,1.45,b),P(.86,1.45,t),c);
      earth.quad(P(.86,1.45,b),P(.86,1.45,t),P(.86,1.36,t),P(.86,1.36,b),c);
      earth.tri([x,1.682,z],P(.86,1.443,t),P(.86,1.443,b),c);
    }
  }
  lounger(8.45,6.78,-.16);lounger(9.26,6.76,-.16);
  lounger(12.63,6.85,.24);lounger(13.43,6.72,.24);
  parasol(8.84,7.12,.52);parasol(13.14,7.16,-.4);

  function palm(x:number,z:number,h:number,azimuth:number,near:boolean){
    const P=(u:number):P=>[x+cos(azimuth)*h*.104*u**1.38,.015+h*u,z+sin(azimuth)*h*.104*u**1.38];
    const bands=near?8:5;
    for(let i=0;i<bands;i++){
      const t=i/bands,u=(i+1)/bands;
      // All segment ends are covered by their neighbors, the ground or the
      // crown. Use uncapped tubes in the batched trunks.
      earth.tube(P(t),P(u),h*(.043-.024*t),h*(.043-.024*u),i%2?0xb98e63:0xcb9d69,near?7:5,true);
    }
    const crown=P(1);
    earth.ball(...crown,h*.079,h*.038,h*.069,0x83ab4d,0);
    const greens=[0x2e985b,0x52b760,0x70bd58,0x47a656,0x5fbe72];
    // Tall palms are selected by crown silhouette, using tapered individual
    // pinnae near the villa and folded whole-leaf silhouettes at distance.
    for(let i=0;i<(near?9:7);i++){
      const a=azimuth+i*2.399,sz=h*(.34+(i%3)*.033),droop=(i%3)*.092;
      const stem=(t:number):P=>[crown[0]+cos(a)*sz*t,crown[1]+h*(.144*sin(t*Math.PI)-droop*t*t+.018),crown[2]+sin(a)*sz*t];
      const strip=(t:number,w:number,side=-1)=>{const p=stem(t);return [p[0]+sin(a)*sz*w*side,p[1]-.035*h*Math.abs(w),p[2]-cos(a)*sz*w*side] as P;};
      for(let j=0;j<(near?7:3);j++){
        const size=near?7:3,t=j/size,u=(j+1)/size;
        const w=(k:number)=>Math.sin(k*Math.PI)**.78*.22;
        const A=stem(t),B=stem(u);
        for(const s of [-1,1]){
          const C=strip(u,w(u),s),D=strip(t,w(t),s);
          const c=greens[(i+j+(s===1?1:0))%greens.length]!;
          if(s===1)earth.quad(A,B,C,D,c);else earth.quad(B,A,D,C,c);
          if(near&&j>0&&j<size-1){
            const E=strip(Math.min(1,u+.13),w((t+u)*.5)*1.45,s);
            E[1]-=.014*h;
            if(s===1)earth.tri(A,C,E,c);else earth.tri(C,A,E,c);
          }
        }
      }
    }
  }
  const PALMS=[
    [6.50,-6.4,3.32,1],[8.97,-6.62,4.21,1.9],[8.05,-9.94,3.17,3.2],
    [10.03,-10.15,3.45,0],[-7.83,-7.76,3.87,4.1],[-6.76,-10.18,3.02,1.7],
    [-10.11,-6.50,3.53,2.2],[-11.8,-3.47,4.06,2.4],[15.97,-1.2,3.79,.2],
    [14.75,7.14,3.45,1.80],[16.16,9.60,3.98,2.6],
    [4.4,14.99,3.23,2.3],[7.10,15.9,4.08,1.2],[-10.92,8.78,3.51,3.2],
    [-10.21,-10.89,2.51,.4],[-9.5,10.92,2.42,6.01],
    [7.8,19.62,2.70,5.2],[20.32,7.92,3.20,.9],[19.01,9.59,2.71,.6],
    [21.12,-2.14,3.04,3.1],[20.56,-4.6,2.42,2.8],
    // Frame the open beach pavilions, without a trunk behind the main aisle.
    [-7.95,-12.41,3.32,3.19],[-4.54,-14.14,3.08,3.42],[6.37,-13.47,3.68,.21],
  ] as const;
  // Midline crowns formerly covered the low cutaway view from north and
  // southwest. The same palms now frame the scene from the flanks.
  PALMS.forEach(([a,b,h,c],i)=>palm(a,b,h,c,i<14&&i!==3&&i!==4&&i!==13));
  for(const [x,z] of [[.83,-10.20],[-2.38,15.72]] as const){
    for(let i=0;i<4;i++){
      const u=(i-1.5)*.18,v=Math.sin(i*2.5)*.13;
      earth.geo(new T.OctahedronGeometry(1).scale(.21,.095,.15).translate(x+u,.065,z+v),0x62a45d);
      earth.geo(new T.OctahedronGeometry(1).scale(.125,.075,.09).rotateY(i)
        .translate(x+u,.147,z+v),[0xf58cb6,0xffacc9,0xf17dab,0xffd4d8][i]!);
    }
  }

  function bougainvillea(x:number,z:number,size:number,a:number){
    const leaves=[0x35935b,0x51a95a,0x63ac65], petals=[0xf34596,0xff67b3,0xfe80bd,0xf6499a,0xffa2cc];
    for(let i=0;i<5;i++){
      const t=a+i*2.4,d=i===0?0:size*(.20+i*.053),r=size*(.32+(i%3)*.046),Y=.12+r*.68;
      const x1=x+cos(t)*d,z1=z+sin(t)*d;
      earth.ball(x1,Y,z1,r,.68*r,r*.87,leaves[i%3]!,0,t);
      for(let j=0;j<(Math.hypot(x,z)>9?4:5);j++){
        const u=t+j*2.5,w=r*(.33+j*.134),h=Y+r*(.42+(j%3)*.135);
        earth.geo(new T.OctahedronGeometry(1).scale(r*.43,r*.29,r*.41).rotateY(u)
          .translate(x1+cos(u)*w,h,z1+sin(u)*w),petals[(i+j)%petals.length]!);
      }
    }
  }
  for(const [a,b,h,c] of [
    [-6.9,-6.52,1.06,1.2],[-7.65,-5.02,.79,4.6],[-6.92,-2.76,.69,.2],[-8.24,-9.09,1.45,1.2],
    [-5.64,-8.26,1.50,6.2],[-3.81,-8.86,1.07,4.2],[-1.52,-8.93,1.18,1.4],
    [1.96,-8.81,1.57,3.1],[3.91,-8.71,1.1,2.1],[7.94,-6.49,1.57,2.2],
    [8.13,-5.21,1.09,4.7],[6.73,-4.24,1.16,3.3],[6.65,-1.91,.82,2.1],
    [6.57,.24,.66,1.4],[6.45,5.31,.64,4.2],[7.01,7.41,.72,1.1],
    [14.70,6.41,.94,2.5],[14.69,5.42,.76,3.15],[14.75,1.18,1.01,1],
    [15.78,8.69,1.07,0],[-3.5,11.9,.81,3.6],[2.79,12.36,1.12,3],
  ] as const)bougainvillea(a,b,h,c);
  // A single optional night-only opaque batch: decorative glow, not lights,
  // shadows, transparent billboards or a second water renderer.
  const glowHalo=(u:number,a:number)=>{
    const edge = 0x165360;
    const spark=.25+.75*Math.max(0,Math.cos(2*a-.54))**7;
    const tint=new T.Color(edge).lerp(new T.Color(0x356c87),.42*(1-u));
    const bloom=Math.exp(-(((u-.80)/.27)**2))*spark;
    return tint.lerp(new T.Color(0x4bc9c6),bloom*.68);
  };
  const nightRings=[0,.48,.80,1], nightY=poolY+.0044, nightSteps=36;
  for(let row=1;row<nightRings.length;row++)for(let i=0;i<nightSteps;i++){
    const a=i/nightSteps*tau,b=(i+1)/nightSteps*tau,u=nightRings[row-1]!,v=nightRings[row]!;
    const A=poolP(a,u,nightY),B=poolP(b,u,nightY),C=poolP(b,v,nightY),D=poolP(a,v,nightY);
    if(!u)night.tri(A,C,D,glowHalo(u,a),glowHalo(v,b),glowHalo(v,a));
    else night.quad(A,B,C,D,glowHalo(u,a),glowHalo(u,b),glowHalo(v,b),glowHalo(v,a));
  }
  for(let i=0;i<12;i++){
    const p=i*.628+.22,a=poolP(p,.73+(i%2)*.09,nightY+.003),l=.10+(i%4)*.022;
    const A:P=[a[0]-l,a[1],a[2]],B:P=[a[0]-.65*l,a[1],a[2]+.012],C:P=[a[0]+l,a[1],a[2]+.006],D:P=[a[0]+.58*l,a[1],a[2]];
    night.quad(A,B,C,D,i%3===0?0x71c5bc:0x3a999f);
  }
  const WARM=0xffcca0, soft=0xee9b69;
  const marker=(x:number,z:number,scale=1)=>{
    const y=.028,h=.123*scale;
    night.geo(new T.CylinderGeometry(.024*scale,.042*scale,h,6).translate(x,y+h/2,z),0x805b59);
    night.geo(new T.OctahedronGeometry(1).scale(.038*scale,.024*scale,.039*scale).translate(x,y+h,z),WARM);
  };
  for(const [a,b,size] of [
    [-.39,7.76,.87],[1.49,7.76,.87],[-.39,9.22,.87],[1.49,9.22,.87],
    [3.67,11.58,.93],[6.28,11.58,.93],[8.61,11.58,.93],[9.88,8.47,.88],[11.31,8.47,.88],
    [7.18,7.43,.67],[14.49,7.42,.67],[-5.18,12.25,.69],[-3.62,13.45,.76],
    [-6.57,13.91,.76],[-6.58,15.2,.67],
  ] as const)marker(a,b,size);

  // A few selected palms carry tiny spiral lights rather than full bright
  // trunks. Match trunk bend and taper exactly so lamps don't hover.
  for(const index of [0,1,3,4,9,11,21,22,23]){
    const [a,b,h,turn]=PALMS[index]!;
    const count=index===9?19:15;
    for(let j=0;j<count;j++){
      const u=.13+.72*j/(count-1),p=turn+j*1.725;
      const cx=a+cos(turn)*h*.104*u**1.38,cz=b+sin(turn)*h*.104*u**1.38;
      const r=h*(.043-.024*u)+.005,d=.023+.003*(j%3);
      night.geo(new T.OctahedronGeometry(1).scale(d,.018,d)
        .translate(cx+cos(p)*r,.015+h*u,cz+sin(p)*r),j%5===0?0xffe0ae:soft);
    }
  }
  // Sparse water streaks indicate nearby shore/cabana warmth without probes.
  for(let i=0;i<19;i++){
    const a=.98+i*.123, r=malibuShore(a)+1.6+(i%7)*.54, x=r*cos(a),z=r*sin(a);
    const y=waterY+.006,w=.12+(i%5)*.083,d=.016+(i%3)*.010;
    const k=[0x457082,0x648297,0xbe977d,0x966c61,0x6ca5b0][i%5]!;
    night.quad([x-w,y,z],[x-w*.65,y,z+d],[x+w,y,z+d*.35],[x+w*.46,y,z],k);
  }
  // Share the three existing batches: no additional materials, dynamic lights
  // or independently drawn props for the village.
  addVillagePier(earth,water,night,malibuShore);
  addVillageShops(earth,night);
  addMalibuCabriolet(earth);
  const mainlandStart=earth.p.length;
  addMalibuPeninsula(earth,night);
  const mainlandEnd=earth.p.length;
  const lightsStart=night.p.length;
  addFarShoreLights(night,ridgeHeight);
  addShoreLightReflections(night,malibuShore,waterY,
    MALIBU_FAR_LIGHTS.filter(([x,z])=>(z<-10 || x>0)&&ridgeHeight(x,z)>=-.025));
  const lightsEnd=night.p.length;
  addMalibuSceneryHills(earth,night,ridgeHeight);
  addMalibuWestDock(earth,water,night,malibuShore);
  const islandGrade=(x:number,z:number)=>.016-.172*smooth(
    (Math.hypot(x,z)/malibuShore(Math.atan2(z,x))-.840)/.16);
  addVillageHomes(earth,night,islandGrade);
  addMalibuFlankHomes(earth,night,islandGrade);
  const nightMesh=night.mesh("malibu_night_accents",false,[lightsStart/3,lightsEnd/3]);
  if(nightMesh.material instanceof T.MeshBasicMaterial)installFarLightsFog(nightMesh.material);
  nightMesh.visible=false;
  const land=earth.mesh("malibu_coastal_static_batch",true,[ridgeStart/3,terrainEnd/3],[mainlandStart/3,mainlandEnd/3]);
  if(!(land.material instanceof T.MeshLambertMaterial))throw new Error("Malibu land must be Lambert");
  g.userData.setRidgePhase=installRidgeHaze(land as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>);
  const sea=water.mesh("malibu_sea_and_pool_batch",false);
  if(!(sea.material instanceof T.MeshBasicMaterial))throw new Error("Malibu sea must be unlit");
  g.userData.setSeaPhase=installNightWater(sea.material);
  g.add(land,sea,nightMesh);
  return g;
}
