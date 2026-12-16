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


// The rose approach and the terrain-detail exclusion share the same surveyed
// path stations. Decorative sand-colored specks must not land on the paving.
export const ROSE_LOOKOUT={x:-1.30,z:-25.60,r:1.55,y:.109} as const;
export const ROSE_WALK_STATIONS=[
    [.408,-12.50,.49,.047],[.532,-13.10,.45,.096],
    [.75,-14.12,.43,.17],[1.10,-15.10,.44,.144],
    [1.21,-16.06,.43,-.012],[1.02,-17.03,.44,-.162],
    [.51,-18.12,.44,-.20],[-.02,-19.22,.43,-.14],
    [-.19,-20.22,.44,.044],[.035,-21.26,.45,.085],
    [-.127,-22.20,.44,-.227],[-.79,-23.11,.49,-.334],
    [-.94,-23.70,.48,-.122],
  ] as const;

export function nearRoseApproach(x:number,z:number,padding=.10) {
  const end=[ROSE_LOOKOUT.x,ROSE_LOOKOUT.z+ROSE_LOOKOUT.r,.60,0] as const;
  for(let i=0;i<ROSE_WALK_STATIONS.length;i++){
    const [a,b,w,s]=ROSE_WALK_STATIONS[i]!;
    const [c,d,v,t]=ROSE_WALK_STATIONS[i+1]??end;
    const dx=c-a,dz=d-b;
    const f=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
    const width=Math.hypot(w,s)*(1-f)+Math.hypot(v,t)*f;
    if(Math.hypot(x-a-f*dx,z-b-f*dz)<width+padding)return true;
  }
  return false;
}
