import * as T from "three";
import type { PaintBatch } from "./malibu";
import { ROSE_POINT } from "./malibuRoseWalk";

type P=[number,number,number];
const {sin,cos,PI}=Math;
const start=ROSE_POINT.z-ROSE_POINT.r*cos(PI/8);
const half=ROSE_POINT.r*sin(PI/8);
const knots=[
  [ROSE_POINT.x,start],[-1.24,-28.1],[-.50,-29.6],[1.89,-31.4],[4.62,-34.2],
  [4.91,-36.4],[3.23,-38.72],[-1.76,-41.96],[-4.13,-44.91],[-3.7,-47.3],
  [-.53,-50.22],[3.36,-52.96],[5.24,-55.82],[4.8,-58.98],[1.22,-62.37],
  [-.48,-65.52],[-.82,-69.90],
] as const;

// Uniform Catmull–Rom through the rose deck's open chord. Keep the
// cross-cuts normal to the walk, even on the two sweeping bends.
export function lane(t:number){
  const last=knots.length-1,i=Math.max(0,Math.min(last-1,Math.floor(t))),u=t-i;
  const p=knots[i]!,q=knots[i+1]!,prev=knots[Math.max(0,i-1)]!,next=knots[Math.min(last,i+2)]!;
  function at(j:0|1){
    const a=p[j],b=q[j],m=(i===0&&j===0)?0:(b-prev[j])*.5,n=(next[j]-a)*.5;
    const c=3*(b-a)-2*m-n,d=2*(a-b)+m+n;
    return [a+u*(m+u*(c+u*d)),m+u*(2*c+3*d*u)] as const;
  }
  const [x,dx]=at(0),[z,dz]=at(1),len=Math.hypot(dx,dz);
  return {x,z,nx:-dz/len,nz:dx/len,w:half*(1-.49*t/last)};
}

