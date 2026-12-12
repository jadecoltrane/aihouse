import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const TAU=Math.PI*2,C=Math.cos,S=Math.sin,lerp=T.MathUtils.lerp;
const CREAM=0xfff7ea, PINK=0xf49db5, ROSE=0xdd729e, GOLD=0xffcf9d, WATER_Y=-.141;
export const MALIBU_VILLAGE_PIER={angle:.52,landBack:2.06,len:7.24,deckY:.19,half:.84,extraHead:1.24,lighthouse:[47,26]} as const;

export function addVillagePier(earth:PaintBatch,water:PaintBatch,night:PaintBatch,shore:(a:number)=>number):void{
  const {angle,landBack,len,deckY,half,extraHead,lighthouse}=MALIBU_VILLAGE_PIER;
  // Posts/rigging end inside decks, rail corners or shore; omit the hidden
  // tube caps to give the mobile geometry budget back to nearby detail.
  const pipe=(a:P,b:P,ra:number,rb:number,k:number,n=7)=>{
    const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),L=v.length();
    if(L<.00001)return;
    const quat=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.divideScalar(L));
    const middle=A.lerp(B,.5);
    earth.geo(new T.CylinderGeometry(rb,ra,L,n,1,true).applyQuaternion(quat).translate(middle.x,middle.y,middle.z),k);
  };
  const ink=(pt:P,rx:number,ry:number,rz:number,k:number)=>{
    night.geo(new T.OctahedronGeometry(1).scale(rx,ry,rz).translate(...pt),k);
  };
  const c=C(angle),s=S(angle),root=shore(angle)-landBack;
  const P=(u:number,v:number,y:number):P=>[(root+u)*c-v*s,y,(root+u)*s+v*c];
  const path=(a:P,b:P,w:number)=>{
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),nx=-dz/l*w,nz=dx/l*w;
    const p=(u:number,v:number,y:number):P=>[lerp(a[0],b[0],u)+nx*v,y,lerp(a[2],b[2],u)+nz*v];
    for(let k=0;k<Math.ceil(l/.52);k++){
      const u=k/Math.ceil(l/.52),v=(k+1)/Math.ceil(l/.52);
      for (let i=0;i<3;i++){
        const j=-1+i*2/3,j1=j+2/3;
        earth.quad(p(u,j,.056),p(u,j1,.056),p(v,j1,.056),p(v,j,.056),[0xf1daa9,0xf7e0b4,0xf4d9a9,0xf5dfb1][(k+i*3)%4]!);
      }
    }
  };
  // Connect at the east lip of the existing pedestrian court, behind the
  // pool and clear of the southwest viewing wedge.
  const connector:P[]=[[14.79,.056,11.12],[17.3,.056,11.23],P(-1.1,0,.056),P(0,0,.056)];
  for(let i=1;i<connector.length;i++)path(connector[i-1]!,connector[i]!,.64);

  const DEPTH=.105;
  const wood=[0xe4b889,0xecc291,0xedc899,0xe4bb8d,0xf1c99e];
  const floor=(u:number)=>lerp(.08,deckY,T.MathUtils.clamp(u/1.18,0,1));
  function plank(u:number,v:number,w:number,j:number){
    const wrap=(q:number,a:number,d=0)=>P(q,a,floor(q)-d);
    const A=wrap(u,-w),B=wrap(u,w),F=wrap(v,w),D=wrap(v,-w);
    const a=wrap(u,-w,DEPTH),b=wrap(u,w,DEPTH),f=wrap(v,w,DEPTH),d=wrap(v,-w,DEPTH);
    earth.quad(A,B,F,D,wood[j%wood.length]!);
    earth.quad(A,D,d,a,0xc69b72);
    earth.quad(F,B,b,f,0xc69b72);
    if(j===0)earth.quad(B,A,a,b,0xc79d79);
    if(v>=len-.001)earth.quad(D,F,f,d,0xc79d79);
  }
  // Narrowly inset slats on a continuous walking surface; legs are below water,
  // with a broad enough end platform for people to turn around.
  const slats=29;
  for(let j=0;j<slats;j++){
    const u=j*len/slats,v=(j+1)*len/slats,w=u>len-1.48?half+extraHead*.30:half;
    plank(u,v,w,j);
    if(j%2===0){
      const inset=.008, u1=v-.009;
      earth.quad(P(u1-inset,-w+.04,floor(u1)+.0012),P(u1-inset,w-.04,floor(u1)+.0012),
        P(u1,w-.04,floor(u1)+.0012),P(u1,-w+.04,floor(u1)+.0012),0xb7906c);
    }
  }
  for(const u of [.22,1.59,3.17,4.88,6.42,7.04]){
    const end=u>len-1.48, w=end?half+.30:half-.09;
    for(const j of [-w,w])pipe(P(u,j,-.285),P(u,j,floor(u)-.03),.073,.059,0xb98b6f,6);
    pipe(P(u,-w,deckY-.13),P(u,w,deckY-.13),.045,.045,0xc69e75,5);
  }
  // One light handrail, leaving the other edge visibly open for yacht boarding.
  for(const u of [1.05,2.02,3.01,4,5.0,6.0,7.08]){
    const w=u>len-1.48?half+.30:half-.07;
    pipe(P(u,-w,floor(u)),P(u,-w,floor(u)+.37),.034,.029,CREAM,6);
    ink(P(u,-w,floor(u)+.375),.036,.028,.035,GOLD);
  }
  for(const [from,to] of [[1.05,2.02],[2.02,3.01],[3.01,4.0],[4.0,5.0],[5.0,5.75],[6.0,7.08]] as const){
    const w=from>len-1.48?half+.30:half-.07;
    pipe(P(from,-w,floor(from)+.318),P(to,-w,floor(to)+.318),.025,.025,0xffebd5,5);
  }
  pipe(P(7.07,-1.14,deckY+.28),P(7.07,1.05,deckY+.28),.025,.025,CREAM,5);
  pipe(P(7.07,1.05,deckY),P(7.07,1.05,deckY+.36),.033,.026,CREAM,5);
  for(const u of [4.57,6.56])pipe(P(u,half+.012,deckY),P(u,half+.012,deckY+.17),.027,.036,0xc69077,6);

  const yacht=P(5.35,2.39,0);
  const local=(u:number,v:number,y:number):P=>[yacht[0]+u*c-v*s,y,yacht[2]+u*s+v*c];
  const ship=[
    [-1.6,-.52],[-1.6,.52],[-.34,.62],[.91,.53],[1.42,.29],[1.83,0],[1.42,-.29],[.91,-.53],[-.34,-.62]
  ] as const;
  const colors=[0xeba0b7,0xf4afc0,0xffe7ea,0xef9db9,0xf1a6c2];
  const ring=(i:number,scale:number,y:number):P=>{const [u,v]=ship[i%ship.length]!;return local(u*scale,v*scale,y+(u>1.42?.036:0));};
  for(let i=0;i<ship.length;i++){
    const t=i+1;
    earth.quad(ring(t,1,.28),ring(i,1,.28),ring(i,.91,.012),ring(t,.91,.012),CREAM);
    earth.quad(ring(t,.91,.012),ring(i,.91,.012),ring(i,.79,-.116),ring(t,.79,-.116),colors[i%colors.length]!);
    earth.quad(ring(t,.79,-.116),ring(i,.79,-.116),ring(i,.60,-.238),ring(t,.60,-.238),0xc9839d);
    earth.tri(local(0,0,.28),ring(i,1,.28),ring(t,1,.28),0xffe5db);
    pipe(ring(i,1,.290),ring(t,1,.290),.022,.022,0xf6c3c7,5);
  }
  const cabin=(u:number,v:number,y:number,w:number,h:number,d:number,k:number)=>{
    const p=local(u,v,y);earth.box(...p,w,h,d,k,-angle);
  };
  cabin(-.25,0,.43,1.56,.30,.84,CREAM);
  cabin(-.21,0,.673,1.56,.101,.83,ROSE);
  cabin(-.21,0,.741,1.44,.041,.75,PINK);
  // Dark sea glass is opaque, split by ivory mullions and not all one black panel.
  for(const side of [-1,1]){
    for(const u of [-.64,-.21,.24]){
      cabin(u,side*.425,.51,.31,.115,.013,0x6eabae);
      cabin(u+.064,side*.434,.534,.162,.010,.012,0xa4d0cc);
    }
    pipe(local(-1.30,side*.37,.295),local(-1.30,side*.37,.466),.017,.017,CREAM,5);
    pipe(local(-.95,side*.43,.295),local(-.95,side*.43,.46),.017,.017,CREAM,5);
    pipe(local(-1.30,side*.37,.445),local(-.95,side*.43,.445),.014,.014,CREAM,5);
    ink(local(.39,side*.435,.51),.055,.059,.019,0xffd2ac);
  }
  cabin(.636,0,.53,.025,.118,.62,0x7daeb2);
  cabin(-1.36,0,.340,.23,.097,.69,ROSE);
  cabin(-1.45,0,.404,.071,.13,.67,PINK);
  cabin(1.02,0,.311,.46,.068,.55,0xf3a6ba);
  pipe(P(4.57,half+.03,deckY+.11),local(-1.38,-.52,.287),.011,.011,0xd8b596,4);
  pipe(P(6.57,half+.03,deckY+.11),local(.98,-.49,.287),.011,.011,0xd8b596,4);
  ink(local(1.74,0,.334),.037,.029,.040,0xa9e3ca);

  // Established southeastern island peak (raycast surface ~6.575); the
  // masonry plinth penetrates the slope, rather than floating on the crest.
  const [xL,zL]=lighthouse;
  const cyl=(bottom:number,top:number,a:number,b:number,k:number,n=12,open=false)=>{
    earth.geo(new T.CylinderGeometry(b,a,top-bottom,n,1,open).translate(xL,(bottom+top)*.5,zL),k);
  };
  cyl(5.85,6.85,.93,.87,0xe5ccb6);
  cyl(6.70,6.96,.875,.875,CREAM);
  const y0=6.90,band=.62,N=7;
  for(let i=0;i<N;i++){
    const b=y0+band*i,t=b+band;
    cyl(b,t,lerp(.74,.48,i/N),lerp(.74,.48,(i+1)/N),i%2?ROSE:CREAM,12,true);
  }
  const Y=y0+band*N;
  cyl(Y-.12,Y+.10,.72,.72,CREAM);
  cyl(Y+.085,Y+.62,.44,.44,0x82c7c2,10,true);
  for(let k=0;k<8;k++){
    const a=k/8*TAU,px=xL+.45*C(a),pz=zL+.45*S(a);
    pipe([px,Y+.08,pz],[px,Y+.646,pz],.024,.024,CREAM,5);
  }
  cyl(Y+.60,Y+.68,.55,.55,CREAM);
  cyl(Y+.67,Y+1.12,.57,.031,ROSE);
  earth.ball(xL,Y+1.153,zL,.085,.086,.085,CREAM,0);
  // Seaward gallery railing, no faux spotlight draw.
  for(let i=0;i<10;i++){
    const a=i/10*TAU,b=(i+1)/10*TAU,px=xL+.625*C(a),pz=zL+.625*S(a);
    pipe([px,Y+.095,pz],[px,Y+.369,pz],.018,.018,ROSE,4);
    pipe([px,Y+.356,pz],[xL+.625*C(b),Y+.356,zL+.625*S(b)],.016,.016,ROSE,4);
  }
  night.geo(new T.CylinderGeometry(.443,.443,.49,12,1,true).translate(xL,Y+.363,zL),0xe9ac75);

  // Far sailboats have proper waterline hulls and paired fabric sails. These
  // are static horizon landmarks, not pickable or animated scene objects.
  for(const [x,z,k,a] of [[-8,31,.83,.36],[7,30,1.10,-.21],[8,40,.93,-.48],[31,22,.79,.40]] as const){
    const c=C(a),s=S(a),P=(u:number,v:number,y:number):P=>[x+(u*c-v*s)*k,y,z+(u*s+v*c)*k];
    const A=P(-.65,-.23,.079),B=P(-.65,.23,.079),F=P(.83,0,.114),D=P(.0,-.29,.079),E=P(.0,.29,.079);
    earth.tri(A,B,F,CREAM);
    earth.quad(A,D,P(0,-.19,-.202),P(-.61,-.149,-.19),0xffead6);
    earth.quad(E,B,P(-.61,.149,-.19),P(0,.19,-.202),0xffead6);
    earth.tri(F,D,P(0,-.19,-.202),PINK);
    earth.tri(E,F,P(0,.19,-.202),PINK);
    earth.quad(A,B,P(-.61,.149,-.19),P(-.61,-.149,-.19),CREAM);
    pipe(P(-.13,0,.05),P(-.13,0,1.29*k),.016,.009,0xc8a48a,4);
    const sailA=P(-.15,.007,1.232*k),sailB=P(-.15,.026,.226*k),sailC=P(-.67,.105,.204*k);
    earth.tri(sailA,sailB,sailC,CREAM);earth.tri(sailA,sailC,sailB,0xffefe8);
    const f0=P(-.111,-.005,1.11*k),f1=P(-.04,-.044,.266*k),f2=P(.58,-.14,.196*k);
    earth.tri(f0,f1,f2,0xfff8ed);earth.tri(f0,f2,f1,0xf2dade);
    ink(P(.5,0,.099),.025,.024,.025,GOLD);
    const W=WATER_Y+.0074;
    water.quad(P(-1.64,-.05,W),P(-1.05,.045,W),P(-.57,.11,W),P(-.8,-.069,W),0x9aeadc);
  }
}
