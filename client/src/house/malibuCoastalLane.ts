import * as T from "three";
import type { BreathingLights } from "./breathingLights";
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

export function addCoastalLane(land:PaintBatch,night:PaintBatch,grade:(z:number)=>number,breath:BreathingLights){
  const ochre=[0xf3c995,0xeab789,0xeec190,0xf7d1a6];
  const point=(t:number,side:number):P=>{
    const p=lane(t),z=p.z+side*p.w*p.nz;
    const h=grade(z)+.011;
    return [p.x+side*p.w*p.nx,t<1?h*t+ROSE_POINT.y*(1-t):h,z];
  };
  const steps=(knots.length-1)*8;
  for(let i=0;i<steps;i++){
    const t=i/8,s=(i+1)/8;
    const a=point(t,-1),b=point(t,1),c=point(s,1),d=point(s,-1);
    land.quad(a,b,c,d,ochre[(i*3+(i>>2))%4]!);
    if(i<8)for(const [j,k] of [[d,a],[b,c]] as const)
      land.quad(j,[j[0],j[1]-.07,j[2]],[k[0],k[1]-.07,k[2]],k,0xb38360);
  }
  // Small grounded bronze lanterns. Alternate verges so lights never
  // line up into a picket fence from the low angle through the arch.
  for(let i=0;i<31;i++){
    const t=.52+i*.493,p=lane(t),s=(i%2?1:-1)*(p.w+.205);
    const x=p.x+p.nx*s,z=p.z+p.nz*s,y=grade(z),k=1-.013*i;
    const post=(v:number):P=>[x,y+k*v,z];
    land.tube(post(-.013),post(.62),.046*k,.032*k,0x9d7055,4,true);
    land.tube(post(.455),post(.658),.092*k,.120*k,0xffedb1,4,true);
    const phase=t*.173+x*.117;
    breath.mark(phase,()=>night.tube(post(.45),post(.66),.099*k,.128*k,0xffdb81,4,true));
    // Warm light pools on the ground, respecting the local grade. No
    // extra dynamic lights, shadow maps or transparent sprite layers.
    const edge=(j:number):P=>{
      const v=z+.48*k*sin(j*PI/3);
      return [x+.48*k*cos(j*PI/3),grade(v)+.005,v];
    };
    breath.mark(phase,()=>{
      for(let j=0;j<6;j++)night.tri([x,y+.005,z],edge(j+1),edge(j),0xaf8656,0x244927,0x244927);
    });
    for(let j=0;j<4;j++){
      const corner=(j:number):P=>[x+.16*k*cos(j*PI/2),y+.66*k,z+.16*k*sin(j*PI/2)];
      land.tri(corner(j),post(.765),corner(j+1),0xbf8054);
    }
  }
  // A handful of overlapping palm groves rather than evenly spaced rows.
  const groves=[
    [-2.55,-31.5,2],[5.70,-30.3,3],[-2.64,-34.9,3],[8.68,-34.82,2],
    [-6.48,-39.8,3],[7.52,-42.13,3],[-10.18,-46.3,2],[-.40,-46.53,2],
    [14.65,-48.67,3],[-6.88,-52.32,3],[10.50,-54.27,3],[-1.8,-56.56,3],
    [2.48,-35.92,2],[11.41,-40.7,3],[-12.8,-50.4,3],
    [-12.88,-59.1,3],[14.2,-63.52,3],[-5.85,-65.72,2],[4.48,-72.1,3],[5.61,-26.67,2],
  ] as const;
  for(const [i,[a,b,n]] of groves.entries()){
    for(let j=0;j<n;j++){
      const angle=i*2.41+j*2.37,x=a+cos(angle)*j*1.11,z=b+sin(angle)*j*1.12,y=grade(z);
      const h=2.28+.65*cos(i*1.8+j*2.1)+.24*j;
      const crown:P=[x+.25*cos(angle),y+h,z+.26*sin(angle)];
      land.tube([x,y-.052,z],crown,.107,.056,0xb48c65,3,true);
      const greens=[0x479666,0x6abb5d,0x57ac76];
      for(let f=0;f<8;f++){
        const u=angle+f*2.399,r=h*(.35+.047*(f%3));
        const xyz=(t:number,w:number,v:number):P=>[crown[0]+r*(t*cos(u)-w*sin(u)),crown[1]+v*r,crown[2]+r*(t*sin(u)+w*cos(u))];
        const v=.14+.074*(f%3);
        const l=xyz(.45,-.215,v),rgt=xyz(.45,.215,v),mid=xyz(.52,0,v+.083);
        const tip=xyz(1,0,-.39+.16*(f%3)),shade=greens[f%3]!,bright=greens[(f+1)%3]!;
        land.tri(crown,rgt,mid,shade);
        land.tri(crown,mid,l,bright);
        land.tri(l,mid,tip,bright);
        land.tri(mid,rgt,tip,shade);
      }
    }
    for(let j=0;j<3;j++){
      const x=a+(j-1)*.89,z=b+sin(j+i)*.56+.62,y=grade(z),r=.86+.18*cos(i+j);
      const h=r*(.46+.13*cos(i*.81+j*2.67));
      const base=[0x4f925c,0x8db85e,0x628853][(i+j)%3]!;
      const ring=(k:number,q:number,v:number):P=>[x+q*r*cos(k*PI/2+.4),y+v*h,z+q*.84*r*sin(k*PI/2+.4)];
      for(let k=0;k<4;k++){
        const a=ring(k,.75,.77),b=ring(k+1,.75,.77);
        land.quad(ring(k,1,-.08),a,b,ring(k+1,1,-.08),0x458753,base,base,0x458753);
        land.tri(a,[x+.07,y+h*1.18,z],b,base,0xafd877,base);
      }
      breath.mark(x*.117+z*.137,()=>night.geo(new T.OctahedronGeometry(.066).translate(x+.12,y+h*1.08,z+.17*r),j===1?0xffdb94:0xffb978));
    }
  }
  // Let low crowns overlap behind the houses instead of ending at a
  // bare horizon. Stay below the skyline and away from lighthouse views.
  for(let j=0;j<22;j++){
    const x=(j-11)*1.79,z=-78-2.85*sin(j*2.36),r=1.93+.68*cos(j*1.59);
    land.geo(new T.OctahedronGeometry(1).scale(2.72,r,2.37).translate(x,grade(z),z),j%2?0x60a16d:0x7cb482);
  }
  // A staggered village terminates the view. The lane continues between
  // the first cottages and disappears under the last cottage's porch.
  const village=[
    [-9.01,-54.7,1.27],[9.31,-57.51,1.42],[-2.49,-59.57,1.23],[10.46,-61,1.74],
    [-7.73,-62.2,1.74],[5.54,-64.16,1.54],[-3.61,-67.51,1.24],[1.79,-68.31,1.26],
    [-.82,-70.22,1.76],[-11.42,-68.84,1.51],[8.44,-71.56,1.69],
  ] as const;
  for(const [i,[x,z,s]] of village.entries()){
    const p=(u:number,v:number,w:number):P=>[x+s*u,grade(z)+v*s,z+w*s];
    const k=[0xf0a0a4,0x94c5bc,0xeda686][i%3]!,wall=0xffebcd;
    land.quad(p(-.116,-.028,.466),p(.116,-.028,.466),p(.116,.49,.466),p(-.116,.49,.466),0x975951);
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
      night.quad(p(u-.115,.25,.475),p(u+.115,.25,.475),p(u+.115,.56,.475),p(u-.115,.56,.475),0xffc874,0xffdb90,0xffecbf,0xffd891);
    }
  }
}
