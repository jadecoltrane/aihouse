import * as T from "three";
import type { BreathingLights } from "./breathingLights";
import type { PaintBatch } from "./malibu";
import { GARDEN_STONES, ROSE_JUNCTION_STOPS, ROSE_LOOKOUT, ROSE_WALK_STATIONS, junctionRow, nearRoseApproach } from "./gardenPaving";
import { landGrade as peninsulaGrade } from "./malibuPeninsula";

type P=[number,number,number];
const {sin,cos,PI}=Math;
const milk=0xfff9ed, honey=0xffdc92;
export const ROSE_POINT=ROSE_LOOKOUT;
// Reuse the two established planting positions. Leave the space between them open.
export const ROSE_PATH_FLOWERS=[[-.59,-15.41],[1.31,-20.4]] as const;
// Same coastal planting nook formerly occupied by one angular scrub mesh.
export const ROSE_DUNE_NOOK={x:-1.60,z:-21.20,r:.70} as const;
const {x:X,z:Z,r:R,y:Y}=ROSE_POINT;
const rim=(i:number,h:number=Y,r:number=R):P=>[X+r*sin(i*PI/8),h,Z+r*cos(i*PI/8)];

const blend=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

const roseSurface=(ground:(x:number,z:number)=>number)=>(x:number,z:number)=>
  Math.max(ground(x,z),peninsulaGrade(z));

// Shared by the scene and the clearance check. No prop or terrain geometry belongs here.
export function addRoseApproachPaving(land:PaintBatch,ground:(x:number,z:number)=>number){
  // A pale garden path follows the existing peninsula terrain. Keep both
  // end joints flush with the old boardwalk and raised lookout deck.
  const surface=roseSurface(ground);
  const stones=GARDEN_STONES;
  const bands:[P,P][]=[];
  for(const [x,z,w,slope] of ROSE_WALK_STATIONS){
    const a:P=[x-w,surface(x-w,z-slope)+.026,z-slope];
    const b:P=[x+w,surface(x+w,z+slope)+.026,z+slope];
    bands.push([a,b]);
  }
  bands.push([rim(-1),rim(1)]);
  // Match each segment of the plaza boundary, rather than using a straight
  // chord through its rounded edge. The two surfaces share vertices.
  const [firstL,firstR]=bands[0]!;
  const lo=ROSE_JUNCTION_STOPS[0],hi=ROSE_JUNCTION_STOPS[ROSE_JUNCTION_STOPS.length-1]!;
  for(let j=0;j<ROSE_JUNCTION_STOPS.length-1;j++){
    const a=ROSE_JUNCTION_STOPS[j]!,b=ROSE_JUNCTION_STOPS[j+1]!;
    land.quad(junctionRow(a,1),junctionRow(b,1),
      blend(firstL,firstR,(b-lo)/(hi-lo)),blend(firstL,firstR,(a-lo)/(hi-lo)),stones[j%4]!);
  }
  for(const [a,b] of [[junctionRow(lo,1),firstL],[firstR,junctionRow(hi,1)]] as const){
    const lowEdge=([x,,z]:P):P=>[x,surface(x,z)-.012,z];
    land.quad(a,lowEdge(a),lowEdge(b),b,0xe8dccb);
  }
  for(let i=1;i<bands.length;i++){
    const [a,b]=bands[i-1]!,[c,d]=bands[i]!;
    const count=Math.max(1,Math.ceil(Math.hypot((a[0]+b[0]-c[0]-d[0])/2,(a[2]+b[2]-c[2]-d[2])/2)/.62));
    // Larger, softly varied sandstone pavers instead of narrow timber
    // strips. Shared edges mean no overlapping faces or open seams.
    for(let j=0;j<count;j++){
      const A=blend(a,c,j/count),B=blend(b,d,j/count);
      const C=blend(a,c,(j+1)/count),D=blend(b,d,(j+1)/count);
      const split=.46+.08*Math.sin(i*1.7+j*2.2);
      const M=blend(A,B,split),N=blend(C,D,split);
      land.quad(A,M,N,C,stones[(i+j)%4]!);
      land.quad(M,B,D,N,stones[(i+j+2)%4]!);
    }
    // A low stone edge meets the actual ground, not a deep timber wall.
    const base=([x,,z]:P):P=>[x,surface(x,z)-.012,z];
    land.quad(c,base(c),base(a),a,0xe8dccb);
    land.quad(b,base(b),base(d),d,0xe8dccb);
  }
}

