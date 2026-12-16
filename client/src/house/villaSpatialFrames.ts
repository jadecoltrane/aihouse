import { FLOOR_Y, LAYOUT, MAIN_ENTRY } from "./villaConfig";
import { LIVING_SECTIONAL } from "./firstFloorLayout";
import { KITCHEN_LAYOUT } from "./kitchenLayout";
import { F2_SUITE } from "./secondFloorSuite";
import { F2_CLOSET } from "./walkInCloset";
import { PIANO_NOOK } from "./pianoLayout";
import { ATTIC_BEDROOM } from "./atticBedroomLayout";
import { ATTIC_BATH_LAYOUT } from "./atticBathLayout";
import { ATTIC_WINDOW_NOOK } from "./atticWindowNookLayout";
import { ROSE_LOOKOUT, ROSE_WALK_STATIONS } from "./gardenPaving";
import type { Group } from "three";
import type { GroupMap } from "./shell";
import type { PlacementMount } from "./architectureMounts";

type Publish=(support:Group,mount:PlacementMount,room:string,ownerModule:string)=>void;

/** Default villa authoring frames, all referencing existing dimensional data.
 * Positions/yaw are expressed against the live support instead of a duplicate
 * world-space copy. These datums are not automatically claimed as empty slots. */
export function publishDefaultSpatialFrames(groups:GroupMap,publish:Publish) {
  const place=(id:string,room:string,source:string,support:string,p:{x:number;z:number},height:number,yaw=0) => {
    const parent=groups[support];
    if(!parent)return;
    const kind=room==="courtyard"||room==="coast"?"garden-feature":"furniture-zone";
    publish(parent,{id,kind,position:[p.x,height-parent.position.y,p.z],yaw},room,source);
  };
  // Three independently assembled slab groups provide floor-height datums.
  place("room.foyer.entry","foyer","villaConfig.ts","slab_1f",MAIN_ENTRY,FLOOR_Y.f1);
  place("room.living.coffee-floor","living_room","firstFloorLayout.ts","slab_1f",LIVING_SECTIONAL.coffee,FLOOR_Y.f1);
  place("room.kitchen.island-floor","kitchen","kitchenLayout.ts","slab_1f",KITCHEN_LAYOUT.island,FLOOR_Y.f1);
  place("room.kitchen.island-top","kitchen","kitchenLayout.ts","slab_1f",KITCHEN_LAYOUT.island,FLOOR_Y.f1+KITCHEN_LAYOUT.island.height);
  place("room.sunroom.center","sunroom","villaConfig.ts","slab_1f",{x:LAYOUT.sunroom.cx,z:LAYOUT.sunroom.cz},FLOOR_Y.f1);
  place("room.tea.center","tea_room","villaConfig.ts","slab_1f",{x:(LAYOUT.tea.x0+LAYOUT.tea.x1)/2,z:(LAYOUT.tea.z0+LAYOUT.tea.z1)/2},FLOOR_Y.f1);

  place("room.study.piano-floor","study","pianoLayout.ts","slab_2f",PIANO_NOOK,FLOOR_Y.f2,PIANO_NOOK.angle);
  place("room.dressing.island-floor","dressing","walkInCloset.ts","slab_2f",F2_CLOSET.island,FLOOR_Y.f2);
  place("room.hall_2f.side-table","hall_2f","secondFloorSuite.ts","slab_2f",F2_SUITE.sideTable,FLOOR_Y.f2);

  for(const bed of ATTIC_BEDROOM.beds)place("room.attic.bed-"+bed.identity,"attic","atticBedroomLayout.ts","slab_3f",bed,FLOOR_Y.f3,bed.turn);
  place("room.attic.bath-floor","bath","atticBathLayout.ts","slab_3f",ATTIC_BATH_LAYOUT.tub,FLOOR_Y.f3);
  place("room.attic.window-bench","attic","atticWindowNookLayout.ts","slab_3f",ATTIC_WINDOW_NOOK.bench,FLOOR_Y.f3);
  place("garden.fountain","courtyard","villaConfig.ts","courtyard",{x:LAYOUT.fountain.cx,z:LAYOUT.fountain.cz},FLOOR_Y.out);
  const [x,z]=ROSE_WALK_STATIONS[0];
  place("coast.rose-trail-ground-projection","coast","gardenPaving.ts","exterior_neighborhood",{x,z},FLOOR_Y.out);
  place("coast.rose-lookout","coast","gardenPaving.ts","exterior_neighborhood",ROSE_LOOKOUT,ROSE_LOOKOUT.y);
}
