/** Solid striped-wall bay, between the terrace-side window and the balcony arch. */
const x=.995,z=2.680,w=.680,d=.270,h=1.200;
export const F2_WARDROBE={
  x,z,w,d,h,turn:Math.PI,
  footprint:{x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2},
} as const;
