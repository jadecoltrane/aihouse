import { FLOOR_Y } from "./villaConfig";

export const KITCHEN_LAYOUT={
  counter:{x0:-3.45,x1:-.55,z0:-2.79,z1:-2.23,height:.62},
  range:{x:-3.05,z:-2.51,w:.46},
  sink:{x:-2.21,z:-2.51,w:.70},
  fridge:{x:-3.21,z:-1.325,footprint:{x0:-3.49,x1:-2.89,z0:-1.625,z1:-1.025}},
  // A compact island retains the original centre, working height and south-side interaction.
  island:{x:-1.8,z:-1.05,w:.80,d:.50,height:.58,footprint:{x0:-2.20,x1:-1.40,z0:-1.30,z1:-.80}},
  pantry:{x:-1.95,z:.305,w:1,d:.20,footprint:{x0:-2.45,x1:-1.45,z0:.205,z1:.405}},
} as const;

export const KITCHEN_TARGETS={
  stove:{x:KITCHEN_LAYOUT.range.x,y:FLOOR_Y.f1+.62,z:-2.42},
  sink:{x:KITCHEN_LAYOUT.sink.x,y:FLOOR_Y.f1+.60,z:-2.45},
  fridge:{x:-2.909,y:FLOOR_Y.f1+1.10,z:-1.13},
  island:{x:KITCHEN_LAYOUT.island.x,y:FLOOR_Y.f1+KITCHEN_LAYOUT.island.height,z:KITCHEN_LAYOUT.island.z+.19},
} as const;
