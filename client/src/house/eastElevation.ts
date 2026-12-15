import * as T from "three";
import { box, type Materials } from "./materials";
import { WINDOWS } from "./villaConfig";
import { facadeWindowFlowers } from "./facadeFlowers";

export function dressEast(g:T.Group,m:Materials,wall:"e1"|"e2",floor:number){
  for(const w of WINDOWS.filter(w=>w.wall===wall)){
    const y=w.sillY-floor,z=w.center,r=w.width/2, rise=w.height-r;
    // The recessed sash and cross have already been fitted by dressWindow.
    g.add(box(.07,.119,.117,m.windowTrim,3.735,y+w.height+.027,z,false));
    for(const s of [-1,1]){
      g.add(box(.02,.018,r-.038,m.windowTrim,3.590,y+rise*.51,z+s*(r-.022)/2,false));
      g.add(box(.074,.065,.10,m.windowTrim,3.732,y+rise,z+s*(r+.025),false));
    }
    if(wall==="e2")g.add(facadeWindowFlowers(m,w.id,3.6,y,z,w.width,"e"));
    // All east windows retain only their sculpted white arched casing.
  }
  // Full-height corner pilasters are provided by shell.ts; do not stack overlapping duplicates.
}
