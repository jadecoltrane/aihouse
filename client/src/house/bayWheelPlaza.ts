import { BAY_WHEEL } from "./bayWheel";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const ivory=0xf7eddb,mint=0x9fbfbd,pink=0xe9aaa8;

// Open wheel entry and boardwalk, no hut or permanent buildings on its slope.
export function addBayWheelPlaza(land:PaintBatch,night:PaintBatch,height:(x:number,z:number)=>number){
  const {x,z}=BAY_WHEEL,a=Math.atan2(-x,-z),c=Math.cos(a),s=Math.sin(a);
  const raw=(u:number,v:number):P=>[x+u*c+v*s,0,z-u*s+v*c];
  const grade=(u:number,v:number)=>{const [xx,,zz]=raw(u,v);return height(xx,zz);};
  const center=grade(0,0),g=grade(.48,1.82);
  if(!Number.isFinite(g)||g<-.03)return;
  const p=(u:number,y:number,v:number):P=>{const q=raw(u,v);q[1]=y;return q;};
  const beam=(a:P,b:P,r:number,k:number)=>land.tube(a,b,r,r,k,5,true);
  const archX=.48,archZ=1.82,base=g+.12;
  // A narrow slatted approach follows real slope. A small raised landing
  // near the trestle ties the entrance into the rotating wheel platform.
  const walk=(t:number,side:number):P=>{
    const u=.48*t+.12*Math.sin(Math.PI*t),v=.375+t*2.305,edge=u+side*.57;
    const height=Math.max(grade(u,v)+.11,grade(edge,v)+.069,
      center+.543-t*1.03);
    return p(edge,height,v);
  };
  for(let i=0;i<11;i++){
    const t=i/11,w=(i+1)/11,A=walk(t,-1),B=walk(w,-1),C=walk(w,1),D=walk(t,1);
    land.quad(A,B,C,D,[0xd7c1a9,0xe4c9ad,0xe1bfa3][i%3]!);
    const bottom=(q:P):P=>[q[0],height(q[0],q[2])-.012,q[2]];
    land.quad(A,bottom(A),bottom(B),B,0xa98c7d);
    land.quad(C,bottom(C),bottom(D),D,0xa98c7d);
  }
  for(const side of [-1,1]){
    const u=archX+side*.59,landY=grade(u,archZ);
    beam(p(u,landY-.05,archZ),p(u,base+1.13,archZ),.056,mint);
    land.box(...p(u,landY+.076,archZ),.172,.19,.188,ivory,a);
    night.tube(p(u,base+.93,archZ+.060),p(u,base+1.10,archZ+.060),.026,.026,0xffd59b,4);
  }
  const curve=(i:number,j=0):P=>{
    const t=i*Math.PI/12;
    return p(archX+(.59-j)*Math.cos(t),base+1.12+(.46-j)*Math.sin(t),archZ);
  };
  for(let i=0;i<12;i++){
    beam(curve(i),curve(i+1),.065,ivory);
    beam(curve(i,.108),curve(i+1,.108),.026,pink);
    if(i%2===1){
      const q=curve(i),offset=(y:number):P=>p(archX+.59*Math.cos(i*Math.PI/12),q[1]+y,archZ+.066);
      night.tube(offset(-.022),offset(.022),.030,.030,0xffd39a,5);
    }
  }
  const plaque=p(archX,base+1.53,archZ+.025);
  land.box(...plaque,.36,.148,.078,mint,a);
  // Two pink bench slats stand to the side of the approach.
  const benchX=1.47,benchZ=1.30,benY=grade(benchX,benchZ);
  if(Number.isFinite(benY)&&benY>=-.05){
    for(const x of [benchX-.35,benchX+.35])
      beam(p(x,grade(x,benchZ)-.04,benchZ),p(x,benY+.27,benchZ),.035,ivory);
    for(const v of [benchZ-.07,benchZ+.07])
      land.box(...p(benchX,benY+.28,v),.94,.061,.119,pink,a);
    land.box(...p(benchX,benY+.54,benchZ-.105),.91,.107,.062,pink,a);
    for(const x of [benchX-.36,benchX+.36])
      beam(p(x,benY+.22,benchZ),p(x,benY+.57,benchZ-.12),.023,ivory);
  }
}
