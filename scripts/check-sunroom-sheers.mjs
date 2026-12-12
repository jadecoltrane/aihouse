import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {buildShell} from "../client/src/house/shell.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LAYOUT} from "../client/src/house/villaConfig.ts";
import {bindIndoorLife} from "../client/src/house/indoorLife.ts";
const m=createMaterials(2),g=buildShell(m).wall_1f_sunroom;
const panels=g.getObjectByName("sunroom_end_post_sheers");
assert(panels);
const {cx,cz,rGlass}=LAYOUT.sunroom;
for(const [name,start,end] of [["south",Math.PI/2,1.88],["west",2.84,Math.PI]]){
  const p=panels.getObjectByName("sunroom_sheer_"+name);
  assert(p&&!p.castShadow&&p.material.transparent&&p.material.forceSinglePass);
  assert(p.material.opacity<=.40);
  const position=p.geometry.getAttribute("position"),motion=p.geometry.getAttribute("curtainMotion");
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)-cx,z=position.getZ(i)-cz;
    const angle=Math.atan2(z,x);
    assert(Math.hypot(x,z)<rGlass-.065,"hanging inside curved glass");
    assert(angle>=start&&angle<=end,"only end posts dressed");
    if(Math.abs(position.getY(i)-.92)<.002||position.getY(i)>2.37)assert(motion.getX(i)<1e-6,"tie and ceiling rail stay put");
  }
  assert(motion.getX(position.count-1)>.9);
}
globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla({manualViewAnimation:true});
const cloth=v.groups.courtyard.children.find(o=>o.material?.name==="sunroom_ivory_voile");
assert(cloth&&cloth.geometry.hasAttribute("curtainMotion"),"both fabric panels share one animated batch");
bindIndoorLife(v.group);
v.setView("show");v.advanceView(performance.now()+1500);assert(v.groups.courtyard.visible);
v.setView("f2");v.advanceView(performance.now()+1500);assert(!v.groups.courtyard.visible,"sheers follow conservatory view, not floating alone");
v.dispose();
console.log("Sunroom end sheers: pinned above and at the tie, airy centre, no glass clash, one shared pass.");
