import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {PHASE_LOOK, dayPhaseFor} from "../client/src/houseConfig.ts";
import {createMaterials, applyPhaseToMaterials} from "../client/src/house/materials.ts";

const mats=createMaterials(2), {day,dusk,night}=PHASE_LOOK;
assert.equal(dayPhaseFor(new Date(2026,11,12,18,22)), "dusk");
assert(day.sunIntensity>day.hemiIntensity && day.fillIntensity<day.hemiIntensity*.45);
assert(day.interiorLightIntensity<.3 && dusk.interiorLightRange<3.5);
assert(day.exposure<=1.06 && dusk.exposure<=1.08);
assert(day.fogNear>=42 && dusk.fogNear>=37 && day.fogFar>day.fogNear);
assert(night.fogNear>=40 && night.fogFar>night.fogNear);
assert(night.interiorLightIntensity>dusk.interiorLightIntensity && night.interiorLightIntensity<4);
assert(night.exposure<=1.20);
applyPhaseToMaterials(mats,"day");
assert(mats.wall.emissiveIntensity<.02 && mats.floor.emissiveIntensity===0);
applyPhaseToMaterials(mats,"dusk");
assert(mats.wall.emissiveIntensity<.035 && mats.lampWarm.emissiveIntensity>.3);
console.log("Daylight OK: neutral key/fill balance, local dusk light, low wall and floor emission, bounded exposure for all phases.");
