import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {malibuShore} from "../client/src/house/malibu.ts";
import {nearIslandWalk,WALK_LENGTH,sampleIslandWalk} from "../client/src/house/islandWalk.ts";
import {pathLampLevel,PATH_LAMP_RADIUS} from "../client/src/house/pathLampLighting.ts";
import {PHASE_LOOK} from "../client/src/houseConfig.ts";
assert(PHASE_LOOK.night.hemiIntensity===.48);
assert(PHASE_LOOK.night.exposure===1.02);
for(const mobile of [true,false]){
 const v=buildVilla({mobile,manualViewAnimation:true});
 const land=v.groups.exterior_neighborhood.getObjectByName("malibu_coastal_static_batch");
 const sites=land.userData.pathLampSites;
 assert(sites.length>20);
 for(const p of sites)assert(pathLampLevel(p.x,p.z,sites)>.98);
 let lit=0,total=0;
 for(let d=0;d<WALK_LENGTH;d+=.25){
   const p=sampleIslandWalk(d);total++;
   if(pathLampLevel(p.x,p.z,sites)>.04)lit++;
 }
 assert(lit/total>.85,"most of the loop receives local lamp illumination");
 const sh={...T.ShaderLib.lambert,uniforms:{}};
 land.material.onBeforeCompile(sh,{});
 assert(sh.fragmentShader.includes("lampFalloff*lowSurface*pathLampGain"));
 const host=land.getObjectByName("malibu_coastal_life_actors");
 v.setPhaseMix([0,0,0,1],1);
 assert.equal(sh.uniforms.pathLampGain.value,1);
 assert(host.userData.coastalLifeState.strollers.every(s=>!s.rig.root.visible));
 v.setPhaseMix([0,0,0,1],0);assert.equal(sh.uniforms.pathLampGain.value,0);assert(!host.visible);
 v.setPhaseMix([0,1,0,0],1);assert.equal(sh.uniforms.pathLampGain.value,0);
 assert(host.userData.coastalLifeState.strollers.every(s=>s.rig.root.visible));
 v.dispose();
}
console.log("Grounded lanterns and light-map wash, night pedestrian schedule, moonlit outdoor palette.");
