import { FLOOR_Y } from "./villaConfig";

const bathFloor=FLOOR_Y.f3;
/** Fixed furnishings and authored contact references, not active animation triggers. */
export const ATTIC_BATH_LAYOUT={
  tub:{x:2.38,z:-2.24,footprint:{x0:1.872,x1:2.891,z0:-2.529,z1:-1.949}},
  wash:{x:3.35,z:-1.54,footprint:{x0:3.174,x1:3.525,z0:-1.867,z1:-1.213}},
  towels:{x:3.498,z:-2.34,footprint:{x0:3.430,x1:3.525,z0:-2.559,z1:-2.121}},
  screen:{x:1.475,z:-2.027,footprint:{x0:1.440,x1:1.515,z0:-2.386,z1:-1.668}},
  southPartition:{x:2.82,z:-.50,w:1.40,footprint:{x0:2.12,x1:3.52,z0:-.54,z1:-.46}},
  toilet:{x:3.31,z:-.90,footprint:{x0:3.10,x1:3.52,z0:-1.08,z1:-.72}},
  mat:{x:2.38,z:-1.67},
} as const;

export const ATTIC_BATH_CONTACTS={
  tubApproach:{x:2.452,y:bathFloor,z:-1.659,facingDeg:0},
  tubHandOnRim:{x:2.452,y:bathFloor+.374,z:-1.972},
  tubHipSupport:{x:2.524,y:bathFloor+.179,z:-2.24},
  tubBackSupport:{x:2.796,y:bathFloor+.255,z:-2.24},
  tubFeetSupport:{x:2.073,y:bathFloor+.179,z:-2.24},
  washApproach:{x:2.893,y:bathFloor,z:-1.54,facingDeg:90},
  washHandOverBasin:{x:3.278,y:bathFloor+.578,z:-1.54},
} as const;