export function addCoastalLane(land:PaintBatch,night:PaintBatch,grade:(z:number)=>number){
  const sand=0xffe6be;
  const point=(t:number,side:number):P=>{
    const p=lane(t),z=p.z+side*p.w*p.nz;
    const h=grade(z)+.011;
    return [p.x+side*p.w*p.nx,t<1?h*t+ROSE_POINT.y*(1-t):h,z];
  };
  const steps=(knots.length-1)*8;
  for(let i=0;i<steps;i++){
    const t=i/8,s=(i+1)/8;
    const a=point(t,-1),b=point(t,1),c=point(s,1),d=point(s,-1);
    land.quad(a,b,c,d,sand);
    if(i<8)for(const [j,k] of [[d,a],[b,c]] as const)
      land.quad(j,[j[0],j[1]-.07,j[2]],[k[0],k[1]-.07,k[2]],k,0xb38360);
  }
  // Four individual bent trunks. The fronds follow a drooping arc with a
  // raised midrib, shaded on both sides for the view below their crowns.
  for(const [x,z,h,bend,yaw] of [
    [-4.89,-33.5,4.76,.93,.67],[7.25,-31.8,4.17,-.78,2.92],
    [-1.32,-46.2,3.94,.43,1.06],[-12.32,-54.6,4.82,-.91,4.17],
  ] as const){
    const stem=(t:number):P=>[x+bend*(1.83*t-.83*t*t),grade(z)-.07+h*t,z+.39*sin(yaw)*t];
    for(let j=0;j<6;j++){
      const r=.143-.013*j;
      land.tube(stem(j/6),stem((j+1)/6),r,r-.011,j%2?0xc79370:0xd6a47c,6,true);
    }
    const [X,Y,Z]=stem(1);
    for(let j=0;j<10;j++){
      const a=yaw+j*2.39996,l=h*(.319+.064*sin(2.7*j+yaw)),lift=.97+.54*cos(j*2.03);
      const frond=(t:number,w:number):P=>{
        const u=t*l,v=w*.135*l*sin(PI*t);
        return [X+u*cos(a)-v*sin(a),Y+l*t*(lift-1.33*t)-.33*Math.abs(v),Z+u*sin(a)+v*cos(a)];
      };
      for(const side of [-1,1]){
        const k=side>0?0x65bd84:0x50af87;
        const near=frond(.34,side),r=frond(.68,side),a=frond(.34,0),b=frond(.68,0);
        for(const [p,q,s] of [[stem(1),near,a],[near,r,a],[a,r,b],[b,r,frond(1,0)]] as const){
          land.tri(p,q,s,k,0x8ccc7d,k);
          land.tri(p,s,q,k,k,0x8ccc7d);
        }
      }
    }
  }

  // Sparse pale blooms nestled into the grass. No lanterns along the lane.
  for(const [x,z,size] of [[.71,-28.88,.78],[-4.74,-33.18,1.1],[6.96,-32.25,1.22],
    [5.03,-39.89,1.15],[-6.13,-44.3,1.22],[1.84,-50.63,.98]] as const){
    for(let i=0;i<5;i++){
      const r=size*(.22+.074*cos(i*2.41)),u=x+(i-2)*size*.29,v=z+size*.154*sin(i*2.2),y=grade(v);
      land.ball(u,y+.011,v,r*1.32,r*.55,r,0x99d884);
      land.ball(u,y+.48*r,v,r*.66,r*.42,r*.68,[0xffe5da,0xfff6c7,0xffc6d4][i%3]!);
    }
  }

  // A single undulating surface, rather than a row of overlapping cones.
  // The sides and ends ease into the lawn; high points fade to sea glass.
  const hill=(i:number,j:number):P=>{
    const x=(i-25)*1.68,z=-73.8-j*2.25;
    const swell=(cx:number,cz:number,w:number,d:number)=>Math.exp(-(((x-cx)/w)**2+((z-cz)/d)**2));
    const h=2.72*swell(-28,-83,8.6,5.34)+3.6*swell(-14,-87,11,6.7)
      +2.6*swell(5,-95,16,7.1)+3.32*swell(19,-85,10,6.36);
    return [x,grade(z)-.18+h,z];
  };
  const haze=([,y,z]:P)=>new T.Color(0x94cea2).lerp(new T.Color(0x86c6d7),
    Math.min(1,.14*y+.023*(-z-74)));
  const hillStart=land.p.length/3;
  for(let i=0;i<50;i++)for(let j=0;j<16;j++){
    const a=hill(i,j),b=hill(i+1,j),c=hill(i+1,j+1),d=hill(i,j+1);
    if([a,b,c,d].every(([,y,z])=>y<grade(z)-.04))continue;
    land.quad(a,b,c,d,haze(a),haze(b),haze(c),haze(d));
  }

  // Diffuse sky wash on the far slopes. The per-vertex gradient carries
  // the relief; use a common normal so the triangle seams never show.
  land.skyWash=[hillStart,land.p.length/3];

  // The last soft bend leads right to the porch, leaving the central
  // sightline through the rose arch open all the way to the little village.
  const village=[
    [-7.84,-61.4,1.94],[5.88,-66.32,2.06],[-4.52,-67.1,1.62],[-.82,-70.22,1.9],
  ] as const;
  for(const [i,[x,z,s]] of village.entries()){
    const p=(u:number,v:number,w:number):P=>[x+s*u,grade(z)+v*s,z+w*s];
    const k=[0xfa9fa9,0x87d6ca,0xffc779][i%3]!,wall=0xfffae8;
    land.box(...p(.34,.975,-.22),s*.132,s*.51,s*.14,wall);
    land.box(...p(.34,1.241,-.22),s*.174,s*.06,s*.18,k);
    land.quad(p(-.116,-.028,.466),p(.116,-.028,.466),p(.116,.49,.466),p(-.116,.49,.466),0x975951);
    land.quad(p(-.078,.737,.468),p(.078,.737,.468),p(.078,.887,.468),p(-.078,.887,.468),0x729eb0);
    night.quad(p(-.068,.745,.471),p(.068,.745,.471),p(.068,.879,.471),p(-.068,.879,.471),0xffbc77);
    for(const side of [-1,1]){
      const a=p(-.62*side,-.04,.46*side),b=p(.62*side,-.04,.46*side),c=p(.62*side,.72,.46*side),d=p(-.62*side,.72,.46*side);
      land.quad(a,b,c,d,wall);
      land.tri(d,c,p(0,1.14,.46*side),wall);
      land.quad(b,p(.62*side,-.04,-.46*side),p(.62*side,.72,-.46*side),c,0xe8d4bb);
      land.quad(p(.69*side,.67,.53*side),p(.69*side,.67,-.53*side),p(0,1.14,-.53*side),p(0,1.14,.53*side),k);
      const A=p(0,1.13,.531),B=p(.69*side,.66,.531),C=p(.69*side,.714,.531),D=p(0,1.181,.531);
      if(side>0)land.quad(A,B,C,D,0xfffbde);else land.quad(D,C,B,A,0xfffbde);
      const u=side*.37;
      land.quad(p(u-.123,.225,.468),p(u+.123,.225,.468),p(u+.123,.573,.468),p(u-.123,.573,.468),0x72a4b4);
      land.quad(p(u-.018,.225,.48),p(u+.018,.225,.48),p(u+.018,.573,.48),p(u-.018,.573,.48),wall);
      land.quad(p(u-.123,.404,.482),p(u+.123,.404,.482),p(u+.123,.435,.482),p(u-.123,.435,.482),wall);
      land.box(...p(u,.218,.49),s*.31,s*.038,s*.096,wall);
      if(side>0||i===1)night.quad(p(u-.115,.25,.475),p(u+.115,.25,.475),p(u+.115,.56,.475),p(u-.115,.56,.475),0xffc874,0xffdb90,0xffecbf,0xffd891);
    }
  }
}
