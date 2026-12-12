import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
// From the rear of the existing garden toward the mainland. The short neck
// widens into dry ground on the landward side; the three open shores remain.
const LAND = [
  [-14.1, -4.9, 8.0, .028],[-15.9,-4.1,7.8,.028],[-18.2,-3.8,7.6,.028],
  [-20.6,-3.1,7.6,.031],[-23.5,-3.2,8.0,.035],[-26.5,-4.1,8.8,.071],
  [-30.0,-5.8,10.1,.108],[-33.7,-7.7,12.4,.142],[-37.7,-11.6,15.9,.200],
  [-42.4,-16.0,20.5,.285],[-48.4,-23,27,.35],[-57,-34,37,.52],
  [-73,-48,55,.69],[-104,-72,82,.82],[-147,-108,116,.82],
] as const;
const ROAD = [
  [-12.24,.12,.38],[-13.45,.45,.43],[-14.1,.83,.49],[-15.9,1.51,.55],
  [-18.2,2.12,.69],[-20.6,2.47,.72],[-23.5,2.52,.75],[-26.5,2.24,.80],
  [-30,1.28,.84],[-33.7,-.25,.88],[-37.7,.92,.94],[-42.4,2.66,.96],
  [-48.4,3.28,.99],[-57,6.8,1.1],[-73,12.4,1.2],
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

export function addMalibuPeninsula(earth:PaintBatch,night:PaintBatch):void {
  const section=[0,.024,.065,.124,.5,.876,.935,.976,1] as const;
  const grass0=new T.Color(0x8ccd7b), grass1=new T.Color(0x9ecf83), edgeGrass=new T.Color(0xa7cd83);
  const wetSand=new T.Color(0xeacf94), drySand=new T.Color(0xf6dfaa);
  const yoff=[-.21,-.144,-.108,0,0,0,-.108,-.144,-.21] as const;
  const surface=(i:number,j:number):P=>{
    const [z,l,r,base]=LAND[i]!;
    // Below the ocean at both edges. The shoreline follows the sloping sand,
    // rather than drawing a hard vertical land wall in the shallow water.
    const Z=z+(i>1&&i<LAND.length-1 ? .49*Math.sin(i*.68+j*.65)*Math.abs(section[j]!-.5) : 0);
    return [T.MathUtils.lerp(l,r,section[j]!),Z===z?base+yoff[j]! : landGrade(Z)+yoff[j]!,Z];
  };
  const color=(i:number,j:number)=>{
    if(j===0||j===8)return wetSand;
    if(j===1||j===7)return drySand;
    if(j===2||j===6)return drySand.clone().lerp(edgeGrass,.35);
    return grass0.clone().lerp(grass1,.40+.30*Math.sin(i*.71+j*1.32));
  };
  for(let i=1;i<LAND.length;i++)for(let j=1;j<section.length;j++){
    // Rows run toward negative z; winding must face upward.
    earth.quad(surface(i-1,j-1),surface(i-1,j),surface(i,j),surface(i,j-1),
      color(i-1,j-1),color(i-1,j),color(i,j),color(i,j-1));
  }
  function road(i:number,offset:number):P{
    const [z,x,half]=ROAD[i]!;
    return [x+half*offset,landGrade(z)+(z>-15?.030:.022),z];
  }
  const strip=[-1,-.84,.84,1], roadTint=[0xe4c694,0xf0d7a8,0xe8cc9c,0xf2dcb1];
  for(let i=1;i<ROAD.length;i++)for(let j=1;j<strip.length;j++){
    earth.quad(road(i-1,strip[j-1]!),road(i-1,strip[j]!),road(i,strip[j]!),road(i,strip[j-1]!),
      j!==2?0xd5bb91:roadTint[i%roadTint.length]!);
  }
  // The fork reads as a maintained coast road at night without a light source.
  for(const i of [3,5,7,9,11,13]) {
    const [z,x,half]=ROAD[i]!;
    const side=i%4===1?-1:1,d=x+side*(half+.16),y=landGrade(z);
    earth.box(d,y+.105,z,.055,.208,.056,0xe9d2ac);
    night.box(d,y+.195,z,.061,.035,.062,0xffd29a);
  }
  // Sparse salt-tolerant scrub, grouped rather than lining both sides.
  for(const [x,z,s] of [[-1.6,-21.2,.43],[6.41,-24.2,.59],[6.83,-24.8,.45],[-2.3,-27.8,.61],
    [-2.91,-28.37,.49],[7.7,-31.5,.72],[7.32,-32.1,.50],[-5.1,-35.6,.70],[10.2,-35.0,.55]] as const){
    earth.geo(new T.OctahedronGeometry(1).scale(s,.36*s,.62*s).rotateY(x)
      .translate(x,landGrade(z)+.18*s,z),x<0?0x80b877:0x6fac6d);
  }
}
