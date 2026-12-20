import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {phaseLook,villaRoomLight} from "../client/src/house/sunlitSky.ts";
import {createMaterials,applyPhaseToMaterials} from "../client/src/house/materials.ts";
const n=phaseLook("night"),d=phaseLook("day"),evening=phaseLook("dusk");
// 2026-12-21 scheme: ambient pulled back to .80 (moon direction carries
// contrast); bound widened from .69, which the previous .95 already broke.
assert(n.hemiIntensity>=.62 && n.hemiIntensity<evening.hemiIntensity*.75);
assert(n.sunIntensity<d.sunIntensity*.25,"keep a night mood and the existing shadow-caster");
assert(n.exposure<=1.24,"limit blown highlights in the conservatory");
const p0=villaRoomLight("night",0),p1=villaRoomLight("night",1);
assert.deepEqual(p0,p1);assert(p0.intensity<4&&p1.range>2.9);
const m=createMaterials(2,true,true);
applyPhaseToMaterials(m,"day");
const day=[m.wall.emissiveIntensity,m.roof.emissiveIntensity,m.wallInner.emissiveIntensity];
applyPhaseToMaterials(m,"night");
// Lamp silk and room-light cream are deliberately two close tones
// (NIGHT_SILK 0xffdfb9 vs villaRoomLight 0xffe4b8); pin each its own.
assert.equal(m.lampWarm.emissive.getHex(),0xffdfb9);
assert.equal(m.lampElevatorCrown.emissive.getHex(),0xffdfb9);
assert(m.wall.emissiveIntensity>day[0]&&m.roof.emissiveIntensity>day[1]);
assert(m.wall.emissiveIntensity<.30,"use matte fill instead of turning masonry into signage");
// Lit windows (2026-12-21): phone glass is a warm cream face at night,
// clear again by day; inner panes weaker than the outer facade glass.
applyPhaseToMaterials(m,"night");
assert.equal(m.glass.color.getHex(),0xffd9a3,"night window glass is cream warm");
assert(m.glass.opacity>=.45&&m.glassInner.opacity<m.glass.opacity,"outer glass anchors, inner panes weaker");
applyPhaseToMaterials(m,"day");
assert(m.glass.opacity<=.15,"daytime glass back to clear");
assert.deepEqual([m.wall.emissiveIntensity,m.roof.emissiveIntensity,m.wallInner.emissiveIntensity],day);
console.log("Pearl night: restrained moonlight, lighter exterior pigments and matching room lights.");
