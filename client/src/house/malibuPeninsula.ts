import { addCoastalLane } from "./malibuCoastalLane";
import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
// From the rear of the existing garden toward the mainland. The short neck
// widens into dry ground on the landward side; the three open shores remain.
const LAND = [
  [-14.1, -4.9, 8.0, .011],[-15.9,-4.1,12.65,.018],[-18.2,-3.8,12.50,.028],
  [-19.5,-3.35,10.38,.030],[-20.6,-3.1,9.04,.031],[-22.0,-3.09,8.25,.032],[-23.5,-3.2,8.0,.035],[-26.5,-4.1,8.8,.071],
  [-30.0,-5.8,10.1,.108],[-33.7,-7.7,12.4,.142],[-37.7,-11.6,15.9,.200],
  [-42.4,-16.0,20.5,.285],[-48.4,-23,27,.35],[-57,-34,37,.52],
  [-65,-42,47,.61],[-73,-44,53,.69],[-81,-43,54,.72],[-89,-39,50,.76],
  [-95,-33,45,.78],[-100,-27,38,.8],[-105,-20,31,.82],[-108,-14,24,.66],
  [-110,-8,17,.26],[-111,-2,10,-.26],
] as const;
function landGrade(z:number) {
  if(z>=-12.24)return .016;
  if(z>=LAND[0][0])return T.MathUtils.lerp(.016,LAND[0][3],(z+12.24)/(LAND[0][0]+12.24));
  for(let i=1;i<LAND.length;i++){
    const a=LAND[i-1]!,b=LAND[i]!;
    if(z>=b[0])return T.MathUtils.lerp(a[3],b[3],(z-a[0])/(b[0]-a[0]));
  }
  return LAND[LAND.length-1]![3];
}

export function addMalibuPeninsula(earth:PaintBatch,night:PaintBatch):readonly [number,number] {
  // Keep the upper shore narrow even where the mainland widens: a fixed
  // fraction of the land width used to make giant tan bands past the bay.
  const section=[0,.22,.69,1.33] as const;
  const grass0=new T.Color(0x82c778), grass1=new T.Color(0xa1d483), edgeGrass=new T.Color(0xa7cd83);
  const wetSand=new T.Color(0xeacf94), drySand=new T.Color(0xf6dfaa);

  const surface=(i:number,j:number):P=>{
    const [z,l,r,base]=LAND[i]!;
    // Below the ocean at both edges. The shoreline follows the sloping sand,
    // rather than drawing a hard vertical land wall in the shallow water.
    const side=Math.min(j,8-j);
    const depth=side===4?(r-l)*.5:section[side]!;
    const Z=z+(i>1&&i<LAND.length-1 ? .17*Math.sin(i*.68+j*.65) : 0);
    const grade=Z===z ? base : landGrade(Z);
    const x=j<4?l+depth:r-depth;
    // Absolute wet-sand levels: raising the mainland must never lift its
    // edges clear of the water, exposing the underside as a sharp spit.
    const y=Math.min(grade,side===0?-.23:side===1?-.136:side===2?-.053:grade);
    return [x,y,Z];
  };
  const color=(i:number,j:number)=>{
    if(j===0||j===8)return wetSand;
    if(j===1||j===7)return drySand;
    if(j===2||j===6)return drySand.clone().lerp(edgeGrass,.17);
    if(i>7)return new T.Color(0xaade88).lerp(new T.Color(0x91d99e),.45+.39*Math.sin(i*.77+j*.91));
    return grass0.clone().lerp(grass1,.48+.43*Math.sin(i*.71+j*1.32));
  };
  for(let i=1;i<LAND.length;i++)for(let j=1;j<9;j++){
    // Rows run toward negative z; winding must face upward.
    earth.quad(surface(i-1,j-1),surface(i-1,j),surface(i,j),surface(i,j-1),
      color(i-1,j-1),color(i-1,j),color(i,j),color(i,j-1));
  }
  const dayStart=earth.p.length,nightStart=night.p.length;
  addCoastalLane(earth,night,landGrade);
  const laneCounts=[(earth.p.length-dayStart)/9,(night.p.length-nightStart)/9] as const;
  // Sparse salt-tolerant scrub, grouped rather than lining both sides.
  for(const [x,z,s] of [[-1.6,-21.2,.43],[6.41,-24.2,.59],[6.83,-24.8,.45]] as const){
    earth.geo(new T.OctahedronGeometry(1).scale(s,.36*s,.62*s).rotateY(x)
      .translate(x,landGrade(z)+.18*s,z),x<0?0x80b877:0x6fac6d);
  }
  return laneCounts;
}
