#!/usr/bin/env bun
// 柱子阴影修复（主人 2026-12-14 定）：细长构件不投影、白柱不受檐影
// 切断、夜间月光几乎不留实影、白饰条夜间 0.08 暖米白托底。
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as THREE from "three";
globalThis.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 0);
globalThis.cancelAnimationFrame = id => clearTimeout(id);

const { PHASE_LOOK } = await import("../client/src/houseConfig.ts");
const { createMaterials, applyPhaseToMaterials } = await import("../client/src/house/materials.ts");
const { buildCourtyard } = await import("../client/src/house/courtyard.ts");
const { buildShell } = await import("../client/src/house/shell.ts");
const { buildVilla } = await import("../client/src/house/index.ts");

// 3. 夜晚方向光阴影浓度大幅降低（原 0.30），白天不动。
assert(PHASE_LOOK.night.shadowIntensity <= 0.1, "night moon shadow must be a whisper, not hard blocks");
assert.equal(PHASE_LOOK.day.shadowIntensity, 0.64);

// 2b. 白饰条夜间统一 #FFF5EB 托底 0.10~0.15，全屋对齐花房；白天仍随墙面。
{
  const m = createMaterials(2);
  applyPhaseToMaterials(m, "night");
  for (const mat of [m.trim, m.windowTrim]) {
    assert.equal(mat.emissive.getHex(), 0xfff5eb, "white trim night glow is warm cream #FFF5EB");
    assert(mat.emissiveIntensity >= 0.10 && mat.emissiveIntensity <= 0.15,
      `white trim night base glow in range, got ${mat.emissiveIntensity}`);
  }
  applyPhaseToMaterials(m, "day");
  assert.equal(m.trim.emissiveIntensity, m.wall.emissiveIntensity);
  assert.equal(m.windowTrim.emissiveIntensity, m.wall.emissiveIntensity);
}

// 1+2a. 西棚立柱/斜撑在源头就不投影不受影。
{
  const m = createMaterials(2);
  const { courtyard } = buildCourtyard(m, true);
  const posts = [];
  courtyard.traverse(o => {
    if (!o.isMesh || o.material !== m.trim) return;
    const wp = o.getWorldPosition(new THREE.Vector3());
    if (Math.abs(wp.x + 4.95) < 0.05 && wp.y > 0.8) posts.push(o);
  });
  assert(posts.length >= 4, `west porch posts/braces found (${posts.length})`);
  for (const p of posts) {
    assert.equal(p.castShadow, false, "west porch slim member must not cast");
    assert.equal(p.receiveShadow, false, "west porch slim member must not receive");
  }
}

// 2a. 花房弧柱/亮子柱源头不受影。
{
  const m = createMaterials(2);
  const groups = buildShell(m);
  const sun = groups.wall_1f_sunroom;
  const posts = [];
  sun.traverse(o => { if (o.isMesh && (o.name === "sunroom_slim_mullion" || o.name === "sunroom_glass_transom_post")) posts.push(o); });
  assert(posts.length >= 5, `sunroom arc posts found (${posts.length})`);
  for (const p of posts) assert.equal(p.receiveShadow, false, "sunroom arc post must not receive");
}

// 合批后仍成立：courtyard 与 slab_2f 各有一桶白饰条 cast+receive 全关，
// 且全屋合批后不存在「细杆形」投影桶（投影的都是大面合并体）。
{
  const villa = buildVilla({ maxAniso: 2 });
  for (const name of ["courtyard", "slab_2f"]) {
    const g = villa.groups[name];
    const clean = [...g.children].some(o => o.isMesh && !o.castShadow && !o.receiveShadow
      && (o.material?.vertexColors || o.material?.roughness === 0.82));
    assert(clean, `${name} keeps a no-cast/no-receive white trim batch after merging`);
  }
  // 全屋白饰条桶（vc-frame，初始 emissive #FFFDF9 珍珠纯白，2026-12-14 配色）合批后一律不受影。
  let frameBatches = 0;
  villa.group.traverse(o => {
    if (!o.isMesh || o.material?.emissive?.getHex?.() !== 0xfffdf9) return;
    frameBatches++;
    assert.equal(o.receiveShadow, false, "white trim batch must not receive shadow anywhere");
  });
  assert(frameBatches >= 3, `white trim batches found (${frameBatches})`);
  villa.group.traverse(o => {
    if (!o.isMesh || !o.castShadow) return;
    const geo = o.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const s = geo.boundingBox.getSize(new THREE.Vector3());
    const sorted = [s.x, s.y, s.z].sort((a, b) => a - b);
    assert(!(sorted[1] <= 0.105 && sorted[2] >= 0.30),
      `slim member still casts after batching (size ${sorted.map(v => v.toFixed(2))})`);
  });
}

