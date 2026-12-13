import { FLOOR_Y } from "./villaConfig";

function fixture(x:number,z:number,w:number,d:number,height:number){
  return {x,z,w,d,height,footprint:{x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2}};
}

export const KITCHEN_LAYOUT={
  counter:{x0:-3.45,x1:-.55,z0:-2.79,z1:-2.23,height:.62},
  range:{x:-3.05,z:-2.51,w:.46},
  sink:{x:-2.21,z:-2.51,w:.70},
  fridge:{x:-3.21,z:-1.325,footprint:{x0:-3.49,x1:-2.89,z0:-1.625,z1:-1.025}},
  // Centre the worktop between the fridge approach and the pulled dining chair.
  island:fixture(-1.94,-1.06,.64,.42,.58),
  pantry:fixture(-2.04,.305,.82,.20,1.34),
} as const;

export const KITCHEN_TARGETS={
  stove:{x:KITCHEN_LAYOUT.range.x,y:FLOOR_Y.f1+.62,z:-2.42},
  sink:{x:KITCHEN_LAYOUT.sink.x,y:FLOOR_Y.f1+.60,z:-2.45},
  fridge:{x:-2.909,y:FLOOR_Y.f1+1.10,z:-1.13},
  island:{x:KITCHEN_LAYOUT.island.x,y:FLOOR_Y.f1+KITCHEN_LAYOUT.island.height,z:KITCHEN_LAYOUT.island.z+KITCHEN_LAYOUT.island.d*.38},
} as const;
