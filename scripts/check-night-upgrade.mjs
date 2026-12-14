import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PHASE_LOOK, coastalHorizon } from "../client/src/houseConfig.ts";
import { phaseLook, villaRoomLight, createNightStars } from "../client/src/house/sunlitSky.ts";
import { createMaterials, applyPhaseToMaterials } from "../client/src/house/materials.ts";

const src = (p) => readFileSync(new URL(`../client/src/${p}`, import.meta.url), "utf8");

// 1. 夜晚光色总表：半球天光冰蓝 #7C9CE5 低强度、地面反弹暖杏 #C99A7E，
//    禁中性灰；室内强度保持回收后的 2.64 不抬。
const night = phaseLook("night");
assert.equal(night.hemiSky, 0x7c9ce5, "night hemi sky is moonlight ice blue");
assert.equal(night.hemiGround, 0xc99a7e, "night hemi ground is warm champagne apricot");
assert(night.hemiIntensity > 0.3 && night.hemiIntensity <= 0.5, "hemi stays low");
assert.equal(night.interiorLightIntensity, 2.64, "interior intensity not raised");
assert.equal(night.bg, "#16264F");
assert.equal(coastalHorizon("night", night.fogNear, night.fogFar, true, night.bg).color, "#273561");

// 2. 窗户室内光暖蜂蜜奶油 #FFE4B8。
assert.equal(villaRoomLight("night", 0).color, 0xffe4b8, "window light is warm honey cream");

// 3. 天空画布：三段渐变色值在源码里，旧的画布星点循环已删（星星走 Points）。
const sky = src("house/sunlitSky.ts");
for (const hex of ["#0B1430", "#16264F", "#273561"]) assert(sky.includes(hex), `sky gradient has ${hex}`);
assert(!sky.includes("horizonStar"), "painted canvas stars removed");
const stars = createNightStars();
assert(stars.points.isPoints, "stars are one batched Points");
assert.equal(stars.points.geometry.getAttribute("position").count, 460);
stars.setPhase("day"); assert.equal(stars.points.visible, false);
stars.setPhase("night"); assert.equal(stars.points.visible, true);
stars.dispose();

// 4. 海面：夜海亮端逐值 #0D2442 的线性分量；月光碎钻带函数存在且已接线。
const water = src("house/malibuNightWater.ts");
assert(water.includes("vec3(0.051,0.141,0.259)"), "night sea bright end is #0D2442");
assert(water.includes("addMoonlightGlints"), "moonlight glitter band defined");
assert(src("house/malibu.ts").includes("addMoonlightGlints(night,breath,malibuShore,waterY)"), "glitter band wired into night batch");

// 5. 草地/树木：夜晚压暗偏森蓝绿，白天逐值还原。
const m = createMaterials(2, true, true);
applyPhaseToMaterials(m, "day");
const dayLawn = m.lawn.color.getHex(), dayLeaf = m.leaf.color.getHex();
applyPhaseToMaterials(m, "night");
const lum = (hex) => { const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]; return (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255; };
assert(lum(m.lawn.color.getHex()) < lum(dayLawn) * .62, "lawn darkened ~45-50% at night");
assert(lum(m.leaf.color.getHex()) < lum(dayLeaf) * .62, "leaf darkened ~45-50% at night");
applyPhaseToMaterials(m, "day");
assert.equal(m.lawn.color.getHex(), dayLawn, "day lawn restored exactly");
assert.equal(m.leaf.color.getHex(), dayLeaf, "day leaf restored exactly");
assert(src("house/malibuRidgeHaze.ts").includes("land.material.color.setRGB(.55,.63,.60)"), "island terrain night tint");

// 6. 庭院夜灯：山墙/屋檐光晕、地面光斑、萤火虫（只夜晚）都在源码里接好。
const garden = src("house/gardenNightLights.ts");
assert(garden.includes("南山墙左斜串灯") && garden.includes("二楼南檐串灯"), "gable/eave glow sprites added");
assert(garden.includes("night_ground_light_pools"), "ground light pools added");
assert(garden.includes("night_fireflies"), "fireflies added");
assert(garden.includes('fireflies.visible=phase==="night"'), "fireflies night-only");

console.log("Night upgrade OK: sapphire sky + twinkling Points stars, #0D2442 sea + moonlight glitter, ice-blue/apricot hemisphere, #FFE4B8 windows, gable/eave glows, ground pools, night-only fireflies; daytime colours restored exactly.");
