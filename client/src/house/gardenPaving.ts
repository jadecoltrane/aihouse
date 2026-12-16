// Shared land paving data: no Three.js dependencies or circular imports.
type P=[number,number,number];
// Low contrast French limestone and a restrained, integral border.
export const GARDEN_STONES=[0xf3e9dd,0xf5ebdf,0xf1e7db,0xf4eade] as const;
export const GARDEN_EDGE=0xe7d9ca;
export const BOARDWALK=[
  [-8.70,-11.04],[-7.51,-11.44],[-6.15,-11.77],[-4.52,-12.06],[-3.14,-12.16],
  [-1.56,-11.99],[-.24,-11.63],[1.52,-11.47],[3.11,-11.42],[4.71,-11.34],
  [5.92,-10.97],[7.03,-10.04],
] as const;
export const NORTH_JUNCTION_STOPS=[0,.075,.25,.5,.75,.875,1] as const;
export const ROSE_JUNCTION_STOPS=[.075,.25,.5,.75,.875] as const;
export function promenadePoint(i:number,across:number,h=.078):P{
  const [x,z]=BOARDWALK[i]!,a=BOARDWALK[Math.max(0,i-1)]!,b=BOARDWALK[Math.min(i+1,BOARDWALK.length-1)]!;
  const dx=b[0]-a[0],dz=b[1]-a[1],r=across/Math.hypot(dx,dz);
  return [x+dz*r,h,z-dx*r];
}
// A softly rounded widening of the existing path, not a disk laid on top.
export function junctionRow(t:number,side:number):P{
  const width=.535+(side>0?.16:.42)*Math.sin(Math.PI*t);
  const a=promenadePoint(6,side*width),b=promenadePoint(7,side*width);
  return [a[0]+(b[0]-a[0])*t,a[1],a[2]+(b[2]-a[2])*t];
}
