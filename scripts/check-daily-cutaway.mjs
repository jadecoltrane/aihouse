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
    // Actual batched draw ranges, including the mobile wall and furnishing indices.
    assert.equal(ray(4.15,1.46,-4,-1,0,0,.74),closed,"tea room arch wall");
    assert.equal(ray(3.26,1.4,-4,0,-1,0,.55),closed,"tea chest");
    assert.equal(ray(-2.17,1.5,-2.5,0,-1,0,.75),closed,"kitchen run");
    assert.equal(ray(-.63,4,-2.61,0,-1,0,.68),closed,"studio window chest");
    assert.equal(ray(2.55,6.3,-2.24,0,-1,0,.7),closed,"attic tub");
    assert(ray(1.1,1,-4,0,-1,0,.34),"tea table remains");
    assert(ray(-1.94,1.4,-1.06,0,-1,0,.49),"island remains");
  }
  v.setPhase("night");v.setView("daily");
  check(10.5,false);check(180,true);check(40,false);
  v.setView("show");check(10.5,true);
  v.dispose();
}
console.log("Daily cutaway: tea wall and perimeter pieces disappear and return, central furniture stays.");
