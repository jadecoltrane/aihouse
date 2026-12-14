import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 手势不卡三件套（2026-12-14）：
// 1. pointercancel 全页面兜底转交 OrbitControls 清理旧手指；
// 2. 失焦/切后台清零指针；3. 飞行中手指落下立刻接管；
// 4. iOS 双指页面手势拦在画布上；5. 单指旋转/双指缩放映射不变。
const scene = readFileSync(new URL("../client/src/scene.tsx", import.meta.url), "utf8");
assert(scene.includes('document.addEventListener("pointercancel", rescuePointer)'), "pointercancel 兜底缺失");
assert(scene.includes('window.addEventListener("blur", resetPointers)'), "失焦清零缺失");
assert(scene.includes("resetPointers();quietOrbitFrames=0"), "切后台清零缺失");
assert(scene.includes("tween=null;taps.down"), "手指接管飞行缺失");
assert(scene.includes('"gesturestart"') && scene.includes('"gesturechange"'), "iOS 页面手势拦截缺失");
assert(scene.includes("controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }"), "单指/双指映射变了");
assert(scene.includes('document.removeEventListener("pointercancel", rescuePointer)'), "清理监听缺失");
console.log("check-gesture OK");
