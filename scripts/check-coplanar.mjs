#!/usr/bin/env bun
// scripts/check-coplanar.mjs
// 粉色别墅构建时共面检查门（防屏闪回潮）。
// 建整屋（buildVilla），扫全部世界坐标三角面：同向法向（dot > 0.99）、
// 平面距 < 0.025、投影重叠 > 1e-4 的一对即真 z-fight，报错退出 1，
// 不让带闪的代码提交。反向法向背靠背是良性（必有一面被剔除），不报。
// 已知良性对写进 ALLOWLIST（须注明原因）；其余一律失败。
// 用法：bun scripts/check-coplanar.mjs
// 只做几何检查，不渲染、不发布、不截图。

import * as THREE from "three";

// ---- 极简 DOM 桩：materials.ts 只用到 document.createElement("canvas")
// ---- + 2d context 的 fillRect/arc/fill/stroke 等；几何检查不需要真贴图。
const ctxStub = () => ({
  fillStyle: "",
  strokeStyle: "",
  lineWidth: 1,
  fillRect() {},
  clearRect() {},
  beginPath() {},
  arc() {},
  fill() {},
  stroke() {},
  moveTo() {},
  lineTo() {},
  closePath() {},
  save() {},
  restore() {},
  translate() {},
  scale() {},
  rotate() {},
  setTransform() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  drawImage() {},
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  putImageData() {},
  measureText: () => ({ width: 0 }),
});
globalThis.document = {
  createElement: (tag) => {
    if (tag === "canvas") {
      return { width: 0, height: 0, getContext: () => ctxStub() };
    }
    return {};
  },
};
// 视图动画用的浏览器 API：几何检查不需要跑动画，桩成空操作即可。
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};

const SEP = 0.025; // 分离标准（见 docs/specs/04-anti-flicker-rules.md §2.1）
const OVERLAP_MIN = 1e-4; // 投影重叠面积下限
const CELL = 0.1; // 空间哈希格子边长

// 已知良性对：{mesh（子串匹配）, near（附近一点 [x,y,z]）, reason}
// 命中即跳过，不计入失败。新增良性对必须写明原因，禁止空口袋。
const ALLOWLIST = [
  // 老虎窗侧壁内面 × 3F 电梯玻璃：反向法向＋玻璃透明混合，确定性叠加不闪。
  // （本脚本只报同向对，理论上不会命中；留作兜底说明。）
  { mesh: "dormer", near: [0.45, 6.5, -1.35], reason: "老虎窗侧壁×电梯玻璃，反向法向良性" },
  // 蔷薇藤叶／花球球体重叠（2026-12-11，Claude 共面检查结论＋定点探针核对）：
  // roseVine 的叶（SphereGeometry r=0.054）与花球（r=0.055）贴枝相交，
  // 探针确认聚类处法向全向发散（曲面），不是两块平行面贴合，按 §1 判定铁律属良性。
  // 以下 10 条 entry 逐点核对过：只盖住花心 0.12 内的蔷薇聚类，0.6 半径内无未核实的
  // 非蔷薇聚类（门廊墙簇、北棚顶／底部结构簇未进，因 0.6 内混有未核实的墙／结构簇）。
  // 阈值 0.025 未动，判定逻辑未动。
  { mesh: "courtyard", near: [-5.03, 0.8, -2.85], reason: "西棚北柱蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-5.03, 1.6, -2.85], reason: "西棚北柱蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-5.03, 0.8, -1.25], reason: "西棚中柱蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-5.03, 1.6, -1.25], reason: "西棚中柱蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-5.03, 0.8, 0.35], reason: "西棚南柱蔷薇藤叶/花球球体重叠" },
  { mesh: "courtyard", near: [-5.03, 1.6, 0.35], reason: "西棚南柱蔷薇藤叶/花球球体重叠" },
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
  const name = mesh.name || mesh.parent?.name || "unnamed";
  const count = idx ? idx.length / 3 : pos.count / 3;
  for (let t = 0; t < count; t++) {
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
    tris.push({ mesh: name, pts, n, c, area: area2 / 2 });
  }
};
root.traverse((o) => {
  if (o.isMesh) collect(o);
});
console.log(`triangles: ${tris.length}`);

