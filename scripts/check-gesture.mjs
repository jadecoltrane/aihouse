import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 手势不卡三件套（2026-12-14）：
// 1. pointercancel 全页面兜底转交 OrbitControls 清理旧手指；
// 2. 失焦/切后台清零指针；3. 飞行中手指落下立刻接管；
// 4. iOS 双指页面手势拦在画布上；5. 单指旋转/双指缩放映射不变。
// 2026-12-21 scene 拆分后手势本体在 scene/mount.ts，断言读两处拼接。
const scene = ["../client/src/scene.tsx","../client/src/scene/mount.ts"]
  .map(f => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
assert(scene.includes('document.addEventListener("pointercancel", rescuePointer)'), "pointercancel 兜底缺失");
assert(scene.includes('window.addEventListener("blur", resetPointers)'), "失焦清零缺失");
assert(scene.includes("resetPointers();picker.hide()"), "切后台清零缺失");
assert(scene.includes("tween=null;gate.clear();invalidateTap()"), "拖动接管飞行缺失");
// 转场闸门（2026-12-21）：飞行期间吞点击防连点穿透成双击楼层。
assert(scene.includes("createTransitionGate(CAMERA_CONFIG.tweenMs)"), "转场闸门缺失");
assert(scene.includes("gate.blocked(s.time)"), "闸门判定缺失");
assert(scene.includes("picker.warmPicking(5)"), "拾取 BVH 分帧预热缺失");
assert(scene.includes('"gesturestart"') && scene.includes('"gesturechange"'), "iOS 页面手势拦截缺失");
assert(scene.includes("controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }"), "单指/双指映射变了");
assert(scene.includes('document.removeEventListener("pointercancel", rescuePointer)'), "清理监听缺失");
console.log("check-gesture OK");
