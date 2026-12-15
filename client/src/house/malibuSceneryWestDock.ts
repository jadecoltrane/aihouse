import * as T from "three";
import type { PaintBatch } from "./malibu";
import { BAY_WHEEL } from "./bayWheel";
import { GARDEN_STONES } from "./islandWalk";

type P=[number,number,number];
const mix=T.MathUtils.lerp,mod=T.MathUtils.clamp;
const C=Math.cos,S=Math.sin,CREAM=0xffefdb,WARM=0xffc68e,ROSE=0xe995b7,PINK=0xf6a4c5;
const SEA_Y=-.141;
export const MALIBU_WEST_DOCK={
  angle:2.77,landBack:2.22,len:4.86,half:.64,headY:.135,
  walkStart:[-6.53,14.49],launch:[3.54,-1.51],
  sails:[] as readonly (readonly [number,number])[],
} as const;

// Share the real approach curve with static beach-furniture placement.
export function westDockApproach(shore:(a:number)=>number){
  const {angle:shoreAngle,landBack,walkStart}=MALIBU_WEST_DOCK;
  const r0=shore(shoreAngle)-landBack,ox=r0*C(shoreAngle),oz=r0*S(shoreAngle);
  const angle=Math.atan2(BAY_WHEEL.z-oz,BAY_WHEEL.x-ox),c=C(angle),s=S(angle);
  const point=(u:number,v:number,y:number):P=>[ox+u*c-v*s,y,oz+u*s+v*c];
  const [ax,az]=walkStart;
  const controls=[new T.Vector3(ax,0,az),new T.Vector3(-8.75,0,14.45),new T.Vector3(-11.10,0,13.90),
    new T.Vector3(-13.85,0,12.17),new T.Vector3(-15.75,0,9.56),new T.Vector3(...point(-1.0,0,0)),
    new T.Vector3(...point(0,0,0))];
  return {angle,point,curve:new T.CatmullRomCurve3(controls,false,"centripetal")};
}

