#!/usr/bin/env bun
// scripts/check-coplanar.mjs
// 粉色别墅构建时共面检查门（防屏闪回潮）。
// 建整屋（buildVilla），扫全部世界坐标三角面：同向法向（dot > 0.99）、
// 平面距 < 0.025、投影重叠 > 1e-4 的一对即列为待复核候选，报错退出 1，
// 不让带闪的代码提交。反向法向背靠背是良性（必有一面被剔除），不报。
// 已知良性对写进 ALLOWLIST（须注明原因）；其余一律失败。
// 用法：bun scripts/check-coplanar.mjs
// 只做几何检查，不渲染、不发布、不截图。

import * as THREE from "three";

import "./canvas-stub.mjs";
// 视图动画用的浏览器 API：几何检查不需要跑动画，桩成空操作即可。
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};

const SEP = 0.025; // 分离标准（见 docs/specs/04-anti-flicker-rules.md §2.1）
const OVERLAP_MIN = 1e-4; // 投影重叠面积下限
import { nearbyPairs, projectedOverlap } from "./triangle-overlap.mjs";

// 已知良性对：{mesh（子串匹配）, near（附近一点 [x,y,z]）, reason}
// 命中即跳过，不计入失败。新增良性对必须写明原因，禁止空口袋。
const ALLOWLIST = [
  // 老虎窗侧壁内面 × 3F 电梯玻璃：反向法向＋玻璃透明混合，确定性叠加不闪。
  // （本脚本只报同向对，理论上不会命中；留作兜底说明。）
  { mesh: "dormer", near: [0.45, 6.5, -1.35], reason: "老虎窗侧壁×电梯玻璃，反向法向良性" },
  // 蔷薇藤叶／花球球体重叠（2026-12-11，Claude 共面检查结论＋定点探针核对）：
  // roseVine 的叶（SphereGeometry r=0.054）与花球（r=0.055）贴枝相交，
  // 探针确认聚类处法向全向发散（曲面），不是两块平行面贴合，按 §1 判定铁律属良性。
  // 以下 4 条 entry 逐点核对过：只盖住花心 0.12 内的蔷薇聚类，0.6 半径内无未核实的
  // 非蔷薇聚类（门廊墙簇、北棚顶／底部结构簇未进，因 0.6 内混有未核实的墙／结构簇）。
  // 阈值 0.025 未动，判定逻辑未动。
  // 西棚 6 条已删（2026-12-11：西棚玫瑰藤整段拿掉，藤没了，entry 跟着删，不留死配置）。
  { mesh: "courtyard", near: [-2.66, 1.05, -6.65], reason: "北棚蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-2.66, 0.87, -5.95], reason: "北棚蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-0.94, 0.97, -6.65], reason: "北棚蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-0.94, 0.78, -5.95], reason: "北棚蔷薇藤叶/花球球体重叠" },
];

const { buildVilla } = await import("../client/src/house/index.ts");

const villa = buildVilla({ maxAniso: 8 });
const root = villa.group;
root.updateMatrixWorld(true);

// ---- 收集全部世界坐标三角面 ----
const tris = [];
const v = new THREE.Vector3();
const collect = (mesh) => {
  const geo = mesh.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position) return;
  const pos = geo.attributes.position;
  const idx = geo.index ? geo.index.array : null;
  const mw = mesh.matrixWorld;
  let name = mesh.name || mesh.parent?.name || "unnamed";
  const ranges = mesh.userData.wallRanges;
  let rangeIndex = 0;
  const count = idx ? idx.length / 3 : pos.count / 3;
  for (let t = 0; t < count; t++) {
    if (ranges && ranges[rangeIndex]?.start === t * 3) name = ranges[rangeIndex++].name;
    const pts = [];
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx[t * 3 + k] : t * 3 + k;
      v.fromBufferAttribute(pos, vi).applyMatrix4(mw);
      pts.push(v.clone());
    }
    // 退化三角面（面积≈0）跳过
    const e1 = new THREE.Vector3().subVectors(pts[1], pts[0]);
    const e2 = new THREE.Vector3().subVectors(pts[2], pts[0]);
    const n = new THREE.Vector3().crossVectors(e1, e2);
    const area2 = n.length();
    if (area2 < 1e-12) continue;
    n.normalize();
    const c = new THREE.Vector3()
      .addVectors(pts[0], pts[1])
      .add(pts[2])
      .multiplyScalar(1 / 3);
    tris.push({ mesh: name, pts, n, c, box: new THREE.Box3().setFromPoints(pts).expandByScalar(SEP/2) });
  }
};
root.traverse((o) => {
  if (o.isMesh) collect(o);
});
console.log(`triangles: ${tris.length}`);

const isAllowlisted = (t, near) =>
  ALLOWLIST.some(
    (a) =>
      t.mesh.includes(a.mesh) &&
      Math.hypot(near[0] - a.near[0], near[1] - a.near[1], near[2] - a.near[2]) < 0.12,
  );

const violations = [];
for (const [a, b, d] of nearbyPairs(tris, SEP)) {
  const overlapArea = projectedOverlap(a.pts, b.pts, a.n);
  if (overlapArea <= OVERLAP_MIN) continue;
  const near = a.box.clone().intersect(b.box).getCenter(new THREE.Vector3()).toArray();
  if (isAllowlisted(a, near) && isAllowlisted(b, near)) continue;
  violations.push({
    meshA: a.mesh, meshB: b.mesh, dist: d,
    at: near.map(v => +v.toFixed(2)),
    area: overlapArea,
  });
}

console.log(`violations (<${SEP}, same-facing, overlapping): ${violations.length}`);
// 按（mesh 对＋0.2 格位置）聚类去重：同一处闪只报一次，附最小距离与个数
const clusters = new Map();
for (const v of violations) {
  const ck = `${v.meshA}|${v.meshB}|${Math.round(v.at[0] / 0.2)}|${Math.round(v.at[1] / 0.2)}|${Math.round(v.at[2] / 0.2)}`;
  if (!clusters.has(ck)) clusters.set(ck, { ...v, count: 0, minDist: 99 });
  const c = clusters.get(ck);
  c.count++;
  c.area = Math.max(c.area, v.area);
  if (v.dist < c.minDist) c.minDist = v.dist;
}
const list = [...clusters.values()].sort((a, b) => a.minDist - b.minDist || b.area - a.area);
console.log(`clusters (distinct spots): ${list.length}`);
for (const v of list) {
  console.log(
    `  FAIL ${v.meshA} x ${v.meshB} minDist=${v.minDist.toFixed(4)} n=${v.count} maxArea=${v.area.toFixed(5)} at=[${v.at}]`,
  );
}
if (violations.length > 0) {
  console.log("coplanar check FAILED");
  process.exit(1);
}
console.log("coplanar check PASSED");
