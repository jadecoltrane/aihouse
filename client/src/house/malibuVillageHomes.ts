import type { BreathingLights } from "./breathingLights";
import * as T from "three";
import type { PaintBatch } from "./malibu";
import { BOARDWALK,GARDEN_STONES,GARDEN_EDGE,NORTH_JUNCTION_STOPS,promenadePoint,junctionRow } from "./gardenPaving";
export { BOARDWALK } from "./gardenPaving";

type Point=[number,number,number];
const cos=Math.cos,sin=Math.sin,PI=Math.PI;
const milk=0xfff6df, brass=0xb7855b;
// Open, low promenade. Leave the narrow peninsula access free between
// the two runs of seaward railing, opposite the central garden approach.

export function addVillageHomes(earth:PaintBatch,night:PaintBatch,ground:(x:number,z:number)=>number,breath:BreathingLights):void {
  // The pool access is part of the shared garden route, not a parallel ribbon.
  const pt=promenadePoint;
  const y=.078,half=.535;
  for(let i=0;i<BOARDWALK.length;i++){
    const last=i===BOARDWALK.length-1;
    if(!last){
      // Continuous cream stone promenade, with a rounded plaza at the
      // peninsula junction. No overlapping disk or wooden underlay.
      const sections=Math.max(1,Math.ceil(Math.hypot(BOARDWALK[i+1]![0]-BOARDWALK[i]![0],BOARDWALK[i+1]![1]-BOARDWALK[i]![1])/.45));
      const stops=i===6?NORTH_JUNCTION_STOPS:Array.from({length:sections+1},(_,j)=>j/sections);
      const row=(t:number,w:number):Point=>{
        if(i===6)return junctionRow(t,w/half);
        const a=pt(i,w,y),b=pt(i+1,w,y);
        return [a[0]+(b[0]-a[0])*t,y,a[2]+(b[2]-a[2])*t];
      };
      const low=([x,,z]:Point):Point=>[x,ground(x,z)-.012,z];
      for(let j=0;j<stops.length-1;j++){
        const a=stops[j]!,b=stops[j+1]!;
        const cuts=[-half,-half*.85,0,half*.85,half];
        for(let k=0;k<4;k++){
          const l=cuts[k]!,r=cuts[k+1]!;
          earth.quad(row(a,l),row(b,l),row(b,r),row(a,r),
            k===0||k===3?GARDEN_EDGE:GARDEN_STONES[(i+j+k)%4]!);
        }
        const A=row(a,-half),B=row(b,-half),C=row(a,half),D=row(b,half);
        earth.quad(A,low(A),low(B),B,0xe8dccb);
        earth.quad(C,D,low(D),low(C),0xe8dccb);
      }
    }
    // Only the sea edge has a handrail; the villa side has open access.
    // Two flush light disks bracket the break in the middle as well.
    const [x,,z]=pt(i,half-.067,y);
    earth.box(x,y+.218,z,.067,.449,.067,milk);
    earth.box(x,y+.462,z,.096,.044,.096,milk);
    if(!last&&i!==6)for(const h of [.415,.194]){
      earth.tube(pt(i,half-.067,y+h),pt(i+1,half-.067,y+h),.024,.024,milk,4,true);
    }
    const [u,,v]=pt(i,half-.174,y);
    earth.geo(new T.CylinderGeometry(.067,.073,.039,8).translate(u,y+.016,v),brass);
    breath.mark(i*.118,()=>{
      night.geo(new T.OctahedronGeometry(1).scale(.061,.027,.061).translate(u,y+.037,v),0xffdb98);
      const glow=(j:number):Point=>[u+.173*cos(j*PI/4),y+.006,v+.173*sin(j*PI/4)];
      for(let j=0;j<8;j++)night.tri([u,y+.006,v],glow(j+1),glow(j),0xe4ad66,0x493533,0x493533);
    });
  }
  // The adjoining garden paths share both end sections, so no end caps.
  // Two compact hydrangea clusters frame the junction without narrowing it.
  for(const [x,z] of [[-1.60,-12.95],[2.02,-12.54]] as const){
    const g=ground(x,z);
    earth.ball(x,g+.10,z,.25,.17,.24,0x87ad83,0);
    for(let j=0;j<5;j++){
      const a=j*2.4;
      earth.ball(x+.13*cos(a),g+.24+(j%2)*.04,z+.13*sin(a),.092,.085,.092,j%2?0xf7e6eb:0xe8b2c8,0);
    }
  }

  // Clusters of folded sea-grape leaves and sword ferns around the lit palm
  // feet, with no bright scattered flowers or opaque roofs in the view.
  for(const [x,z,scale] of [[-7.85,-13.15,.61],[-4.39,-14.19,.68],[-2.03,-14.18,.62],
    [3.76,-12.89,.60],[6.50,-13.48,.68],[-14.3,2,.58],[13.6,-2.4,.58]] as const){
    for(let j=0;j<3;j++){
      const u=x+scale*(j-1)*.55,v=z+.15*sin(j*2+x),a=j*2.4+z;
      const Y=ground(u,v),h=scale*(j===1?.85:.55);
      const base:Point=[u,Y-.012,v];
      // Individual folded leaves; no polygonal mound beneath the foliage.
      for(let k=0;k<7;k++){
        const t=a+k*2.399,L=scale*(.28+k%3*.10),w=L*.32,H=h*(.66+k%4*.11);
        const P=(q:number,r:number,b:number):Point=>[u+cos(t)*L*q-sin(t)*r,Y+b*H,v+sin(t)*L*q+cos(t)*r];
        const l=P(.48,-w,.71),r=P(.48,w,.71),m=P(.45,0,.90),end=P(1,0,k%2?.81:.58);
        const shade=k%2?0x2c7859:0x438a55,leaf=k%3?0x68af68:0x93bd63;
        earth.tri(base,m,l,shade,leaf,leaf);earth.tri(base,r,m,shade,leaf,shade);
        earth.tri(l,m,end,leaf,shade,leaf);earth.tri(r,end,m,leaf,leaf,shade);
      }
    }
  }

  // A mint cruiser leans beside, never on, the central path. Flat tire
  // bands and open tube frames stay small yet readable at handset scale.
  {
    const x=-.95,z=-13.45, y=ground(x,z),a=.22;
    const P=(u:number,v:number,q=0):Point=>[x+u*cos(a)+q*sin(a),y+v,z-u*sin(a)+q*cos(a)];
    for(const cc of [-.258,.258]){
      const outline=(t:number,r:number,q:number):Point=>P(cc+cos(t)*r,.159+sin(t)*r,q);
      for(let j=0;j<12;j++){
        const t=j*PI/6,b=(j+1)*PI/6;
        const A=outline(t,.151,.013),B=outline(b,.151,.013),C=outline(b,.123,.013),D=outline(t,.123,.013);
        earth.quad(A,B,C,D,0x706b68);earth.quad(B,A,D,C,0x706b68);
      }
      for(const s of [-1,1])earth.tube(P(cc-.102,.159-s*.099),P(cc+.102,.159+s*.099),.0028,.0028,0xe8dcbc,3);
    }
    const paint=0x88ad98, C=P(-.035,.172), S=P(-.155,.351), H=P(.178,.369), M=P(.258,.156), N=P(-.258,.156);
    const links=[[C,S],[C,H],[S,H],[H,M],[N,S],[N,C],[H,P(.142,.425)]] as const;
    for(const [a,b] of links)earth.tube(a,b,.012,.010,paint,4);
    earth.box(...P(-.151,.366),.101,.023,.062,0x9e7869,a);
    earth.tube(P(.100,.423,-.068),P(.145,.423,.070),.009,.009,brass,4);
    earth.box(...P(.20,.371),.095,.077,.100,0xc1a184,a);
  }
}
