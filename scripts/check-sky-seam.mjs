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

// 顶部高度单一事实源（Jade 2026-12-21 整体审查：里高外低
// 根源是三套算法打架——外面色带、里面面板盖掉色带、里面
// 内边距再加 safe-top）。契约：--safe-top 是
// env(safe-area-inset-top) 唯一出口（注释外只出现一次），
// --top-strip-h 唯一高度（触屏 max(12px,safe-top)），小条
// fixed z101 盖在所有页面之上里外同高、实色无渐变无模糊，
// 里面内边距用同一 --top-strip-h 不再单独加 safe-top，
// --top-sky 只在根上定义且与 PHASE_LOOK.bg 同值，死公式
// （19px/5px 起算的旧 top）不许回来。
const app = readFileSync(new URL("../client/src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../client/src/villaUI.css", import.meta.url), "utf8");
const house = readFileSync(new URL("../client/src/houseConfig.ts", import.meta.url), "utf8");
assert(app.includes('className="villa-top-backdrop"'),
  "App must render the single top strip");
assert(app.indexOf('className="villa-top-backdrop"') > app.indexOf("<VillaPhone"),
  "top strip must render after the phone panel so inside and outside share one height");
assert(app.includes('meta[name="theme-color"]') && app.includes("PHASE_LOOK[dayPhase].bg"),
  "App must sync theme-color to the uniform sky colour");
assert((css.match(/env\(safe-area-inset-top/g) ?? []).length === 1 &&
  css.includes("--safe-top:env(safe-area-inset-top,0px)"),
  "env(safe-area-inset-top) must have exactly one outlet: --safe-top");
assert(css.includes("--top-strip-h:var(--safe-top)") &&
  css.includes("--top-strip-h:max(12px,var(--safe-top))") &&
  css.includes(".villa-top-backdrop{position:fixed;top:0;left:0;right:0;z-index:101;height:var(--top-strip-h);pointer-events:none;background:var(--top-sky)}") &&
  css.includes("padding:calc(8px + var(--top-strip-h))") &&
  css.includes(".villa-app:has(.villa-sheet-keyboard) .villa-top-backdrop{display:none}") &&
  !/\.villa-top-backdrop\{[^}]*linear-gradient/.test(css) &&
  !css.includes("backdrop-filter") &&
  !css.includes("calc(19px +") && !css.includes("calc(5px +"),
  "one strip height everywhere: 12px solid on touch above every page, no gradient/blur/dead top formulas");
for (const [phase, hex] of [["morning", "#efc8ce"], ["dusk", "#7c76a2"], ["night", "#7e7ea6"]]) {
  assert(css.includes(`.hatch-space-root:has(.villa-app[data-phase="${phase}"]){--top-sky:${hex}}`),
    `top sky colour must follow ${phase} from the root single source`);
  assert(house.includes(`bg: "${hex}"`), `--top-sky ${phase} must match PHASE_LOOK.bg`);
}
assert(!css.includes('.villa-app[data-phase="morning"]{--top-sky'),
  "--top-sky must not be redefined on .villa-app (root is the single source)");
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
