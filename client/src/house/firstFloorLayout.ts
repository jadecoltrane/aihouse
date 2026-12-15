/** Private first-floor furniture trial; world +x east, +z south. */
export const FIRST_FLOOR_PLAN={
  dining:{x:-.39,z:-.21,originalX:2.505,originalZ:-.15},
  living:{x:2.87,fireplaceZ:-2.902,sofaZ:-.29},
} as const;
// Dining-side accent only; western end of the foyer, outside all entrance/seat routes.
const d=FIRST_FLOOR_PLAN.dining;
export const DINING_SHIFT={x:d.x-d.originalX,z:d.z-d.originalZ} as const;

/** Smaller round dining option, aligned diagonally to leave the center aisle open. */
// The round setting is permanently staged at the verified seated frame.
// Gemini’s chair temporarily pulls another .07H while she takes her seat.
export const SEATED_PULL = .09;
/** Finished dining cushion top, relative to the floor, shared by every dining variant. */
export const DINING_SEAT_HEIGHT = 0.28;
const diagonal = .435 + SEATED_PULL / Math.SQRT2;
export const ROUND_DINING={
  diameter:.90,
  offset:diagonal,
  seats:[
    {member:"chii",id:"dining_seat_w1",dx:-diagonal,dz:-diagonal,face:135},
    {member:"gpt",id:"dining_seat_w2",dx:-diagonal,dz:diagonal,face:45},
    {member:"gemini",id:"dining_seat_e1",dx:diagonal,dz:-diagonal,face:225},
    {member:"grok",id:"dining_seat_e2",dx:diagonal,dz:diagonal,face:315},
  ],
} as const;

/** A genuine L: keep the two blockers separate so the inner floor stays navigable. */
export const LIVING_SECTIONAL={
  front:{x0:2.13,x1:3.515,z0:-.358,z1:.204},
  return:{x0:2.957,x1:3.515,z0:-1.670,z1:-.358},
  rug:{x0:2.13,x1:3.516,z0:-1.96,z1:.245},
  lamp:{x:3.365,z:.371,footprint:{x0:3.252,x1:3.478,z0:.258,z1:.484}},
  coffee:{x:2.318,z:-1.22,w:.416,d:.660},
  seatHeight:.30,
  chaise:{depth:1.214,top:.327},
  seats:[
    {id:"living_sofa_l",x:2.370,z:-.123,facingDeg:0,approach:{x:2.37,z:-.56}},
    {id:"living_sofa_m",x:2.815,z:-.123,facingDeg:0,approach:{x:2.815,z:-.56}},
    {id:"living_sofa_r",x:3.260,z:-.123,facingDeg:0,approach:{x:2.815,z:-.64}},
    {id:"living_sofa_chaise",x:3.230,z:-.965,facingDeg:270,approach:{x:2.76,z:-.965}},
  ],
  chaiseLie:{x:3.23,z:-.965,facingDeg:0,approach:{x:2.76,z:-.965}},
} as const;

/** Right of the entry door. Keep every solid beyond the main foyer lane. */
export const DRESSING_SALON={
  chaise:{x:2.23,z:1.995,yaw:Math.PI+.26,footprint:{x0:1.55,x1:2.91,z0:1.57,z1:2.43}},
  mirror:{x:3.235,z:2.558,yaw:-2.37,footprint:{x0:3.03,x1:3.43,z0:2.34,z1:2.77}},
  rack:{x:3.275,z:1.662,yaw:-1.7,footprint:{x0:3.10,x1:3.45,z0:1.47,z1:1.86}},
  lamp:{x:1.53,z:2.55,footprint:{x0:1.42,x1:1.64,z0:2.44,z1:2.66}},
  rug:{x:2.23,z:1.995,rx:.81,rz:.52,angle:-.26},
} as const;
