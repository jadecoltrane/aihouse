import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 天上的竖线回归（2026-12-21）：四张时段天空图都是等距柱状贴图，
// atan 在某一方位角把 u 从 1 跳回 0。隐式导数在那一列尖峰一整圈，
// 手机 GPU 把它画成淡竖线（uv 一条、旋转后的 nUV 再一条）。
// 修复契约：着色器只许用带接缝修正显式导数的 textureGrad 采样，
// 且夜空星星在画布左右边缘环绕绘制（其余三图的云絮/云带本就环绕）。
const shader = readFileSync(
  new URL("../client/src/house/continuousEnvironment.ts", import.meta.url),
  "utf8",
);
assert(shader.includes("textureGrad(map,uv,seamGrad(dFdx(uv)),seamGrad(dFdy(uv)))"),
  "sky maps must be sampled with seam-corrected explicit gradients");
assert(shader.includes("g.x-=round(g.x)"), "derivative wrap correction must stay");
for (const map of ["morningMap", "dayMap", "duskMap", "nightMap"]) {
  assert(!shader.includes(`texture2D(${map}`),
    `${map} must not go back to implicit-derivative sampling`);
  assert(shader.includes(`skySample(${map},`),
    `${map} must use the seam-free sampler`);
}
assert(shader.includes("map.wrapS=T.RepeatWrapping"),
  "longitude must stay periodic so the seam sample wraps");

// 夜空星星周期性：记录 arc 调用，贴边星星必须有 x±w 的环绕副本，
// 否则接缝处星星被切一半。画布宽 4096（createCoastalEveningSky）。
const arcs = [];
const ctx = {
  fillStyle: "",
  createLinearGradient: () => ({ addColorStop() {} }),
  fillRect() {}, beginPath() {}, fill() {},
  arc(x, y, r) { arcs.push([x, y, r]); },
};
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
};
const { createCoastalEveningSky } = await import("../client/src/house/sunlitSky.ts");
const tex = createCoastalEveningSky();
assert(tex, "night sky texture must build");
const W = 4096;
const key = ([x, y, r]) => `${x.toFixed(3)},${y.toFixed(3)},${r}`;
const drawn = new Set(arcs.map(key));
let edgeStars = 0;
for (const [x, y, r] of arcs) {
  if (x >= 0 && x < 4 || x > W - 4 && x <= W) {
    edgeStars++;
    assert(drawn.has(key([x - W, y, r])) && drawn.has(key([x + W, y, r])),
      `edge star at x=${x} must wrap to both opposite edges`);
  }
}
assert(edgeStars > 0, "fixture must actually contain edge stars to prove wrap");
tex.dispose();
console.log(`Sky seam OK: seam-corrected textureGrad for all four phase maps, ${edgeStars} edge stars wrap in longitude, no implicit-derivative sky sampling.`);
