import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";

for(const mobile of [true,false]){
  const v=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
  const side=v.groups.wall_1f_tea;
  const ray=(x,y,z,dx,dy,dz,far)=>{
    const probe=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz),0,far);
    const meshes=[];
    v.group.traverseVisible(o=>{if(o.isMesh && o.material.visible)meshes.push(o)});
    return probe.intersectObjects(meshes,false).length>0;
  };
  function check(az,closed){
    v.setAzimuth(az);
    v.advanceView(performance.now()+500);v.group.updateMatrixWorld(true);
    assert.equal(side.visible,closed);
    assert.equal(v.groups.roof_tea.visible,closed,"tea roof returns with the tea walls at the back");
    // Left (east) wall page: shrinks with the north cutaway when entering
    // the house, returns to full height from the south and in show view.
    for(const name of ["wall_1f_e","wall_2f_e"]){
      const wall=v.groups[name];
      assert(wall.visible,`${name} stays as a low stub, never vanishes`);
      if(closed)assert.equal(wall.scale.y,1,`${name} full height when the house is closed up`);
      else assert(Math.abs(wall.scale.y-.35/2.55)<1e-6,`${name} cut to 0.35m in daily, got scale ${wall.scale.y}`);
    }
    // Left (east) roof slope shrinks into its eave with the wall page;
    // the east knee wall shrinks too so it cannot poke through the slope.
    const slope=v.groups.roof_main_e, knee=v.groups.wall_3f_e_knee;
    assert(slope&&knee,"east slope and knee stay controlled groups");
    assert(slope.visible&&knee.visible,"slope and knee shrink, never vanish");
    if(closed){
      assert.equal(slope.scale.y,1,"east slope full height when the house is closed up");
      assert.equal(knee.scale.y,1,"east knee full height when the house is closed up");
    }else{
      assert(Math.abs(slope.scale.y-.35/(1.98/.35))<1e-6,`east slope flattened to the eave in daily, got scale ${slope.scale.y}`);
      assert(Math.abs(knee.scale.y-.35/.67)<1e-6,`east knee cut to 0.35m in daily, got scale ${knee.scale.y}`);
    }
    // Actual batched draw ranges, including the mobile wall and furnishing indices.
    assert.equal(ray(4.15,1.46,-4,-1,0,0,.74),closed,"tea room arch wall");
    assert.equal(ray(3.26,1.4,-4,0,-1,0,.55),true,"tea chest");
    assert(ray(-3.21,2.5,-1.325,0,-1,0,1.38),"fridge stays");
    assert.equal(ray(-2.17,1.5,-2.5,0,-1,0,.75),true,"kitchen run");
    assert.equal(ray(-.63,4,-2.61,0,-1,0,.68),true,"studio window chest");
    assert.equal(ray(2.55,6.3,-2.24,0,-1,0,.7),true,"attic tub");
    assert(ray(1.1,1,-4,0,-1,0,.34),"tea table remains");
    assert(ray(-1.94,1.4,-1.06,0,-1,0,.49),"island remains");
  }
  const glazing=v.group.getObjectByName("sunroom_daily_glazing");
  const porch=v.group.getObjectByName("near_house_porched_entry");
  assert(glazing&&porch,"independent open-view groups survive batching");
  v.setPhase("night");v.setView("daily");
  assert(glazing.visible&&porch.visible,"normal daily mode retains all three fittings");
  v.setPhase("day");assert(glazing.visible&&porch.visible,"phase cannot hide daily fittings");
  check(10.5,false);
  // Small direction reversals at the boundary must not strobe mounted objects.
  check(124,false);check(126,false);check(129,true);check(124,true);
  check(180,true);check(40,false);
  v.setView("show");check(10.5,true);
  assert(glazing.visible&&porch.visible,"complete facade restored in show");
  v.setView("open");v.advanceView(performance.now()+500);
  assert(!glazing.visible&&!porch.visible,"only fully open mode hides the glazing, shoe bench and umbrella stand");
  v.setPhase("night");assert(!glazing.visible&&!porch.visible,"phase cannot re-show open-view fittings");
  v.setPhase("day");assert(!glazing.visible&&!porch.visible);
  v.setView("daily");v.advanceView(performance.now()+500);
  assert(glazing.visible&&porch.visible,"returning to normal restores fittings");
  v.dispose();
}
console.log("Daily cutaway: tea wall disappears and returns, low and freestanding furniture stays.");