export function addMalibuWestDock(earth:PaintBatch,water:PaintBatch,night:PaintBatch,shore:(a:number)=>number):void{
  const {len,half,headY,walkStart,launch,sails}=MALIBU_WEST_DOCK;
  const {angle,point:P,curve}=westDockApproach(shore),c=C(angle),s=S(angle);
  const grade=(x:number,z:number)=>{
    // Same profile as the authored radial terrain, with headroom to keep
    // the pedestrian surface above the coarse original triangle grid.
    const u=Math.hypot(x,z)/shore(Math.atan2(z,x)),t=mod((u-.840)/.16,0,1);
    return .016-.172*t*t*(3-2*t);
  };
  const pipe=(a:P,b:P,ra:number,rb:number,k:number,n=5)=>earth.tube(a,b,ra,rb,k,n,true);
  const glow=(p:P,r:number,k=WARM)=>night.geo(new T.OctahedronGeometry(r).translate(...p),k);
  const [ax,az]=walkStart;
  const N=25,stones=GARDEN_STONES;
  const cross=(i:number,f:number):P=>{
    if(i===0)return [ax,.050,az-.56*f];
    const u=i/N,q=curve.getPoint(u),v=i===N?new T.Vector3(c,0,s):curve.getTangent(u);
    const k=mix(.56,half,Math.max(0,u-.81)/.19);
    const x=q.x-v.z*k*f,z=q.z+v.x*k*f;
    const h=i<3 ? mix(.050,grade(x,z)+.032,i/3) : grade(x,z)+.032;
    return [x,h,z];
  };
  // Sandstone follows the existing overlook bay exactly at the first edge,
  // curves away from the bench then widens into a real dock approach.
  for(let i=0;i<N;i++)for(let j=0;j<3;j++){
    const a=-1+j*2/3,b=a+2/3;
    earth.quad(cross(i,a),cross(i,b),cross(i+1,b),cross(i+1,a),stones[(i+j*3)%stones.length]!);
  }
  for(const i of [3,10,17,23]){
    const A=cross(i,1),B=cross(i,-1),p= i%2===0?A:B;
    const q:P=[p[0],p[1]+.068,p[2]];
    pipe(p,q,.023,.017,0xc69978,5);
    glow(q,.026);
  }
  const [startX,,startZ]=P(0,0,0),startY=grade(startX,startZ)+.032;
  const Y=(u:number)=>mix(startY,headY,mod(u/1.65,0,1));
  const W=(u:number)=>u>=3.50?half+.25:half;
  const slats=19,wood=[0xddb38b,0xe9c29a,0xe5bc90,0xf0c8a1];
  for(let i=0;i<slats;i++){
    const u=i/slats*len,v=(i+1)/slats*len,w=W(u);
    const a=i===0?cross(N,-1):P(u,-w,Y(u)),b=i===0?cross(N,1):P(u,w,Y(u));
    earth.quad(a,b,P(v,w,Y(v)),P(v,-w,Y(v)),wood[i%wood.length]!);
    earth.quad(a,P(v,-w,Y(v)),P(v,-w,Y(v)-.093),P(u,-w,Y(u)-.093),0xc79472);
    earth.quad(P(v,w,Y(v)),b,P(u,w,Y(u)-.093),P(v,w,Y(v)-.093),0xc79472);
    if(i%2===0){
      const A=v-.020,B=v-.010,h=Y(B)+.0019;
      earth.quad(P(A,-w+.025,h),P(A,w-.025,h),P(B,w-.025,h),P(B,-w+.025,h),0xb98f70);
    }
    if(i===slats-1)earth.quad(P(v,-w,Y(v)),P(v,w,Y(v)),P(v,w,Y(v)-.093),P(v,-w,Y(v)-.093),0xbb8b71);
  }
  for(const u of [.24,1.30,2.50,3.57,4.60]){
    for(const a of [-1,1])pipe(P(u,a*(W(u)-.065),-.293),P(u,a*(W(u)-.065),Y(u)),.068,.048,0xae8168);
  }
  for(const u of [1.47,2.41,3.32,3.62,4.65]){
    const a=W(u)-.062;
    pipe(P(u,a,Y(u)),P(u,a,Y(u)+.35),.025,.021,CREAM);
    if(u!==3.32)glow(P(u,a,Y(u)+.357),.029);
  }
  for(const [a,b] of [[1.47,2.41],[2.41,3.32],[3.62,4.65]] as const)
    pipe(P(a,W(a)-.062,Y(a)+.311),P(b,W(b)-.062,Y(b)+.311),.021,.021,CREAM);
  for(const u of [2.83,4.19])pipe(P(u,-W(u)+.05,Y(u)),P(u,-W(u)+.05,Y(u)+.105),.021,.024,0xb7836d);
  // Yacht side is intentionally open; only two short bollards hold its ties.

  const boatLandStart=earth.p.length,boatWaterStart=water.p.length;
  const [U,V]=launch;
  const boat=(u:number,v:number,y:number)=>P(U+u,V+v,y);
  const hull=[[-1.08,-.39],[-1.08,.39],[-.25,.43],[.49,.37],[.90,.22],[1.24,0],[.90,-.22],[.49,-.37],[-.25,-.43]] as const;
  const q=(id:number,r:number,y:number):P=>{const [u,v]=hull[id%hull.length]!;return boat(u*r,v*r,y+(u>1?.021:0));};
  for(let i=0;i<hull.length;i++){
    const j=i+1;
    earth.tri(boat(0,0,.203),q(i,1,.203),q(j,1,.203),0xf5dacd);
    earth.quad(q(j,1,.203),q(i,1,.203),q(i,.94,.001),q(j,.94,.001),CREAM);
    earth.quad(q(j,.94,.001),q(i,.94,.001),q(i,.82,-.115),q(j,.82,-.115),i%2===0?PINK:ROSE);
    earth.quad(q(j,.82,-.115),q(i,.82,-.115),q(i,.67,-.216),q(j,.67,-.216),0xd482a1);
  }
  const cabin=(u:number,v:number,y:number,w:number,h:number,d:number,k:number)=>{
    earth.box(...boat(u,v,y),w,h,d,k,-angle);
  };
  cabin(-.12,0,.315,1.03,.232,.58,CREAM);
  cabin(-.136,0,.472,1.12,.068,.61,PINK);
  cabin(-.808,0,.244,.217,.068,.50,ROSE);
  cabin(.536,0,.232,.34,.049,.40,PINK);
  for(const side of [-1,1]){
    cabin(-.19,side*.295,.379,.509,.074,.018,0x7bb5ba);
    cabin(-.18,side*.306,.379,.023,.075,.009,CREAM);
    pipe(boat(-.99,side*.293,.201),boat(-.99,side*.293,.318),.013,.012,CREAM,4);
    pipe(boat(-.99,side*.293,.313),boat(-.66,side*.333,.313),.013,.012,CREAM,4);
    glow(boat(.36,side*.317,.391),.025,0xffc198);
  }
  cabin(.403,0,.369,.022,.070,.441,0x90c9c6);
  pipe(P(2.83,-W(2.83)+.05,Y(2.83)+.087),boat(-.965,.382,.219),.011,.011,0xc49373,4);
  pipe(P(4.19,-W(4.19)+.05,Y(4.19)+.087),boat(.70,.326,.219),.011,.011,0xc49373,4);

  // Two small sails, with an actual mast and hull across the local waterline.
  for(const [i,[x,z]] of sails.entries()){
    const a=[.31,-.24][i]!,k=i===0?.97:.86,c=Math.cos(a),s=Math.sin(a);
    const R=(u:number,v:number,y:number):P=>[x+k*(c*u-s*v),y,z+k*(s*u+c*v)];
    const a0=R(-.68,-.193,.056),b0=R(-.68,.192,.056),n=R(.79,0,.087);
    earth.tri(a0,b0,n,CREAM);
    earth.quad(a0,n,R(.55,0,-.209),R(-.55,-.113,-.210),0xf9e3d2);
    earth.quad(n,b0,R(-.55,.113,-.210),R(.55,0,-.209),CREAM);
    earth.quad(b0,a0,R(-.55,-.113,-.210),R(-.55,.113,-.210),0xf1d3bd);
    pipe(R(-.064,0,.049),R(-.064,0,1.52*k),.015,.008,0xbfa393,4);
    const A=R(-.054,.003,1.43*k),B=R(-.051,.012,.204*k),C=R(-.64,.010,.178*k),D=R(.51,-.046,.172*k);
    earth.tri(A,B,C,CREAM);earth.tri(A,C,B,0xfff6eb);
    earth.tri(A,D,B,0xfffbef);earth.tri(A,B,D,0xf4e4df);
    glow(R(.39,0,.088),.019);
    const w=SEA_Y+.0067;
    water.quad(R(-1.27,-.048,w),R(-1.19,.040,w),R(-.74,.101,w),R(-.9,-.067,w),0xa2eddc);
  }
  earth.hideAtBedtime(boatLandStart);water.hideAtBedtime(boatWaterStart);
}
