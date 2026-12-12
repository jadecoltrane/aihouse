import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindRoomBounce} from "../client/src/house/roomBounce.ts";
import {bindRoomLightBudget} from "../client/src/house/roomLightBudget.ts";
import {bindTerraceGlow} from "../client/src/house/terraceGlow.ts";

for(const lowCostGlass of [true,false]){
  const villa=buildVilla({lowCostGlass,manualViewAnimation:true});
  const root=villa.group;
  const before=villa.stats(),bounce=bindRoomBounce(root);
  const downstairs=new Map();
  villa.groups.furn_1f.traverse(o=>{if(o.isMesh)downstairs.set(o,o.material);});
  const phase=bindTerraceGlow(root);
  bindRoomLightBudget(root);
  for(const [node,material] of downstairs)assert.equal(node.material,material);
  const roles=new Set(),controls=new Set();
  root.traverse(o=>{
    if(!o.isMesh || Array.isArray(o.material))return;
    const mat=o.material;
    const role=mat.customProgramCacheKey().match(/terrace-night-(\w+)/)?.[1];
    if(!role)return;
    roles.add(role);
    if(role==="pane"){
      assert.equal(o.parent.name,"roof_main");
      assert.equal(mat.isMeshBasicMaterial===true,lowCostGlass);
      assert.equal(o.renderOrder,10);
    }
    if(role==="lantern")assert.equal(o.name,"wall_batch");
    if(role==="tile")assert.equal(mat.map.name,"balcony_cream_rosettes");
    const shader={...T.ShaderLib[mat.isMeshBasicMaterial?"basic":"standard"],uniforms:{}};
    mat.onBeforeCompile(shader,{});
    assert(shader.fragmentShader.includes("terraceNight"));
    controls.add(shader.uniforms.terraceNight);
  });
  assert.deepEqual([...roles].sort(),["detail","lantern","pane","tile"]);
  assert.equal(controls.size,1);
  for(const time of ["day","night","dusk","day"]){
    villa.setPhase(time);bounce(time);phase(time);
    assert.equal([...controls][0].value,time==="night"?1:0);
    assert.deepEqual(villa.stats(),before,"no additional geometry or draw calls");
  }
  villa.dispose();
}
console.log("Terrace and dormer: scoped night-only accent, both glass paths, no extra draws.");
