/** Measured to the original lounge models, in 1H scene units. */
const chairs = {
  linen:{x:.755,z:.580,facingDeg:263.1},
  rose:{x:.825,z:1.480,facingDeg:276.9},
};
export const F2_SUITE = {
  chairs,
  chairBase:.003,
  cushionHeight:.30,
  cushionLocalZ:.025,
  chairHalfWidth:.295,
  chairHalfDepth:.275,
  rug:{x:.790,z:1.030,diameter:1.620},
  sideTable:{x:.867,z:1.029,diameter:.238,height:.360},
  bed:{x:2.93, roseZ:.40, blueZ:1.53, approachX:2.15, coverLocalZ:.087, surfaceY:.360},
  cabinet:{x:3.30,z:.963,width:.320,depth:.330,top:.412},
} as const;

export function loungePlacement(chair:typeof chairs.linen){
  // Local +Z is the open side; facing bearing is zero at world -Z.
  const rotation=(180-chair.facingDeg)*Math.PI/180;
  const sx=Math.sin(rotation), cz=Math.cos(rotation);
  const {chairHalfWidth:w,chairHalfDepth:d,cushionLocalZ:c}=F2_SUITE;
  const hx=Math.abs(cz)*w+Math.abs(sx)*d;
  const hz=Math.abs(sx)*w+Math.abs(cz)*d;
  return {
    rotation,
    footprint:{x0:chair.x-hx,x1:chair.x+hx,z0:chair.z-hz,z1:chair.z+hz},
    seat:{x:chair.x+c*sx,z:chair.z+c*cz},
    approach:{x:chair.x+.502*sx,z:chair.z+.502*cz},
  };
}
