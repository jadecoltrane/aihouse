import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {PHASE_LOOK} from "../client/src/houseConfig.ts";
import {GRASS_PHASE_GAIN} from "../client/src/house/islandGrass.ts";
// Night ambient lifted for readability (Jade 2026-12-20): residents stay
// visible after dark, warm pools come from lamps, not global exposure.
assert.equal(PHASE_LOOK.night.hemiIntensity,.64);
assert.equal(PHASE_LOOK.night.exposure,1.08);
for(const mobile of [true,false]){
 const v=buildVilla({mobile,manualViewAnimation:true});
 const land=v.groups.exterior_neighborhood.getObjectByName("malibu_coastal_static_batch");
 assert(land.material.isMeshLambertMaterial,"paths share the lit coastal terrain batch");
 assert.equal(land.userData.pathLampSites,undefined);
 const sh={...T.ShaderLib.lambert,uniforms:{}};
 land.material.onBeforeCompile(sh,{});
 assert(!sh.fragmentShader.includes("pathLamp"));
 assert(!sh.uniforms.pathLampMap&&!sh.uniforms.pathLampGain);
 v.setPhaseMix([0,0,0,1],1);
 const ambient=land.material.color.clone();
 const expected=new T.Color(...GRASS_PHASE_GAIN.night);
 assert(Math.abs(ambient.r-expected.r)+Math.abs(ambient.g-expected.g)+Math.abs(ambient.b-expected.b)<1e-6);
 v.setPhaseMix([0,0,0,1],0);
 assert(land.material.color.equals(ambient),"bedtime does not change road/ground ambient tint");
 v.setPhaseMix([0,1,0,0],1);
 assert(land.material.color.equals(new T.Color(1,1,1)));
 v.dispose();
}
console.log("Roads share outdoor ambient light in both night states, without lamp light maps.");
