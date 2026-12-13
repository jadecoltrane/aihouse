import { FLOOR_Y, LAYOUT, ROUND_WINDOWS } from "./villaConfig";

const roundWindow=ROUND_WINDOWS[0];
/** Scope points through a pane, not at the center crossbar of the existing round window. */
export const ATTIC_WINDOW_NOOK={
  bench:{x:roundWindow.center,z:2.57,w:.86,d:.313,height:.296},
  telescope:{
    x:2.515,z:2.49,pivotY:.793,
    footprint:{x0:2.33,x1:2.68,z0:2.30,z1:2.68},
    pupil:{x:roundWindow.center+.169,y:roundWindow.y-.106-FLOOR_Y.f3,z:LAYOUT.main.z1},
  }
} as const;
