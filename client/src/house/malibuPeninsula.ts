import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
// Keep the original beach beneath the lounge and taper into the deck.
const LAND = [
  [-14.1,-4.9,8.0,.011],[-15.9,-4.1,12.65,.018],[-18.2,-3.8,12.5,.028],
  [-19.5,-3.35,10.38,.030],[-20.6,-3.1,9.04,.031],[-22.0,-3.09,8.25,.032],
  [-22.85,-3.02,6.85,.035],[-23.55,-2.98,3.43,.032],
  [-24.12,-2.95,1.93,.008],[-24.60,-2.92,.81,-.015],
  [-25.02,-2.75,.44,-.065],[-25.4,-2.41,.22,-.183],
] as const;
export function landGrade(z:number) {
  if(z>=-12.24)return .016;
  if(z>=LAND[0][0])return T.MathUtils.lerp(.016,LAND[0][3],(z+12.24)/(LAND[0][0]+12.24));
  for(let i=1;i<LAND.length;i++){
    const a=LAND[i-1]!,b=LAND[i]!;
    if(z>=b[0])return T.MathUtils.lerp(a[3],b[3],(z-a[0])/(b[0]-a[0]));
  }
  return LAND[LAND.length-1]![3];
}

export function addMalibuPeninsula(earth:PaintBatch):void {
  const section=[0,.22,.69,1.33] as const;
  const grass0=new T.Color(0x82c778), grass1=new T.Color(0xa1d483), edgeGrass=new T.Color(0xa7cd83);
  const wetSand=new T.Color(0xeacf94), drySand=new T.Color(0xf6dfaa);

  const surface=(i:number,j:number):P=>{
    const [z,l,r,base]=LAND[i]!;
    // Below the ocean at both edges. The shoreline follows the sloping sand,
    // rather than drawing a hard vertical land wall in the shallow water.
    const side=Math.min(j,8-j);
    const depth=side===4?(r-l)*.5:section[side]!*Math.min(1,(r-l)/3.7);
    const Z=z+(i>1&&i<6 ? .17*Math.sin(i*.68+j*.65) : 0);
    const grade=Z===z ? base : landGrade(Z);
    const x=j<4?l+depth:r-depth;
    // At the tip all nine columns dip below the tide.
    const y=Math.min(grade,side===0?-.23:side===1?-.136:side===2?-.053:grade);
    return [x,y,Z];
  };
  const color=(i:number,j:number)=>{
    if(j===0||j===8||i===LAND.length-1)return wetSand;
    if(j===1||j===7||i>=7)return drySand;
    if(j===2||j===6)return drySand.clone().lerp(edgeGrass,.17);
    if(i===6)return drySand.clone().lerp(edgeGrass,.14);
    return grass0.clone().lerp(grass1,.48+.43*Math.sin(i*.71+j*1.32));
  };
  for(let i=1;i<LAND.length;i++)for(let j=1;j<9;j++){
    // Rows run toward negative z; winding must face upward.
    earth.quad(surface(i-1,j-1),surface(i-1,j),surface(i,j),surface(i,j-1),
      color(i-1,j-1),color(i-1,j),color(i,j),color(i,j-1));
  }
  const scrub=new T.OctahedronGeometry(1).scale(.43,.36*.43,.62*.43).rotateY(-1.6);
  earth.geo(scrub.translate(-1.6,landGrade(-21.2)+.18*.43,-21.2),0x80b877);
}