export function addRoseWalk(land:PaintBatch,night:PaintBatch,ground:(x:number,z:number)=>number,breath?:BreathingLights){
  const oak=[0xeabf94,0xf4d1a4,0xe6b68c,0xeac69f,0xe0ae80];
  const surface=roseSurface(ground);
  // The timber skirt is retained only on the circular lookout deck.
  const low=([x,,z]:P):P=>[x,z<Z+R?-.24:-.036,z];
  const skirt=(a:P,b:P)=>land.quad(a,low(a),low(b),b,0xb27e5b);
  addRoseApproachPaving(land,ground);

  // Only the approach is open; finish the seaward end with its last plank.
  for(let i=1;i<7;i++){
    const a=rim(-i),b=rim(i),c=rim(-i-1),d=rim(i+1);
    const n=i===1||i===6?1:2;
    for(let j=0;j<n;j++){
      const s=j/n,t=(j+1)/n;
      land.quad(blend(a,c,s),blend(b,d,s),blend(b,d,t),blend(a,c,t),oak[(i+j)%5]!);
    }
  }

  land.tri(rim(9),rim(7),rim(8),oak[2]!);
  for(let i=1;i<15;i++){
    skirt(rim(i),rim(i+1));
    land.tube(rim(i,Y+.476,R-.052),rim(i+1,Y+.476,R-.052),.037,.037,milk,3,true);
    if(i%2)land.tube(rim(i,Y,R-.052),rim(i,Y+.50,R-.052),.048,.041,milk,4,true);
    // Warm fairy-light garland draped along the circular cliff railing
    const mid=rim(i+.5,Y+.41,R-.045);
    const bulb=()=>gem(night,mid,.026,.028,honey);
    if(breath)breath.mark(i*.41,bulb);else bulb();
  }
  land.tube(rim(15,Y,R-.052),rim(15,Y+.50,R-.052),.048,.041,milk,4,true);

  // Curved French cream sea-view bench tucked along the overlook deck rim facing the bay
  for(let s=5;s<10;s++){
    const a0=rim(s,Y+.26,R-.16), a1=rim(s+1,Y+.26,R-.16);
    const b0=rim(s,Y+.26,R-.48), b1=rim(s+1,Y+.26,R-.48);
    land.quad(a0,a1,b1,b0,milk);
    // Soft sage-mint seat cushion pad
    land.quad(rim(s,Y+.295,R-.19),rim(s+1,Y+.295,R-.19),rim(s+1,Y+.295,R-.45),rim(s,Y+.295,R-.45),0x98cbb4);
    // Curved backrest rail
    land.tube(rim(s,Y+.56,R-.16),rim(s+1,Y+.56,R-.16),.024,.024,milk,3,true);
    if(s===5||s===7||s===9){
      land.tube(rim(s,Y,R-.22),rim(s,Y+.26,R-.22),.024,.020,milk,4,true);
      land.tube(rim(s,Y,R-.44),rim(s,Y+.26,R-.44),.024,.020,milk,4,true);
      land.tube(rim(s,Y+.26,R-.16),rim(s,Y+.56,R-.16),.020,.018,milk,4,true);
    }
  }
  land.tube(rim(10,Y,R-.22),rim(10,Y+.26,R-.22),.024,.020,milk,4,true);
  land.tube(rim(10,Y,R-.44),rim(10,Y+.26,R-.44),.024,.020,milk,4,true);
  land.tube(rim(10,Y+.26,R-.16),rim(10,Y+.56,R-.16),.020,.018,milk,4,true);

  function gem(batch:PaintBatch,[x,y,z]:P,r:number,h:number,tint:number){
    batch.geo(new T.OctahedronGeometry(1).scale(r,h,r).translate(x,y,z),tint);
  }
  // No roadside lanterns; the lookout's decorative garland remains separate.

  // A narrow rose arch at the threshold, with all water views left open.
  const crown=(i:number):P=>[X+.725*cos(i*PI/10),Y+1.29+.725*sin(i*PI/10),Z+1.295];
  for(const i of [0,10]){
    const p=crown(i);land.tube([p[0],Y,p[2]],p,.068,.055,milk,5,true);
  }
  for(let i=0;i<=10;i++){
    const p=crown(i);
    if(i)land.tube(crown(i-1),p,.060,.060,milk,5,true);
    gem(night,[p[0],p[1]-.066,p[2]+.099],.038,.039,honey);
    if(i===4||i===8)continue;
    const x=p[0]+.04*cos(i*PI/10),y=p[1]+.061*sin(i*PI/10);
    gem(land,[x,y,p[2]],.154,.139,0x39805a);
    const soft=i%3===0;
    const petal=soft?0xffeee1:0xf8a6bd,fold=soft?0xe5c7bc:0xda6b93;
    const a=.51*i,r=.118,z=p[2]+.093,yy=y+.048;
    const coord=(j:number,t:number,d:number):P=>{
      const f=a+2*PI*j/10,spread=j%2?1:.78;
      return [x+cos(f)*r*t*spread,yy+sin(f)*r*t*spread,z+d];
    };
    for(let j=0;j<10;j++){
      const A=coord(j,1,.019),B=coord(j+1,1,.019);
      const C=coord(j,.43,.042),D=coord(j+1,.43,.042);
      land.quad(A,B,D,C,petal,j%2?fold:petal,petal,fold);
      land.tri(C,D,[x,yy,z+.054],fold,petal,soft?milk:0xffd7c9);
    }
  }
  for(const [side,[x,z]] of ROSE_PATH_FLOWERS.entries()){
    // The allowance includes the farthest stem and the full bloom radius.
    if(nearRoseApproach(x,z,.49))continue;
    if(side===1){
      // Use a small mass of low blossoms rather than three tall, separated stems.
      const groundY=surface(x,z);
      for(const [dx,dz,h,r,tint] of [[0,0,.192,.180,0xef97b5],
        [-.208,.045,.144,.157,0xf8bacd],[.169,-.120,.125,.151,0xffe8df]] as const){
        const u=x+dx,v=z+dz,y=groundY+h;
        const center:P=[u,y,v];
        for(let j=0;j<4;j++){
          const a=j*PI/2+.34;
          const point=(offset:number,scale:number,lift:number):P=>
            [u+cos(a+offset)*r*scale,y+lift,v+sin(a+offset)*r*scale];
          land.tri(center,point(.75,1,.034),point(-.75,1,.027),tint);
        }
        land.tri([u-.052,y+.055,v-.030],[u,y+.055,v+.059],[u+.052,y+.055,v-.030],honey);
        const base=surface(u,v)-.018;
        land.tri([u-.083,base,v],[u+.065,base,v],center,0x719c62);
        land.tri(center,[u+.065,base,v],[u-.083,base,v],0x80aa6d);
        land.tri([u-.113,base+.023,v+.022],[u+.094,base+.031,v+.028],[u,base+.094,v-.101],0x7da768);
      }
      continue;
    }
    for(const [i,[dx,dz,h,r,tint]] of ([
      [0,0,.30,.135,0xef95b2],
      [-.255,.115,.21,.105,0xf4b3c8],
      [.225,-.103,.24,.113,0xffe4d8],
    ] as const).entries()){
      const u=x+dx,v=z+(side===0?dz:-dz),y=surface(u,v);
      const top=y+h,lean=.034*(i-1);
      land.tube([u,y-.023,v],[u+lean,top+.012,v],.018,.013,0x6d9558,3,true);
      for(const sign of [-1,1]){
        land.tri([u-.035,y+.108,v],[u+.039,y+.136,v],
          [u+sign*.135,y+.154,v+sign*.085],sign===1?0x739f60:0x8ab273);
      }
      const center:P=[u+lean,top+.018,v],angle0=(i+side)*.76;
      for(let j=0;j<4;j++){
        const a=angle0+j*2*PI/4;
        const petal=(angle:number,scale:number,lift:number):P=>
          [center[0]+cos(angle)*r*scale,top+lift,v+sin(angle)*r*scale];
        const left=petal(a-.46,.71,.040),right=petal(a+.46,.71,.040),tip=petal(a,1,.066);
        land.tri(center,tip,left,tint);
        land.tri(center,right,tip,tint);
      }
      land.tri([center[0]-.034,top+.041,v-.028],[center[0],top+.041,v+.040],
        [center[0]+.034,top+.041,v-.028],honey);
    }
  }

  const {x,z,r}=ROSE_DUNE_NOOK;
  if(!nearRoseApproach(x,z,r)){
    // Shallow limestone and sea grass grow from one shelf off the path.
    for(const [dx,dz,rx,ry,rz,a,tone] of [[-.24,.19,.28,.12,.185,.51,0xd6ccb6],
      [.16,.32,.175,.075,.133,-.62,0xe8dfca]] as const){
      const u=x+dx,v=z+dz;
      land.geo(new T.OctahedronGeometry(1).scale(rx,ry,rz).rotateY(a)
        .translate(u,surface(u,v)+ry*.16,v),tone);
    }
    for(const [dx,dz,h,lean,a,tint] of [[-.23,-.11,.48,.27,.3,0x8ca869],
      [-.10,-.17,.60,.16,2.25,0x9dac69],[.025,-.24,.42,.32,4.5,0xb2bb79],
      [.26,-.14,.38,.26,1.2,0x94a867],[.22,.005,.48,.28,3.02,0xa8b573],
      [-.36,.025,.32,.19,5.77,0x9baf70]] as const){
      const u=x+dx,v=z+dz,y=surface(u,v)-.018;
      const p:P=[u-.050*sin(a),y,v+.050*cos(a)];
      const q:P=[u+.050*sin(a),y,v-.050*cos(a)];
      const tip:P=[u+cos(a)*lean,y+h,v+sin(a)*lean];
      land.tri(p,q,tip,tint);
      land.tri(q,p,tip,tint);
    }
  }

}