// 室内夜光回收（主人 2026-12-14 追加）：珍珠奶油白 #FFF3E6，
// 室内亮度较过曝版回收 30%~35%，暖金只留局部灯具，外墙/夜空不动。
{
  const { villaRoomLight } = await import("../client/src/house/sunlitSky.ts");
  const night = PHASE_LOOK.night;
  assert.equal(night.hemiSky, 0xfff8f5, "night hemi sky is milky white");
  assert.equal(night.hemiGround, 0xfaf8ff, "night hemi ground is neutral white");
  assert.equal(night.sunColor, 0xfff6f0, "night moonlight is milky white");
  assert.equal(night.fillColor, 0xfaf8ff, "night fill is neutral white");
  assert(night.interiorLightIntensity >= 3.94 * 0.65 && night.interiorLightIntensity <= 3.94 * 0.70,
    `interior brightness -30-35%, got ${night.interiorLightIntensity}`);
  assert(night.interiorEmissive >= 0.065 * 0.65 && night.interiorEmissive <= 0.065 * 0.70,
    `interior emissive -30-35%, got ${night.interiorEmissive}`);
  assert.equal(night.bg, "#23304f", "night sky unchanged");
  for (let i = 0; i < 6; i++) {
    assert.equal(villaRoomLight("night", i).color, 0xfff3e6, `room ${i} night light is pearl cream`);
  }
  const m = createMaterials(2);
  applyPhaseToMaterials(m, "night");
  // 暖金只留灯具：lampWarm 夜间仍是 NIGHT_SILK 暖色，纱帘/地板不再暖橘。
  assert.equal(m.lampWarm.emissive.getHex(), 0xffdfb9, "lamp shades keep local warm silk");
  assert.equal(m.curtainCream.emissive.getHex(), 0xfff3ea, "curtains follow milky main light");
  assert.equal(m.floor.emissive.getHex(), 0xffe4c8, "floor no longer amber at night");
  assert(m.wallInner.emissiveIntensity <= 0.036 * 0.70, "inner wall emissive pulled back");
  assert(m.floor.emissiveIntensity <= 0.032 * 0.70, "floor emissive pulled back");
  assert(m.curtainCream.emissiveIntensity <= 0.30 * 0.70, "curtain emissive pulled back");
  // 夜晚主方向光投影彻底关（scene.tsx 源码断言），白天仍投。
  const { readFileSync: readScene } = await import("node:fs");
  const sceneSrc = readScene(new URL("../client/src/scene.tsx", import.meta.url), "utf8");
  assert(sceneSrc.includes('sun.castShadow = phase !== "night"'), "moonlight casts no shadow at night");
  const bounceSrc = readScene(new URL("../client/src/house/roomBounce.ts", import.meta.url), "utf8");
  assert(bounceSrc.includes("0xfff3e6"), "room wash is pearl cream");
  assert(bounceSrc.includes('indoor ? "0.67"'), "indoor wash pulled back ~33%");
}

// 月亮抬高（主人 2026-12-14 追加）：moonV 必须在地平线之上至少 10°，
// 否则又被屋顶挡住看不见。
{
  const { readFileSync } = await import("node:fs");
  const skySrc = readFileSync(new URL("../client/src/house/sunlitSky.ts", import.meta.url), "utf8");
  const moonMatch = /moonV=\.5-([\d.]+)\/180/.exec(skySrc);
  assert(moonMatch, "moon must sit above the horizon (moonV = .5 - x/180)");
  assert(Number(moonMatch[1]) >= 10, `moon raised at least 10 degrees, got ${moonMatch[1]}`);
}

console.log("Column shadows OK: slim members cast nothing, all white trim receives nothing, moonlight casts nothing at night, white trim #FFF5EB glow 0.12, interior pearl cream pulled back ~33%.");
