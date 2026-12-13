/** Private first-floor furniture trial; world +x east, +z south. */
export const FIRST_FLOOR_PLAN={
  dining:{x:-.39,z:-.21,originalX:2.505,originalZ:-.15},
  living:{x:2.87,fireplaceZ:-2.902,sofaZ:-.29,coffeeZ:-1.19},
  entry:{x:1.695,z:2.52,w:.87,d:.55,h:.576},
} as const;
// Dining-side accent only; western end of the foyer, outside all entrance/seat routes.
export const DINING_ENTRY_CONSOLE={x:-.99,z:.793,w:.78,d:.154,h:.416} as const;
const d=FIRST_FLOOR_PLAN.dining;
export const DINING_SHIFT={x:d.x-d.originalX,z:d.z-d.originalZ} as const;

/** Smaller round dining option, aligned diagonally to leave the center aisle open. */
// The round setting is permanently staged at the verified seated frame.
// Gemini’s chair temporarily pulls another .07H while she takes her seat.
export const SEATED_PULL = .09;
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

/** Presentation furniture has physical footprints but no new character slots. */
export const SALON_ACCENTS={
  plant:{x:3.318,z:-2.399,footprint:{x0:3.105,x1:3.522,z0:-2.592,z1:-2.183}},
  chair:{x:1.75,z:-.36,yaw:Math.atan2(2.87-1.75,-1.19+.36),footprint:{x0:1.496,x1:2.009,z0:-.622,z1:-.106}},
  lamp:{x:2.115,z:-.14,footprint:{x0:1.995,x1:2.235,z0:-.260,z1:-.020}},
  cabinet:{x:3.253,z:2.276,yaw:-1.19,footprint:{x0:3.021,x1:3.472,z0:1.977,z1:2.582}},
  posy:{x:2.831,z:2.383,footprint:{x0:2.725,x1:2.950,z0:2.274,z1:2.474}},
} as const;
