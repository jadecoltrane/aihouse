import {BAY_WHEEL,createBayWheel} from "./bayWheel";
import {addBayWheelPlaza,addBayWheelTerrain,BAY_WHEEL_PLAZA} from "./bayWheelPlaza";
import { BreathingLights } from "./breathingLights";
import { addBayLounge, installBayFire } from "./bayLounge";
import * as T from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { addFenceBorders } from "./formalGarden";
import { addVillagePier } from "./malibuVillagePier";
import { addVillageShops } from "./malibuVillageShops";
import { addVillageHomes } from "./malibuVillageHomes";
import { addRoseWalk } from "./malibuRoseWalk";
import { addMalibuCabriolet } from "./malibuCabriolet";
import { addLanding, addSeaBridge } from "./malibuSeaBridge";
import { addMalibuPeninsula } from "./malibuPeninsula";
import { installPoolCaustics } from "./poolCaustics";
import { installNightWater } from "./malibuNightWater";
import { dominantPhase, singlePhase, weighted, type PhaseWeights } from "./continuousEnvironment";
import { addFarShoreLights, installFarLightsFog, installRidgeHaze } from "./malibuRidgeHaze";
import { addMalibuSceneryHills } from "./malibuSceneryHills";
import { addMalibuWestDock } from "./malibuSceneryWestDock";
import { addBayBoats } from "./malibuBayBoats";
import { addCoastalVillageLife, createCoastalLifeActors } from "./coastalLife";
import {addIslandWalk} from "./islandWalk";

type P=[number,number,number];
type Paint=number|T.Color;
const tau=Math.PI*2,cos=Math.cos,sin=Math.sin;
const lerp=T.MathUtils.lerp, clamp=T.MathUtils.clamp;
const smooth=(n:number)=>{const x=clamp(n,0,1);return x*x*(3-2*x);};
const SAND=0xf4e7ce, SHORE=0xfff3e0, SEA=0x477faa, CREAM=0xfff6e8;
const ROSE=0xde8ca4, PINK=0xeab6c5, DEEP=0xc9738c;
export const MALIBU_POOL={x:10.45,z:4.10,rx:2.72,rz:1.76,water:.126,deck:.080} as const;

export class PaintBatch {
  p:number[]=[]; c:number[]=[]; colors=new Map<number,T.Color>();
  // Record whole triangle ranges before mergeVertices, so docked boats
  // and their wakes can disappear without splitting the coast draw.
  bedtimeRanges:[number,number][]=[];
  windRanges:{start:number;end:number;base:number;scale:number;cx?:number;cz?:number}[]=[];
  markWind(start:number,base:number,scale:number,cx?:number,cz?:number){
    if(this.p.length>start)this.windRanges.push({start:start/3,end:this.p.length/3,base,scale,cx,cz});
  }
  hideAtBedtime(start:number){
    if(this.p.length>start)this.bedtimeRanges.push([start/3,this.p.length/3]);
  }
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
  mesh(name:string,lit:boolean,ridgeVertices?:readonly [number,number],
    wheelRanges?:ReadonlyArray<readonly [number,number]>){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.p,3));
    g.setAttribute("color",new T.Float32BufferAttribute(this.c,3));
    g.computeVertexNormals();
    if(ridgeVertices){
      const membership=new Float32Array(this.p.length/3);
      membership.fill(1,ridgeVertices[0],ridgeVertices[1]);
      g.setAttribute("bayRidge",new T.BufferAttribute(membership,1));
    }
    if(wheelRanges){
      const relief=new Float32Array(this.p.length/3);
      for(const [start,end] of wheelRanges)for(let i=start;i<end;i++){
        const at=i*3,r=Math.hypot(this.p[at]!-BAY_WHEEL.x,this.p[at+2]!-BAY_WHEEL.z);
        const shore=1-smooth((r-BAY_WHEEL_PLAZA.radius)/(8-BAY_WHEEL_PLAZA.radius));
        relief[i]=shore*(.68+.32*(1-smooth(r/4.05)));
      }
      g.setAttribute("bayWheelWash",new T.BufferAttribute(relief,1));
    }
    if(this.windRanges.length){
      const wind=new Float32Array(this.p.length/3);
      for(const r of this.windRanges)for(let i=r.start;i<r.end;i++){
        const k=i*3;
        wind[i]=r.cx!==undefined&&r.cz!==undefined?smooth(Math.hypot(this.p[k]!-r.cx,this.p[k+2]!-r.cz)/r.scale):smooth((this.p[k+1]!-r.base)/r.scale)*.45;
      }
      g.setAttribute("bayWindWeight",new T.BufferAttribute(wind,1));
    }
    if(this.bedtimeRanges.length){
      const mask=new Float32Array(this.p.length/3);
      for(const [start,end] of this.bedtimeRanges)mask.fill(1,start,end);
      g.setAttribute("bayBedtimeMask",new T.BufferAttribute(mask,1));
    }
    const indexed=mergeVertices(g,.00002);g.dispose();
    const mat=lit?new T.MeshLambertMaterial({vertexColors:true}):new T.MeshBasicMaterial({vertexColors:true});
    mat.userData.noShadow=true;
    const m=new T.Mesh(indexed,mat);m.name=name;m.userData.skipVillaPicking=true;
    m.castShadow=false;m.receiveShadow=lit;
    return m;
  }
}

