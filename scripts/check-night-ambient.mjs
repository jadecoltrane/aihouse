import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coastalHorizon, PHASE_LOOK } from "../client/src/houseConfig.ts";
import { phaseLook } from "../client/src/house/sunlitSky.ts";

const night=phaseLook("night"),day=phaseLook("day"),dusk=phaseLook("dusk");
const channels=hex=>[(hex>>16)&255,(hex>>8)&255,hex&255];
for(const tint of [night.hemiSky,night.hemiGround,night.fillColor]){
  const [r,g,b]=channels(tint);
  assert(b>r&&b>g,"the secondary light lifts shadows in lavender blue, not amber or white");
}
// Readable night, obvious contrast (Jade 2026-12-20, second pass): the
// first pass changed dead interiorLight* values and read as no change.
// Real pools live in roomLightBudget/indoorLampFinish; here we pin the
// deep-blue ambient, brighter bulbs/glow and readable moon fill.
// 2026-12-21 scheme: ambient/fill pulled back so the single moon
// direction splits lit/shade sides; sky pressed one notch darker.
assert(night.hemiIntensity>.72&&night.hemiIntensity<.88,"deep-blue moonlight ambient: exterior readable, not pitch black");
assert(night.fillIntensity>.10&&night.fillIntensity<.24,"fill stays subordinate to the moon direction");
assert(night.hemiIntensity<dusk.hemiIntensity&&night.hemiIntensity<day.hemiIntensity);
assert.equal(night.exposure,1.12);
assert(night.lampEmissive>=2.8&&night.glowOpacity>=.85,"bulbs and halos obviously brighter at night");
assert.equal(night.bg,"#1a2a4e","deep-blue sea-night sky against warm rooms");
assert.equal(PHASE_LOOK.dusk.exposure,1.01);
assert.equal(day.exposure,1.06);
const wide=coastalHorizon("night",night.fogNear,night.fogFar,true,night.bg);
assert(wide.near>=56&&wide.far<=145&&wide.far>wide.near);
assert.equal(wide.color,"#1a2a4e","night horizon fog matches the deep-blue sky");
assert(night.fogNear>=40&&night.fogFar>=85);
const wideDay=coastalHorizon("day",day.fogNear,day.fogFar,true,day.bg);
assert.deepEqual(wideDay,{near:98,far:178,color:day.bg});
// No moon halo (Jade 2026-12-20): the sky shader keeps the clean milky
// crescent with no exp(-md...) glow ring around it.
const sky=readFileSync(new URL("../client/src/house/continuousEnvironment.ts",import.meta.url),"utf8");
assert(!sky.includes("exp(-md*md"),"moon halo must not return");
assert.match(sky,/col=mix\(col,vec3\(1\.,\.95,\.86\),crescent\*moonVis\)/);
console.log("Night ambient is softly lifted and blue-lavender; daytime and exposure retained.");
