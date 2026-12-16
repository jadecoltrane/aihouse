import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { bindCoastalLife } from "../client/src/house/coastalLife.ts";
import { buildVilla } from "../client/src/house/index.ts";
import { sampleShoppingWalk } from "../client/src/house/islandWalk.ts";
import { awakeLighting } from "../client/src/house/continuousEnvironment.ts";

const morning=[1,0,0,0], day=[0,1,0,0], dusk=[0,0,1,0], night=[0,0,0,1];
const visible=rig=>{
  for(let p=rig.root;p;p=p.parent)if(!p.visible)return false;
  return true;
};
for(const mobile of [true,false]){
  const villa=buildVilla({mobile,manualViewAnimation:true});
  try {
    const coast=villa.group.getObjectByName("malibu_coastal_life_actors");
    const state=coast.userData.coastalLifeState;
    const swimmers=coast.getObjectByName("coastal_beach_swimmers");
    const strolling=()=>state.strollers.filter(s=>visible(s.rig));
    const tick=bindCoastalLife(villa.group);
    villa.setPhaseMix(day,1);
    assert.equal(strolling().length,6);
    assert(swimmers.visible);
    villa.setPhaseMix(morning,1);
    assert.equal(strolling().length,3);
    villa.setPhaseMix(dusk,1);
    const duskWalkers=strolling();
    assert.equal(duskWalkers.length,3);
    villa.setPhaseMix(night,awakeLighting(21));
    const nightWalkers=strolling();
    assert.equal(nightWalkers.length,2,"night but awake is quieter, not empty");
    assert(nightWalkers.every(walker=>duskWalkers.includes(walker)));
    assert(!swimmers.visible&&state.kayaks.every(k=>!k.root.visible),"night swimming and kayaking still closed");

    // The production render tick advances the same approved shopping route,
    // including pose changes. No new meshes, routes, or early ferry guests.
    tick(.1,false);
    for(const walker of nightWalkers){
      const index=state.strollers.indexOf(walker);
      const p=sampleShoppingWalk(5.6,index,walker.speed,walker.direction,walker.timeOffset);
      assert(Math.abs(walker.rig.root.position.x-p.x)<1e-7
        &&Math.abs(walker.rig.root.position.y-p.y-.004)<1e-7
        &&Math.abs(walker.rig.root.position.z-p.z)<1e-7);
    }
    assert(state.ferry.guests.every(g=>!visible(g.rig)),"ferry still has no night guests");
    coast.userData.setCoastalWeather(.45,0);
    assert(nightWalkers.every(s=>s.rig.umbrella.visible));
    const positions=nightWalkers.map(w=>w.rig.root.position.clone());
    tick(.1,true);
    assert(nightWalkers.every((w,i)=>w.rig.root.position.equals(positions[i])),"reduce motion still pauses");
    // One actor can be in an existing shop dwell. Give it time beyond that
    // normal pause rather than demanding every walker move in every frame.
    for(let i=0;i<140;i++)tick(.1,false);
    assert(nightWalkers.every((w,i)=>!w.rig.root.position.equals(positions[i])),"both nocturnal walkers continue after normal shop pauses");

    villa.setPhaseMix(night,awakeLighting(2));
    assert.equal(strolling().length,0,"all pedestrians still go away at bedtime");
    const sleeping=nightWalkers.map(w=>w.rig.root.position.clone());
    tick(.1,false);
    assert(nightWalkers.every((w,i)=>w.rig.root.position.equals(sleeping[i])),"bedtime still stops the actor clock");
    villa.setPhaseMix(night,awakeLighting(21));
    assert.equal(strolling().length,2,"awake replay restores the same two walkers, not everyone");
    villa.setPhaseMix(day,1);
    assert.equal(strolling().length,6);
  } finally {villa.dispose();}
}
console.log("Coastal pedestrians: day 6, morning/dusk 3, awake night 2, asleep 0; actual path, rain, ferry and motion gates preserved.");
