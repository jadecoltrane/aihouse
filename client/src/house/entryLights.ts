import * as T from "three";
import { box, cyl, type Materials } from "./materials";
import { installAtMount, type LightMount } from "./architectureMounts";
import { MANOR_STEPS } from "./porchSteps";

// Open ends where ferrules cover both rims. Retain the closed bottom of the pendant.
function tube(rt:number,rb:number,h:number,mat:T.Material,x:number,y:number,z:number,n=6){
  const part=new T.Mesh(new T.CylinderGeometry(rt,rb,h,n,1,true),mat);
  part.position.set(x,y,z);
  return part;
}

/** Coordinates relative to the 1F finished landing. All three fixtures collapse
 * with the entry door, including their glass, filament and soft back glow. */
export function addEntryLights(parent:T.Group, m:Materials, mounts:readonly [LightMount,LightMount,LightMount]) {
  const set=new T.Group();
  set.name="portico_lanterns";
  const brass=m.gold, ivory=m.windowTrim;
  const lamp=new T.Group();
  lamp.name="portico_hanging_lantern";
  installAtMount(set,mounts[0],lamp,"entryLights.ts");
  lamp.add(cyl(.067,.043,.027,ivory,0,-.0135,0,8),
    tube(.014,.014,.069,brass,0,-.061,0,6),
    cyl(.031,.047,.026,brass,0,-.104,0,8),
    tube(.046,.152,.071,ivory,0,-.151,0,6),
    cyl(.155,.155,.021,brass,0,-.196,0,6),
    cyl(.113,.108,.024,brass,0,-.426,0,6),
    tube(.107,.034,.041,ivory,0,-.458,0,6),
    cyl(.031,.011,.024,brass,0,-.490,0,6));
  // Six tapered glass panes, framed independently of the luminous opal core.
  const panes=new T.Mesh(new T.CylinderGeometry(.135,.096,.212,6,1,true),m.glass);
  panes.position.y=-.31;
  panes.renderOrder=10;
  panes.userData.glassLayer="outer";
  lamp.add(panes);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    const rib=tube(.01,.009,.219,brass,.116*Math.sin(a),-.31,.116*Math.cos(a),4);
    rib.rotation.set(Math.atan2(.039,.212),a,0,"YXZ");
    lamp.add(rib);
  }
  const bulb=new T.Mesh(new T.SphereGeometry(.078,8,5),m.entryLamp);
  bulb.scale.y=1.24;
  bulb.position.y=-.31;
  lamp.add(tube(.024,.027,.023,brass,0,-.212,0,7),bulb);
  for(const mount of mounts.slice(1)){
    // Inset on the jambs rather than hidden behind the wider porch columns.
    const wall=new T.Group();
    wall.name="portico_jamb_lamp";
    installAtMount(set,mount,wall,"entryLights.ts");
    wall.scale.setScalar(.78);
    wall.add(box(.055,.29,.022,ivory,0,0,.01,false),
      box(.041,.262,.015,brass,0,0,.027,false));
    for(const s of [-1,1]){
      wall.add(box(.02,.023,.089,brass,0,s*.124,.073,false),
        cyl(.054,.054,.022,brass,0,s*.139,.114,6),
        tube(s>0?.017:.053,s>0?.053:.017,.048,ivory,0,s*.173,.114,6),
        cyl(.019,.019,.027,brass,0,s*.208,.114,5));
    }
    wall.add(tube(.043,.043,.26,m.entryLamp,0,0,.114,6));
    const halo=new T.Mesh(new T.PlaneGeometry(.48,.74),m.entryHalo);
    halo.position.z=.005;
    halo.renderOrder=9;
    wall.add(halo);
  }
  set.traverse(o=>{
    if(o instanceof T.Mesh){
      o.castShadow=false;
      o.receiveShadow=!o.material.transparent;
    }
  });
  parent.add(set);
}

/** Short inset diffusers below the stone nosings. Low-power warm white follows
 * the house phase, with no additional point lights or shadow casters. */
export function addStairLights(parent:T.Group,m:Materials) {
  const strips=new T.Group();
  strips.name="portico_step_lights";
  for(const [z,top] of MANOR_STEPS.front){
    const diffuser=box(MANOR_STEPS.width-.20,.011,.012,m.entryStrip,MANOR_STEPS.x,top-.032,z+.0055,false);
    strips.add(diffuser);
  }
  parent.add(strips);
}
