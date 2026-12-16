import * as T from "three";
import type { BreathingLights } from "./breathingLights";
import type { PaintBatch } from "./malibu";
import type {PathLampSite} from "./pathLampLighting";
import { GARDEN_STONES,ROSE_JUNCTION_STOPS,junctionRow } from "./gardenPaving";
import { landGrade as peninsulaGrade } from "./malibuPeninsula";

type P=[number,number,number];
const {sin,cos,PI}=Math;
const milk=0xfff9ed, honey=0xffdc92, bronze=0x995d44;
export const ROSE_POINT={x:-1.30,z:-25.60,r:1.55,y:.109} as const;
const {x:X,z:Z,r:R,y:Y}=ROSE_POINT;
const rim=(i:number,h:number=Y,r:number=R):P=>[X+r*sin(i*PI/8),h,Z+r*cos(i*PI/8)];

export function addRoseWalk(land:PaintBatch,night:PaintBatch,ground:(x:number,z:number)=>number,breath?:BreathingLights,pathLamps?:PathLampSite[]){
  const oak=[0xeabf94,0xf4d1a4,0xe6b68c,0xeac69f,0xe0ae80];
  const blend=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  // The timber skirt is retained only on the circular lookout deck.
  const low=([x,,z]:P):P=>[x,z<Z+R?-.24:-.036,z];
  const skirt=(a:P,b:P)=>land.quad(a,low(a),low(b),b,0xb27e5b);
  // A pale garden path follows the existing peninsula terrain. Keep both
  // end joints flush with the old boardwalk and raised lookout deck.
  const surface=(x:number,z:number)=>Math.max(ground(x,z),peninsulaGrade(z));
  const stones=GARDEN_STONES;
  const bands:[P,P][]=[];
  for(const [x,z,w,slope] of [
    [.408,-12.50,.49,.047],[.532,-13.10,.45,.096],
    [.75,-14.12,.43,.17],[1.10,-15.10,.44,.144],
    [1.21,-16.06,.43,-.012],[1.02,-17.03,.44,-.162],
    [.51,-18.12,.44,-.20],[-.02,-19.22,.43,-.14],
    [-.19,-20.22,.44,.044],[.035,-21.26,.45,.085],
    [-.127,-22.20,.44,-.227],[-.79,-23.11,.49,-.334],
    [-.94,-23.70,.48,-.122],
  ] as const){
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
  function lamp([x,y,z]:P,h:number){
    const p=(v:number):P=>[x,y+v,z];
    if(h>0){
      land.tube(p(-.092),p(h),.041,.027,bronze,4,true);
      pathLamps?.push({x,z,y:y+h+.074});
    }
    land.tube(p(h),p(h+.148),.070,.095,0xffedb8,4,true);
    land.tube(p(h+.148),p(h+.257),.135,.009,bronze,4,true);
    const glow=()=>{
      night.tube(p(h),p(h+.148),.077,.102,honey,4,true);
      gem(night,p(h+.242),.038,.041,honey);
    };
    if(breath)breath.mark(x*.173+z*.093,glow);else glow();
  }
  // Lamp posts staggered left/right along the path (Jade 2026-12-16).
  for(const [i,k] of [[2,1],[4,0],[6,1],[8,0],[10,1],[12,0]] as const){
    const [x,y,z]=bands[i]![k];lamp([x+(k?.117:-.117),y,z],.48);
  }
  for(const i of [5,11])lamp(rim(i,Y+.495,R-.052),0);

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
  for(const [x,y,z] of [[-.59,.016,-15.41],[1.31,.031,-20.4]] as const){
    for(let i=0;i<3;i++){
      const u=x+.31*(i-1),v=z+.16*sin(i*2.37),r=i===1?.35:.24;
      gem(land,[u,y+r*.32,v],r,r*.62,i===1?0x43885d:0x629953);
      gem(land,[u,y+r*.88,v],r*.56,r*.32,i===1?milk:0xff8eaf);
    }
  }
}
