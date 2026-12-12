import type { BreathingLights } from "./breathingLights";
import * as T from "three";
import type { PaintBatch } from "./malibu";

type Point=[number,number,number];
const cos=Math.cos,sin=Math.sin,PI=Math.PI;
const milk=0xfff6df, brass=0xb7855b;
// Open, low promenade. Leave the narrow peninsula access free between
// the two runs of seaward railing, opposite the central garden approach.
export const BOARDWALK=[
  [-8.70,-11.04],[-7.51,-11.44],[-6.15,-11.77],[-4.52,-12.06],[-3.14,-12.16],
  [-1.56,-11.99],[-.24,-11.63],[1.52,-11.47],[3.11,-11.42],[4.71,-11.34],
  [5.92,-10.97],[7.03,-10.04],
] as const;
const pathCenters=[
  [7.03,-10.04],[7.15,-8.95],[8.56,-8.32],[10.18,-7.38],[11.12,-5.16],
  [11.19,-3.68],[11.07,-1.79],[10.86,-.31],[10.83,.46],
] as const;
export function addVillageHomes(earth:PaintBatch,night:PaintBatch,ground:(x:number,z:number)=>number,breath:BreathingLights):void {
  // Retain the pool-side connector and its intersection with the promenade.
  function ribbon(centers:ReadonlyArray<readonly [number,number]>,width:number){
    const pt=(i:number,sign:number):Point=>{
      const [x,z]=centers[i]!,a=centers[Math.max(0,i-1)]!,b=centers[Math.min(centers.length-1,i+1)]!;
      const dx=b[0]-a[0],dz=b[1]-a[1],r=width/Math.hypot(dx,dz),w=sign*r*(.91+.12*cos(i*2.4));
      const u=x+dz*w,v=z-dx*w;
      return [u,ground(u,v)+.023,v];
    };
    const tints=[0xe5d0a8,0xead6b1,0xe5cfa6,0xecdbb8];
    for(let i=0;i<centers.length-1;i++){
      earth.quad(pt(i,1),pt(i,-1),pt(i+1,-1),pt(i+1,1),tints[i%4]!);
    }
  }
  ribbon(pathCenters,.245);

  const pt=(i:number,across:number,h:number):Point=>{
    const [x,z]=BOARDWALK[i]!,a=BOARDWALK[Math.max(0,i-1)]!,b=BOARDWALK[Math.min(i+1,BOARDWALK.length-1)]!;
    const dx=b[0]-a[0],dz=b[1]-a[1],r=across/Math.hypot(dx,dz);
    return [x+dz*r,h,z-dx*r];
  };
  const y=.078,half=.535;
  for(let i=0;i<BOARDWALK.length;i++){
    const last=i===BOARDWALK.length-1;
    if(!last){
      // Matched seams at every bend, with a thin dark reveal between planks.
      const row=(t:number,w:number):Point=>{
        const a=pt(i,w,y),b=pt(i+1,w,y);
        return [a[0]+(b[0]-a[0])*t,y,a[2]+(b[2]-a[2])*t];
      };
      const oak=[0xe0b78c,0xeac69f,0xe8bc92,0xdfb488,0xf1cfaa];
      for(let j=0;j<7;j++){
        const a=j/7,b=(j+.94)/7,c=(j+1)/7;
        earth.quad(row(a,-half),row(b,-half),row(b,half),row(a,half),oak[(i*3+j)%oak.length]!);
        earth.quad(row(b,-half),row(c,-half),row(c,half),row(b,half),0xaf8668);
      }
      for(const side of [-half,half]){
        const a=pt(i,side,y),b=pt(i+1,side,y),c=pt(i+1,side,-.022),d=pt(i,side,-.022);
        if(side<0)earth.quad(a,d,c,b,0xc39170);else earth.quad(a,b,c,d,0xc39170);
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
  for(const end of [0,BOARDWALK.length-1]){
    const d=end===0?-half:half;
    earth.quad(pt(end,d,y),pt(end,-d,y),pt(end,-d,-.022),pt(end,d,-.022),0xc39170);
  }

  // Clusters of folded sea-grape leaves and sword ferns around the lit palm
  // feet, with no bright scattered flowers or opaque roofs in the view.
  for(const [x,z,scale] of [[-7.96,-12.43,.77],[-6.05,-12.97,.60],[-4.39,-14.19,.90],
    [-2.03,-14.18,.79],[3.76,-12.89,.75],[5.62,-13.46,.73],[6.50,-13.48,.90]] as const){
    for(let j=0;j<3;j++){
      const u=x+scale*(j-1)*.55,v=z+.15*sin(j*2+x),a=j*2.4+z;
      const Y=ground(u,v),h=scale*(j===1?.85:.55);
      const base:Point=[u,Y-.012,v];
      earth.geo(new T.OctahedronGeometry(1).scale(.46*scale,.23*scale,.36*scale)
        .rotateY(a).translate(u,Y+.135*scale,v),j===1?0x27785d:0x408f68);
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
    const x=-.47,z=-13.03, y=ground(x,z),a=.22;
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
