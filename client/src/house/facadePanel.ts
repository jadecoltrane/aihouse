import * as T from "three";
import { box, type Materials } from "./materials";

// A blind arch on the existing solid pier. Local +Z points out of the house.
export function facadePanel(m:Materials,width:number,height:number,allWhite=false){
  const panel=new T.Group();
  panel.name="manor_blind_arch";
  const spring=height-width/2;
  for(const [inset,band,depth,finish] of [
    [0,allWhite?.065:.054,allWhite?.045:.048,m.windowTrim],[.092,.020,.022,allWhite?m.windowTrim:m.brassMatte],
  ] as const){
    const r=width/2-inset;
    const arch=new T.Mesh(new T.RingGeometry(r-band,r,20,1,0,Math.PI),finish);
    arch.position.set(0,spring,depth);
    panel.add(arch);
    for(const side of [-1,1]){
      panel.add(box(band,spring-inset,depth,finish,side*(r-band/2),(spring+inset)/2,depth/2,false));
    }
    panel.add(box(2*(r-band),band,depth,finish,0,inset+band/2,depth/2,false));
  }
  panel.add(box(.108,.095,.065,m.windowTrim,0,height-.027,.0325,false));
  panel.add(box(.054,.054,.012,allWhite?m.windowTrim:m.brassMatte,0,height-.027,.081,false));
  return panel;
}