// ---- 空间哈希：只比邻格 ----
const key = (x, y, z) =>
  `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
const grid = new Map();
tris.forEach((t, i) => {
  const k = key(t.c.x, t.c.y, t.c.z);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(i);
});

// ---- 2D 三角形重叠（投影到主导轴平面） ----
function triOverlap2D(a, b, n) {
  // 选法向绝对值最大的轴丢掉，投影到另外两轴
  const ax = Math.abs(n.x) >= Math.abs(n.y) && Math.abs(n.x) >= Math.abs(n.z) ? 0
    : Math.abs(n.y) >= Math.abs(n.z) ? 1 : 2;
  const axes = [0, 1, 2].filter((i) => i !== ax);
  const p2 = (p) => [p.getComponent(axes[0]), p.getComponent(axes[1])];
  const A = a.pts.map(p2);
  const B = b.pts.map(p2);
  // 2D 包围盒快筛
  const box = (P) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of P) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return [x0, x1, y0, y1];
  };
  const [ax0, ax1, ay0, ay1] = box(A);
  const [bx0, bx1, by0, by1] = box(B);
  if (ax1 < bx0 || bx1 < ax0 || ay1 < by0 || by1 < ay0) return 0;
  // 点在三角形内（重心坐标，含边界）
  const inTri = (p, T) => {
    const [p0, p1, p2] = T;
    const d = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1]);
    if (Math.abs(d) < 1e-12) return false;
    const a1 = ((p1[1] - p2[1]) * (p[0] - p2[0]) + (p2[0] - p1[0]) * (p[1] - p2[1])) / d;
    const a2 = ((p2[1] - p0[1]) * (p[0] - p2[0]) + (p0[0] - p2[0]) * (p[1] - p2[1])) / d;
    const a3 = 1 - a1 - a2;
    return a1 >= -1e-9 && a2 >= -1e-9 && a3 >= -1e-9;
  };
  // 边相交
  const segInt = (p1, p2, p3, p4) => {
    const d1 = (p2[0] - p1[0]) * (p3[1] - p1[1]) - (p2[1] - p1[1]) * (p3[0] - p1[0]);
    const d2 = (p2[0] - p1[0]) * (p4[1] - p1[1]) - (p2[1] - p1[1]) * (p4[0] - p1[0]);
    const d3 = (p4[0] - p3[0]) * (p1[1] - p3[1]) - (p4[1] - p3[1]) * (p1[0] - p3[0]);
    const d4 = (p4[0] - p3[0]) * (p2[1] - p3[1]) - (p4[1] - p3[1]) * (p2[0] - p3[0]);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  for (const p of A) if (inTri(p, B)) return 1;
  for (const p of B) if (inTri(p, A)) return 1;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (segInt(A[i], A[(i + 1) % 3], B[j], B[(j + 1) % 3])) return 1;
    }
  }
  return 0;
}

const shareVertex = (a, b) => {
  for (const p of a.pts) {
    for (const q of b.pts) {
      if (p.distanceToSquared(q) < 1e-12) return true;
    }
  }
  return false;
};

const isAllowlisted = (t, near) =>
  ALLOWLIST.some(
    (a) =>
      t.mesh.includes(a.mesh) &&
      Math.hypot(near[0] - a.near[0], near[1] - a.near[1], near[2] - a.near[2]) < 0.6,
  );

const violations = [];
const seen = new Set();
for (let i = 0; i < tris.length; i++) {
  const a = tris[i];
  const cx = Math.floor(a.c.x / CELL);
  const cy = Math.floor(a.c.y / CELL);
  const cz = Math.floor(a.c.z / CELL);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cell = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
        if (!cell) continue;
        for (const j of cell) {
          if (j <= i) continue;
          const b = tris[j];
          const pairKey = `${i}:${j}`;
          if (seen.has(pairKey)) continue;
          seen.add(pairKey);
          // 同向才报（反向背靠背良性）
          const dot = a.n.dot(b.n);
          if (dot < 0.99) continue;
          // 平面距
          const d = Math.abs(new THREE.Vector3().subVectors(b.c, a.c).dot(a.n));
          if (d >= SEP) continue;
          // 同一连续面的三角（共顶点）跳过
          if (shareVertex(a, b)) continue;
          // 投影重叠
          const ov = triOverlap2D(a, b, a.n);
          if (ov <= 0) continue;
          // 重叠面积近似：用较小三角面积 × 重叠示性（>1e-4 即报）
          const overlapArea = Math.min(a.area, b.area) * ov;
          if (overlapArea < OVERLAP_MIN) continue;
          const near = [a.c.x, a.c.y, a.c.z];
          if (isAllowlisted(a, near) || isAllowlisted(b, near)) continue;
          violations.push({
            meshA: a.mesh,
            meshB: b.mesh,
            dist: +d.toFixed(4),
            at: near.map((v) => +v.toFixed(2)),
            normal: [a.n.x, a.n.y, a.n.z].map((v) => +v.toFixed(2)),
          });
        }
      }
    }
  }
}

console.log(`violations (<${SEP}, same-facing, overlapping): ${violations.length}`);
// 按（mesh 对＋0.2 格位置）聚类去重：同一处闪只报一次，附最小距离与个数
const clusters = new Map();
for (const v of violations) {
  const ck = `${v.meshA}|${v.meshB}|${Math.round(v.at[0] / 0.2)}|${Math.round(v.at[1] / 0.2)}|${Math.round(v.at[2] / 0.2)}`;
  if (!clusters.has(ck)) clusters.set(ck, { ...v, count: 0, minDist: 99 });
  const c = clusters.get(ck);
  c.count++;
  if (v.dist < c.minDist) c.minDist = v.dist;
}
const list = [...clusters.values()].sort((a, b) => a.minDist - b.minDist);
console.log(`clusters (distinct spots): ${list.length}`);
for (const v of list) {
  console.log(
    `  FAIL ${v.meshA} x ${v.meshB} minDist=${v.minDist.toFixed(4)} n=${v.count} at=[${v.at}]`,
  );
}
if (violations.length > 0) {
  console.log("coplanar check FAILED");
  process.exit(1);
}
console.log("coplanar check PASSED");