// Compose after the existing water/terrain shader hooks. Only marked
// boat triangles disappear; ocean, pool, paths and dock geometry stay.
function installBedtimeMask(mesh:T.Mesh,awake:{value:number}){
  if(!mesh.geometry.hasAttribute("bayBedtimeMask")||Array.isArray(mesh.material))return;
  const material=mesh.material,prior=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"|bay-bedtime-mask-v1";
  material.onBeforeCompile=(shader,renderer)=>{
    prior.call(material,shader,renderer);
    shader.uniforms.bayAwake=awake;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nattribute float bayBedtimeMask; varying float vBayBedtime;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvBayBedtime=bayBedtimeMask;");
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying float vBayBedtime; uniform float bayAwake;")
      .replace("#include <opaque_fragment>","if(bayAwake<=.005 && vBayBedtime>.5)discard;\n#include <opaque_fragment>");
  };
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
    // Healing macaron grass (Jade 2026-12-14): the old olive base read
    // dull against the pink villa, so the whole ramp lifts toward a
    // tender mint-fruit green (#9CD47E family) with a whisper of pale
    // yellow-green mottling; the sand/shore blend is unchanged.
    const a=az(i),c=new T.Color(0x9bc89b).lerp(new T.Color(0xb7d8ad),.46+.29*sin(a*4+u*4));
    c.lerp(new T.Color(0xc6dfb5),smooth((u-.64)/.2)*.63);
    c.lerp(new T.Color(0xd9e8c2),.16+.14*sin(a*7.3+u*11.7));
    return c.lerp(new T.Color(u>.966?SHORE:SAND),smooth((u-.843)/.108));
  };
  for(let j=0;j<levels.length-1;j++)for(let i=0;i<N;i++){
    const u=levels[j]!,v=levels[j+1]!,a=points(u,i),b=points(u,i+1),c=points(v,i+1),d=points(v,i);
    if(j)earth.quad(a,b,c,d,terrainTint(u,i),terrainTint(u,i+1),terrainTint(v,i+1),terrainTint(v,i));
    else earth.tri(a,c,d,terrainTint(u,i),terrainTint(v,i+1),terrainTint(v,i));
  }
  const waterY=-.141;
  const waves=[-1.20,1.20,4.8,12,32,105], colors=[0xb2eddf,0x81dacf,0x5ec4d5,0x4baaca,0x437fae,SEA];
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
    [34,-55,20,17.5,2.56,.23],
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
  addLanding(earth);
  const ridgeEnd=earth.p.length,wheelTerrainStart=ridgeEnd/3;
  addBayWheelTerrain(earth,water,waterY);
  const terrainEnd=earth.p.length,wheelTerrainEnd=terrainEnd/3;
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
  path(-4.9,-3.85,11.45,15.86,.045,12,3,0xf8e2b8);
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
    earth.quad(rim2,rim,poolP(a,1,poolY-.012),poolP(b,1,poolY-.012),0x7fbdb9);
    const c=new T.Color(0x7ecad0).lerp(new T.Color(0xa6ded8),.52+.29*sin(a+.39));
    water.tri([x,poolY,z],poolP(b,1,poolY),poolP(a,1,poolY),0x62b8c4,c,c);
  }
  // Tiered pool steps, clipped to the contour and above the continuous water.
  for(let i=0;i<3;i++)earth.box(x-rx+.15+i*.16,poolY+.005+i*.016,z+.36,.13,.036,.82,0xe4f2ec);
  // Wooden outdoor poolside shower post + teak slatted deck + potted privacy screen
  {
    const sx=7.62, sz=1.95;
    earth.box(sx,deck+.018,sz,.66,.036,.66,0xc9a37b);
    earth.box(sx,deck+.82,sz-.24,.12,1.60,.08,0xb88f68);
    earth.tube([sx,deck+1.52,sz-.22],[sx,deck+1.64,sz-.02],.018,.018,0xd7b77d,6);
    earth.geo(new T.CylinderGeometry(.095,.032,.042,10).translate(sx,deck+1.61,sz+.02),0xd7b77d);
    earth.ball(sx,deck+1.06,sz-.18,.026,.026,.026,0xd7b77d);
    // Flanking coastal planter shrubs framing the shower
    for(const dx of [-.48,.48]){
      earth.box(sx+dx,deck+.16,sz-.20,.30,.32,.30,CREAM);
      earth.ball(sx+dx,deck+.46,sz-.20,.24,.28,.24,0x84ad79,0);
      earth.ball(sx+dx+.05,deck+.56,sz-.16,.065,.060,.065,PINK,0);
    }
  }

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

  const TIFFANY=0x72d4cc, TIFFANY_SOFT=0x9de3dc;
  function lounger(x:number,z:number,a:number){
    const point=(u:number,y:number,v:number):P=>[x+u*cos(a)+v*sin(a),y,z+v*cos(a)-u*sin(a)];
    for(const [u,v] of [[-.26,-.49],[.26,-.49],[-.26,.46],[.26,.46]] as const)earth.tube(point(u,deck,v),point(u,.235,v),.030,.030,CREAM,5);
    earth.box(x,.218,z,.59,.064,1.28,CREAM,a);
    for(let i=0;i<7;i++){
      const l=-.28+i*.08,r=l+.08,k=i%2?CREAM:TIFFANY_SOFT;
      earth.quad(point(l,.259,-.69),point(l,.259,.19),point(r,.259,.19),point(r,.259,-.69),k);
      earth.quad(point(l,.259,.19),point(l,.51,.66),point(r,.51,.66),point(r,.259,.19),k);
      earth.quad(point(r,.259,.19),point(r,.51,.66),point(l,.51,.66),point(l,.259,.19),k);
    }
    for(const t of [-.30,.30])earth.tube(point(t,.23,.17),point(t,.509,.68),.024,.020,CREAM,5);
  }
  // Keep the footing and lower pole upright; only the hinged sun shade tips.
  function parasol(x:number,z:number,a:number,tilt:number){
    const pivot=1.26,c=cos(a),s=sin(a),ct=cos(tilt),st=sin(tilt);
    const p=(r:number,y:number,u:number):P=>{
      const along=r*cos(u),v=r*sin(u),d=y-pivot;
      const tipped=along*ct+d*st;
      return [x+tipped*c-v*s,pivot+d*ct-along*st,z+tipped*s+v*c];
    };
    earth.tube([x,deck,z],[x,pivot,z],.044,.035,CREAM,7);
    earth.ball(x,pivot,z,.049,.052,.049,0xe5af83);
    earth.tube([x,pivot,z],p(0,1.70,0),.032,.028,0xfffcf6,6);
    earth.ball(...p(0,1.72,0),.048,.055,.048,0xd9b984);
    const n=8;
    for(let i=0;i<n;i++){
      const t=i/n*tau,b=(i+1)/n*tau,shade=i%2?0xfffdf8:TIFFANY;
      earth.tri(p(0,1.69,0),p(.41,1.61,b),p(.41,1.61,t),shade);
      earth.quad(p(.41,1.61,t),p(.41,1.61,b),p(.86,1.47,b),p(.86,1.47,t),shade);
      earth.quad(p(.86,1.47,b),p(.86,1.47,t),p(.86,1.36,t),p(.86,1.36,b),shade);
      earth.tri(p(0,1.683,0),p(.86,1.462,t),p(.86,1.462,b),shade);
    }
  }
  lounger(8.45,6.78,-.16);lounger(9.26,6.76,-.16);
  lounger(12.63,6.85,.24);lounger(13.43,6.72,.24);
  parasol(8.84,7.12,.52,.16);parasol(13.14,7.16,-.4,-.14);

  function palm(x:number,z:number,h:number,azimuth:number,near:boolean,lit=false){
    // Natural coastal pebble & grass mound grounding the trunk base.
    earth.ball(x,.018,z,h*.092,.052,h*.092,0x85a86e,0);
    for(let k=0;k<(near?6:3);k++){
      const a=azimuth+k*tau/(near?6:3), rr=h*.072+(k%2)*.045;
      earth.ball(x+cos(a)*rr,.034,z+sin(a)*rr,.080,.044,.072,k%2?0xe2d5c1:0x74a064,0);
    }
    const P=(u:number):P=>[x+cos(azimuth)*h*.104*u**1.38,.015+h*u,z+sin(azimuth)*h*.104*u**1.38];
    const bands=near?10:6;
    const barkBase=new T.Color(0x9e7a5b), barkTop=new T.Color(0xc29e78);
    for(let i=0;i<bands;i++){
      const t=i/bands,u=(i+1)/bands;
      const bark=barkBase.clone().lerp(barkTop,t);
      if(i%2===1)bark.offsetHSL(0,0,0.025);
      earth.tube(P(t),P(u),h*(.043-.024*t),h*(.043-.024*u),bark,near?8:6,true);
    }
    const crown=P(1);
    // Lush crown heart + cluster of 3 tropical coconuts nestled beneath the fronds
    earth.ball(crown[0],crown[1]-.02*h,crown[2],h*.058,h*.048,h*.058,0x5a8c4e,1);
    for(let c=0;c<3;c++){
      const ca=azimuth+c*tau/3+0.4;
      earth.ball(crown[0]+cos(ca)*h*.042,crown[1]-h*.048,crown[2]+sin(ca)*h*.042,h*.030,h*.034,h*.030,0x8b6442,0);
    }

    // Pastel fairy lights on the chosen palms only: a slim spiral of
    // beads hugging the trunk from 15% height up to the crown, plus a
    // small ring tucked under the frond roots. Night batch only (never
    // visible by day), no new lights or draw calls; each bead breathes
    // on its own phase so the string twinkles out of step.
    if(lit){
      const hues=[0xffd9a3,0xf6c6d8,0xbfe3c6,0xbdd8f2,0xdccdf0] as const;
      const beads=24;
      for(let i=0;i<beads;i++){
        const f=i/(beads-1), u=.15+.85*f;
        const c=P(u), r=h*(.043-.024*u)+.040, th=azimuth+f*Math.PI*6;
        const bx=c[0]+cos(th)*r, by=c[1], bz=c[2]+sin(th)*r, col=hues[i%hues.length]!;
        breath.markStrong(i*.37+x*.131+z*.071,()=>night.ball(bx,by,bz,.030,.034,.030,col,0));
      }
      for(let i=0;i<6;i++){
        const a=azimuth+i*tau/6+.5;
        const bx=crown[0]+cos(a)*h*.088, by=crown[1]-h*.052, bz=crown[2]+sin(a)*h*.088, col=hues[(i+2)%hues.length]!;
        breath.markStrong(.53+i*.29+x*.113+z*.057,()=>night.ball(bx,by,bz,.027,.031,.027,col,0));
      }
    }

    // Smooth radial leaf gradient (rich deep emerald at crown -> sunlit tropical green at drooping tips — NO checkerboard!)
    const leafRoot=new T.Color(0x3f7d4d);
    const leafMid=new T.Color(0x5ca05f);
    const leafTip=new T.Color(0x88c474);
    const leafShade=new T.Color(0x346a42);
    const frondCol=(t:number,lowerTier:boolean)=>{
      const base=t<0.55?leafRoot.clone().lerp(leafMid,t/0.55):leafMid.clone().lerp(leafTip,(t-0.55)/0.45);
      return lowerTier?base.lerp(leafShade,0.18):base;
    };

    // Two natural crown tiers: 7 graceful arching lower fronds + 5 uplifted inner fronds
    const frondStart=earth.p.length;
    const totalFronds=near?12:9;
    const lowerCount=near?7:5;
    for(let i=0;i<totalFronds;i++){
      const lowerTier=i<lowerCount;
      const tierIdx=lowerTier?i:i-lowerCount;
      const tierN=lowerTier?lowerCount:totalFronds-lowerCount;
      const a=azimuth+(tierIdx/tierN)*tau+(lowerTier?0:tau/(tierN*2))+((i%3)-1)*0.11;
      const sz=h*(lowerTier?0.44+(i%2)*0.04:0.32+(i%2)*0.03);
      const lift=h*(lowerTier?0.135:0.225);
      const droop=h*(lowerTier?0.235+(i%2)*0.035:0.125);
      const stem=(t:number):P=>[
        crown[0]+cos(a)*sz*t,
        crown[1]+lift*sin(t*Math.PI*0.85)-droop*t*t+0.015*h,
        crown[2]+sin(a)*sz*t,
      ];
      // Visible slender arching rachis midrib
      const segs=near?8:5;
      for(let j=0;j<segs;j++){
        const t0=j/segs, t1=(j+1)/segs;
        const midA=stem(t0), midB=stem(t1);
        earth.tube(midA,midB,h*(0.0085*(1-t0*0.7)),h*(0.0085*(1-t1*0.7)),0x6ca85e,4,true);
        // Tapered V-folded feathered palm leaflets fanning out smoothly on both sides
        const w0=Math.sin(Math.pow(t0,0.72)*Math.PI)*0.22*sz;
        const w1=Math.sin(Math.pow(t1,0.72)*Math.PI)*0.22*sz;
        const c0=frondCol(t0,lowerTier);
        const c1=frondCol(t1,lowerTier);
        const cTip=c1.clone().lerp(leafTip,0.22);
        const px=sin(a), pz=-cos(a);
        for(const s of [-1,1]){
          const drop0=w0*0.26, drop1=w1*0.30;
          const out0:P=[midA[0]+px*w0*s,midA[1]-drop0,midA[2]+pz*w0*s];
          const out1:P=[midB[0]+px*w1*s,midB[1]-drop1,midB[2]+pz*w1*s];
          // Double-sided smooth blade section
          if(j===0){
            earth.tri(midA,midB,out1,c0,c1,cTip);
            earth.tri(midA,out1,midB,c0,cTip,c1);
          }else if(j===segs-1){
            earth.tri(midA,midB,out0,c0,c1,cTip);
            earth.tri(midA,out0,midB,c0,cTip,c1);
          }else{
            earth.quad(midA,midB,out1,out0,c0,c1,cTip,cTip);
            earth.quad(midA,out0,out1,midB,c0,cTip,cTip,c1);
          }
          // Feathered sweeping palm leaflet spears along the outer edge (silhouetted palm fronds!)
          if(j>=1 && j<segs-1){
            const tm=(t0+t1)*0.55;
            const spearBase=stem(tm);
            const wm=Math.sin(Math.pow(tm,0.72)*Math.PI)*0.31*sz;
            const tipShift=0.14*sz;
            const spearTip:P=[
              spearBase[0]+cos(a)*tipShift+px*wm*s,
              spearBase[1]-wm*0.44-0.02*h,
              spearBase[2]+sin(a)*tipShift+pz*wm*s,
            ];
            earth.tri(midA,out1,spearTip,c0,c1,cTip);
            earth.tri(midA,spearTip,out1,c0,cTip,c1);
          }
        }
      }
    }
    earth.markWind(frondStart,crown[1],h*.48,crown[0],crown[2]);
  }
  const PALMS=[
    [6.50,-6.4,3.32,1,true,15,0],[8.97,-6.62,4.21,1.9,true,15,1],
    [10.03,-10.15,3.45,0,false,15,3],[-7.83,-7.76,3.87,4.1,false,15,4],
    [-11.8,-3.47,4.06,2.4,true,0,7],[15.97,-1.2,3.79,.2,true,0,8],
    [14.75,7.14,3.45,1.80,true,19,9],[4.4,14.99,3.23,2.3,true,15,11],
    [-10.92,8.78,3.51,3.2,false,0,13],[7.8,19.62,2.70,5.2,false,0,16],
    [20.32,7.92,3.20,.9,false,0,17],[21.12,-2.14,3.04,3.1,false,0,19],
    [-7.95,-12.41,3.32,3.19,false,15,21],[-4.54,-14.14,3.08,3.42,false,15,22],
    [6.37,-13.47,3.68,.21,false,15,23],
  ] as const;
  // Fairy lights for just four foreground palms (Jade: only some palms,
  // not the whole island; the pool-side palm at 14.75,7.14 stays dark —
  // Jade 2026-12-14: the nearest foreground tree gets no string lights):
  // west lawn, east point, south lawn and the tall one north-east of
  // the house. Created here — before the palms are planted — because
  // palm() runs long before the night section below; the tracker only
  // wraps night.p, so moving it up is inert for the village / rose-walk
  // marks that follow.
  const breath=new BreathingLights(night.p);
  const LIT_PALMS=new Set(["6.5,-6.4","-11.8,-3.47","15.97,-1.2","4.4,14.99"]);
  PALMS.forEach(([a,b,h,c,near])=>palm(a,b,h,c,near,LIT_PALMS.has(`${a},${b}`)));

  // West lawn (x -13.8..-7.6, z -2.5..+6.8) planting: deliberately sparse —
  // just three small groups (flower mound + tuft + stone / shrub +
  // mushrooms / flower mound + flower patch) with open grass between,
  // so the lawn breathes instead of speckling (daytime picnic blankets
  // are phase-controlled in coastalLife.ts).
  {
    const meadowStart=earth.p.length;
    const meadowHues=[0xe9c2cc,0xfaf0e2,0xd8cae0,0xe6b4c3,0xf2e3c6] as const;
    // Flower-ball mounds: only 2 left, each anchoring one planting group.
    const clusters:[number,number,number][]=[
      [-12.4,0.4,1.15],[-8.3,5.7,0.95],
    ];
    for(const [i,[cx,cz,sc]] of clusters.entries()){
      // Soft sage foliage mound + wispy pastel muhly / hydrangea blooms
      earth.ball(cx,.12*sc,cz,.52*sc,.24*sc,.46*sc,i%2?0x84aa76:0x93b682,0);
      for(let b=0;b<5;b++){
        const a=i*1.3+b*1.25, rr=(.16+(b%3)*.12)*sc;
        const bx=cx+cos(a)*rr, bz=cz+sin(a)*rr;
        earth.ball(bx,(.24+(b%2)*.07)*sc,bz,.15*sc,.13*sc,.15*sc,meadowHues[(i+b)%meadowHues.length]!,0);
      }
    }
    // Rounded leafy shrubs (layered greens, no flower balls).
    const shrub=(x:number,z:number,s:number,seed:number)=>{
      earth.ball(x,.16*s,z,.42*s,.30*s,.38*s,0x7ba171,0);
      earth.ball(x+.24*s,.24*s,z+.10*s,.28*s,.22*s,.26*s,0x8cb07e,0);
      earth.ball(x-.22*s,.22*s,z-.12*s,.26*s,.20*s,.24*s,seed%2?0x74925f:0x86ac72,0);
    };
    shrub(-12.7,4.4,1.0,2);
    // Wispy grass tufts: thin blades leaning out from a small base.
    const tuft=(x:number,z:number,s:number,seed:number)=>{
      for(let b=0;b<7;b++){
        const a=seed*1.7+b*.9, lean=.10*s+(b%3)*.05*s;
        earth.tube([x,.02,z],[x+cos(a)*lean,.34*s+(b%2)*.09*s,z+sin(a)*lean],.020*s,.006*s,b%2?0x9dbb7d:0x86ac72,4,true);
      }
    };
    tuft(-11.6,1.1,.9,1);
    // Low flower patches: dark leaf mat + tiny mixed blooms, kept flat.
    const patch=(x:number,z:number,s:number,hues:readonly number[],seed:number)=>{
      earth.ball(x,.05*s,z,.48*s,.09*s,.42*s,0x6f9a63,0);
      for(let b=0;b<8;b++){
        const a=seed*2.1+b*.8, rr=(.10+(b%4)*.09)*s;
        earth.ball(x+cos(a)*rr,.11*s,z+sin(a)*rr,.055*s,.05*s,.055*s,hues[b%hues.length]!,0);
      }
    };
    patch(-7.6,6.6,.9,[0xf2e3c6,0xf6d98a,0xfaf0e2],2);
    earth.markWind(meadowStart,0,.45);
    // Mushroom pair, grouped with the west shrub.
    {
      const mx=-13.3,mz=5.5;
      earth.tube([mx,.02,mz],[mx,.20,mz],.045,.035,0xf3e7d3,5,true);
      earth.ball(mx,.23,mz,.16,.10,.16,0xd98a76,0);
      earth.tube([mx+.22,.02,mz+.14],[mx+.22,.13,mz+.14],.034,.027,0xf3e7d3,5,true);
      earth.ball(mx+.22,.155,mz+.14,.115,.075,.115,0xe5a58d,0);
    }
    // One weathered stone, grouped with the north-west flower mound.
    earth.ball(-13.3,.06,-.6,.26,.11,.21,0xbdb5a5,0);
    // Cozy cream-linen coastal hammock slung between two timber posts at (-10.9, 2.8)
    const hx=-10.9, hz=2.8, hAng=.32;
    const hp=(u:number,y:number,v:number):P=>[hx+u*cos(hAng)-v*sin(hAng),y,hz+u*sin(hAng)+v*cos(hAng)];
    for(const s of [-1,1]){
      earth.tube(hp(s*1.28,0,0),hp(s*1.36,1.12,0),.055,.046,0xb89370,6);
      earth.ball(...hp(s*1.36,1.14,0),.062,.062,.062,0xd7b77d,0);
    }
    const hSteps=8;
    for(let i=0;i<hSteps;i++){
      const t0=i/hSteps, t1=(i+1)/hSteps;
      const u0=lerp(-1.26,1.26,t0), u1=lerp(-1.26,1.26,t1);
      const sag=(t:number)=>1.02-.56*sin(t*Math.PI);
      const w=(t:number)=>.10+.32*sin(t*Math.PI);
      const y0=sag(t0), y1=sag(t1), w0=w(t0), w1=w(t1);
      const col=i%2===0?CREAM:0xf0d5dc;
      earth.quad(hp(u0,y0,-w0),hp(u0,y0,w0),hp(u1,y1,w1),hp(u1,y1,-w1),col);
      earth.quad(hp(u0,y0,w0),hp(u0,y0,-w0),hp(u1,y1,-w1),hp(u1,y1,w1),col);
    }
    // Cream pillow tucked in the hammock
    earth.ball(...hp(-.52,.62,0),.16,.09,.22,PINK,0);
  }

  // Daytime flower dressing (Jade 2026-12-14), all inside the existing
  // earth batch: puffy three-colour hydrangea clusters hugging the white
  // fence, the gate flanks and the fountain ring, plus a sparse scatter
  // of tiny wildflowers over the open island lawn.
  {
    const groundY=(x:number,z:number)=>{
      const u=Math.hypot(x,z)/malibuShore(Math.atan2(z,x));
      return .016-.172*smooth((u-.840)/.16);
    };
    const hydrangea=(x:number,z:number,s:number,seed:number)=>{
      const y=groundY(x,z),plantStart=earth.p.length;
      const leafCols=[0x7fb069,0x8fbc77,0x74a562] as const;
      const bloomCols=[0xf7c3d4,0xbcd9f5,0xfff6ea] as const; // pale pink / baby blue / cream
      earth.ball(x,y+.16*s,z,.46*s,.30*s,.42*s,leafCols[seed%3]!,0);
      earth.ball(x+.30*s,y+.22*s,z+.14*s,.30*s,.22*s,.28*s,leafCols[(seed+1)%3]!,0);
      earth.ball(x-.28*s,y+.20*s,z-.12*s,.28*s,.20*s,.26*s,leafCols[(seed+2)%3]!,0);
      for(let b=0;b<8;b++){
        const a=seed*1.93+b*2.4, rr=(.13+(b%3)*.11)*s;
        const bx=x+cos(a)*rr, bz=z+sin(a)*rr*.8;
        earth.ball(bx,y+(.36+(b%2)*.09)*s,bz,(.105+(b%3)*.018)*s,(.095+(b%3)*.016)*s,(.105+(b%3)*.018)*s,bloomCols[(seed+b)%3]!,0);
      }
      earth.markWind(plantStart,y,.48*s);
    };
    // Fence bottom (outside face), gate flanks, fountain ring.
    const HYDRANGEAS:[number,number,number][]=[
      [-5.2,7.8,1.0],[4.3,7.8,.9],[-7.1,2.2,.95],[-7.1,-3.6,.85],[6.0,-1.6,.9],
      [-1.7,8.75,.9],[2.8,8.75,.9],
      [-4.95,4.95,.85],[-1.8,6.2,.8],[-3.6,3.9,.75],
    ];
    HYDRANGEAS.forEach(([x,z,s],i)=>hydrangea(x,z,s,i+1));
    // Wildflower pinpricks on the open lawn only — deterministic scatter,
    // kept clear of the house, paths, pool, parking and the bridgehead.
    let ws=987654321;
    const wrand=()=>{ws=(ws*1664525+1013904223)>>>0;return ws/4294967296;};
    const wildCols=[0xffffff,0xffe89a,0xf8cdd8] as const;
    let placed=0,guard=0;
    while(placed<110&&guard++<900){
      const a=wrand()*tau, u=.06+.74*wrand();
      const r=malibuShore(a)*u, x=r*cos(a), z=r*sin(a);
      if(x>-7.6&&x<6.6&&z>-8.2&&z<8.2)continue;                    // house + courtyard
      if(Math.hypot(x-10.45,z-4.1)<3.7)continue;                    // pool
      if(x>-14&&x<-8.8&&z>-10&&z<-4.6)continue;                     // NW parking
      if(z>6.6&&z<12.2&&x>-5.6&&x<13.6)continue;                    // stone avenues
      if(x>-13.4&&x<-7.6&&z>-13.4&&z<-8.6)continue;                 // bridgehead
      earth.ball(x,groundY(x,z)+.022,z,.030+wrand()*.016,.026+wrand()*.012,.030+wrand()*.016,wildCols[placed%3]!,0);
      placed++;
    }
  }

  addFenceBorders(earth);
  // A single optional night-only opaque batch: grounded architectural lamps,
  // warm villa windows, and distant coastal starry pin-lights (no floating water/palm blobs).
  // (breath is created earlier, before the palms are planted.)
  // Share the three existing batches: no additional materials, dynamic lights
  // or independently drawn props for the village.
  addVillagePier(earth,water,night,malibuShore);
  addVillageShops(earth,night);
  addMalibuCabriolet(earth);
  addMalibuPeninsula(earth);
  addSeaBridge(earth,night);
  const lightsStart=night.p.length;
  addFarShoreLights(night,ridgeHeight);
  const lightsEnd=night.p.length;
  const wheelPropsStart=earth.p.length/3;
  addBayWheelPlaza(earth,night);
  const wheelPropsEnd=earth.p.length/3;
  addMalibuSceneryHills(earth,night,ridgeHeight);
  addMalibuWestDock(earth,water,night,malibuShore);
  const boatLandStart=earth.p.length,boatWaterStart=water.p.length;
  addBayBoats(earth,water,night,waterY);
  earth.hideAtBedtime(boatLandStart);water.hideAtBedtime(boatWaterStart);
  const islandGrade=(x:number,z:number)=>.016-.172*smooth(
    (Math.hypot(x,z)/malibuShore(Math.atan2(z,x))-.840)/.16);
  addVillageHomes(earth,night,islandGrade,breath);
  addIslandWalk(earth);
  addRoseWalk(earth,night,breath);
  addBayLounge(earth,night);
  addCoastalVillageLife(earth,night,malibuShore);
  const nightMesh=night.mesh("malibu_night_accents",false,[lightsStart/3,lightsEnd/3]);
  if(nightMesh.material instanceof T.MeshBasicMaterial){
    nightMesh.material.transparent=true;
    nightMesh.material.opacity=0;
    nightMesh.material.depthWrite=false;
    nightMesh.renderOrder=12;
    installFarLightsFog(nightMesh.material);
    const clock=installBayFire(nightMesh.material);
    nightMesh.userData.bayFireClock=clock;
    breath.install(nightMesh.geometry,nightMesh.material,clock);
  }
  nightMesh.visible=false;
  const land=earth.mesh("malibu_coastal_static_batch",true,[ridgeStart/3,ridgeEnd/3],[[wheelTerrainStart,wheelTerrainEnd],[wheelPropsStart,wheelPropsEnd]]);
  if(!(land.material instanceof T.MeshLambertMaterial))throw new Error("Malibu land must be Lambert");
  g.userData.setRidgePhase=installRidgeHaze(land as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>);
  const sea=water.mesh("malibu_sea_and_pool_batch",false);
  if(!(sea.material instanceof T.MeshBasicMaterial))throw new Error("Malibu sea must be unlit");
  const seaSky=installNightWater(sea.material);
  const setSea=seaSky.setPhase;
  sea.userData.setSkyBodies=seaSky.setBodies;
  sea.userData.tickSkyBodies=seaSky.tick;
  sea.userData.setWeather=seaSky.setWeather;
  const poolEffect=installPoolCaustics(sea.material,MALIBU_POOL);
  const coastAwake={value:1};
  installBedtimeMask(land,coastAwake);installBedtimeMask(sea,coastAwake);
  sea.userData.poolCaustics={tick:poolEffect.tick,pool:MALIBU_POOL};
  const wheel=createBayWheel(new PaintBatch(),ridgeHeight);
  const coastalLife=createCoastalLifeActors(ridgeHeight,malibuShore);
  land.add(wheel,coastalLife);
  g.userData.setSeaPhase=(phase:Parameters<typeof setSea>[0])=>{
    const w=typeof phase==="string"?singlePhase(phase):phase;
    const discrete=dominantPhase(w);
    setSea(w);poolEffect.setPhase(discrete);wheel.userData.setWheelPhase?.(discrete);
    coastalLife.userData.setCoastalPhase?.(discrete);
    nightMesh.material.opacity=weighted(w,[0,0,.35,1]);
  };
  g.userData.setSeaMix=(w:PhaseWeights,awake=1)=>{
    setSea(w);
    coastAwake.value=awake;
    poolEffect.setAwake(awake);
    poolEffect.setMix(w);
    // Actors include the relay cars, ferry with its guests, sailboats,
    // kayaks, swimmers and strollers. Binder skips an invisible host.
    coastalLife.visible=awake>.005;
    wheel.userData.setWheelAwake?.(awake);
    const lamps=weighted(w,[0,0,.35,1])*awake;
    nightMesh.material.opacity=lamps;
    nightMesh.visible=lamps>.001;
  };
  g.add(land,sea,nightMesh);
  return g;
}
