import assert from "node:assert/strict";
import { coastalHorizon, PHASE_LOOK } from "../client/src/houseConfig.ts";
import { phaseLook } from "../client/src/house/sunlitSky.ts";

const night=phaseLook("night"),day=phaseLook("day"),dusk=phaseLook("dusk");
const channels=hex=>[(hex>>16)&255,(hex>>8)&255,hex&255];
for(const tint of [night.hemiSky,night.hemiGround,night.fillColor]){
  const [r,g,b]=channels(tint);
  assert(b>r&&b>g,"the secondary light lifts shadows in lavender blue, not amber or white");
}
assert(night.hemiIntensity>.65&&night.hemiIntensity<.78);
assert(night.fillIntensity>.20&&night.fillIntensity<.27);
assert(night.hemiIntensity<dusk.hemiIntensity*.68&&night.hemiIntensity<day.hemiIntensity*.45);
assert.equal(night.exposure,1.18,"raising ambient light must not brighten the emissive bulbs or sky via exposure");
assert.equal(PHASE_LOOK.dusk.exposure,1.06);
assert.equal(day.exposure,1.025);
const wide=coastalHorizon("night",night.fogNear,night.fogFar,true,night.bg);
assert(wide.near>=56&&wide.far<=112&&wide.far>wide.near);
assert(night.fogNear>=40&&night.fogFar>=85);
const wideDay=coastalHorizon("day",day.fogNear,day.fogFar,true,day.bg);
assert.deepEqual(wideDay,{near:91,far:135,color:day.bg});
console.log("Night ambient is softly lifted and blue-lavender; daytime and exposure retained.");
