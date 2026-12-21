import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 天上的竖线回归（2026-12-21）：四张时段天空图都是等距柱状贴图，
// atan 在某一方位角把 u 从 1 跳回 0。隐式导数在那一列尖峰一整圈，
// 手机 GPU 把它画成淡竖线（uv 一条、旋转后的 nUV 再一条）。
// 修复契约：着色器只许用带接缝修正显式导数的 textureGrad 采样，
// 且夜空星星在画布左右边缘环绕绘制（其余三图是纯渐变，无纹理）。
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

// 状态栏就正常状态栏高度（Jade 2026-12-21 明确纠正：
// 不要模糊、不要预模糊条带、不要大色板）：宿主标题栏
// 一小条由 theme-color+SDK 根衬底实色填满，视口顶只留
// 12px 实色小条挡毛玻璃采样。契约：触屏小条高 12px、
// 实色背景（无渐变渐隐、无 backdrop blur、不许加高），
// 颜色随昼夜；App 同步 theme-color；顶部按钮 fixed。
const app = readFileSync(new URL("../client/src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../client/src/villaUI.css", import.meta.url), "utf8");
assert(app.includes('className="villa-top-backdrop"'),
  "App must render the top backdrop strip above the canvas");
assert(app.includes('meta[name="theme-color"]') && app.includes("PHASE_LOOK[dayPhase].bg"),
  "App must sync theme-color to the uniform sky colour");
assert(css.includes(".villa-top-backdrop{position:fixed;top:0;left:0;right:0;") &&
  css.includes("@media (pointer:coarse)") &&
  css.includes(".villa-top-backdrop{height:12px}") &&
  css.includes("background:var(--top-sky)}") &&
  !css.includes("height:max(154px") &&
  !css.includes("height:84px") &&
  !/\.villa-top-backdrop\{[^}]*linear-gradient/.test(css) &&
  !css.includes("backdrop-filter"),
  "top strip must be a 12px solid sky-colour strip on touch: no gradient fade band, no blur, no tall plate below the host title bar");
for (const phase of ["morning", "dusk", "night"]) {
  assert(css.includes(`.villa-app[data-phase="${phase}"]{--top-sky:`),
    `top sky colour must follow ${phase}`);
  assert(css.includes(`.hatch-space-root:has(.villa-app[data-phase="${phase}"])`),
    `host header underlay must follow ${phase}`);
}
assert(css.includes(".villa-dock-layer{position:fixed;") &&
  css.includes(".villa-quiet-toggle{position:fixed;") &&
  css.includes(".villa-phone-button,.visit-back {position:fixed;"),
  "top controls must stay fixed while the scene rotates");

// 夜空星星周期性：记录 arc 调用，贴边星星必须有 x±w 的环绕副本，
// 否则接缝处星星被切一半。画布宽 4096（createCoastalEveningSky）。
const arcs = [], stops = [];
const ctx = {
  fillStyle: "",
  createLinearGradient: () => ({ addColorStop(at, color) { stops.push([at, color]); } }),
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
// 蓝加紫一条渐变（2026-12-21）：蓝紫天顶、地平线无光带（细淡粉线
// 已按主人要求去掉），无纹理无波纹；星星尺寸不变（小而清晰）。
assert.deepEqual(stops[0], [0, "#242e60"], "zenith must be blue-purple");
assert(stops.some(([at, color]) => at === .50 && color === "#6973a4"),
  "horizon stays blue-purple, no light band");
assert(stops.every(([, hex]) => parseInt(hex.slice(5, 7), 16) >= parseInt(hex.slice(1, 3), 16)),
  "every night stop stays in the blue-purple family, never pink");
// 天空纹理回归：天气云幕不许再用正弦层画波纹，星星不许空间闪烁种子。
assert(!shader.includes("sin(d.x*8"), "weather veil must stay flat, no wavy sine layer");
assert(!shader.includes("seed=sin(dot(d"), "no spatial twinkle seed texturing the horizon");
assert(shader.includes("float veil=weatherCloud*.62;"), "cloudy sky is a flat veil over the clean gradient");
assert(arcs.every(([, , r]) => r <= 1.05), "stars stay small and clear");
tex.dispose();
console.log(`Sky seam OK: seam-corrected textureGrad for all four phase maps, ${edgeStars} edge stars wrap in longitude, no implicit-derivative sky sampling.`);
