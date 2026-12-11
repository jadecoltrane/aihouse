import * as THREE from "three";
import {
  DOOR_H, FLOOR_Y, LAYOUT, RIDGE_Y, ROUND_WINDOWS, WALL_NET_H, WALL_T, WINDOWS, Z_EPS,
} from "./villaConfig";
import {
  addDessertSignboard, box, cyl, dressDoorArch, dressDoorArchInOpening, dressFlatWindow, dressLantern, dressRoundWindow, dressWindow, gableWall, splitFaceByLocalNormal, wallWithHoles,
  type Materials,
} from "./materials";

export type GroupMap = Record<string, THREE.Group>;

/** 每组：position.y = 本层完成面，子件 y 均为相对值；setView 用 scale.y 压矮。 */
function makeGroup(map: GroupMap, name: string, baseY: number, fullH: number): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.y = baseY;
  g.userData = { fullH, baseY };
  map[name] = g;
  return g;
}

const rel = (absY: number, baseY: number) => absY - baseY;

/** 单面门扇玻璃：PlaneGeometry 取代 0.03~0.04 厚盒体，消 4 层自叠闪烁；
 *  rotY=±π/2 时宽沿 z（东西向门）；默认外玻璃 renderOrder=10、不投/不受影。 */
function glassPlane(
  w: number, h: number, mat: THREE.Material,
  x: number, y: number, z: number, rotY = 0,
  order = 10, layer: "outer" | "inner" = "outer",
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  if (rotY) m.rotation.y = rotY;
  m.renderOrder = order;
  m.userData.glassLayer = layer;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/** 南北墙：shape x = 世界 x - x0，挤出沿 +z；墙中线 zc。若传 innerMat/inwardLocalZ，则室内面精确分拆为香草奶白色。 */
function nsWall(
  g: THREE.Group, x0: number, len: number, zc: number, height: number,
  mat: THREE.Material,
  holes: Parameters<typeof wallWithHoles>[4],
  innerMat?: THREE.Material,
  inwardLocalZ?: 1 | -1,
): THREE.Mesh {
  // 洞口坐标一律用世界坐标传入，此处统一换算为 shape x = 世界 x - x0（P0-1）。
  const local = holes.map((h) => ({
    ...h,
    c0: h.c0 - x0, c1: h.c1 - x0,
    circle: h.circle ? { ...h.circle, cx: h.circle.cx - x0 } : undefined,
  }));
  const m = wallWithHoles(len, height, WALL_T, mat, local);
  m.position.set(x0, 0, zc - WALL_T / 2);
  g.add(m);
  if (innerMat && inwardLocalZ) {
    const inner = splitFaceByLocalNormal(m, 0, 0, inwardLocalZ, innerMat);
    if (inner) g.add(inner);
  }
  return m;
}

/** 东西墙：shape x 沿 z 递减（旋转后），墙中线 xc，z 从 z1 到 z0。若传 innerMat/inwardLocalZ，则室内面精确分拆为香草奶白色。 */
function ewWall(
  g: THREE.Group, xc: number, z0: number, z1: number, height: number,
  mat: THREE.Material,
  holesWorld: { c: number; w: number; y0: number; y1: number; roundTop?: boolean }[],
  innerMat?: THREE.Material,
  inwardLocalZ?: 1 | -1,
): THREE.Mesh {
  const len = z1 - z0;
  const holes = holesWorld.map((h) => ({
    c0: z1 - (h.c + h.w / 2), c1: z1 - (h.c - h.w / 2),
    y0: h.y0, y1: h.y1, roundTop: h.roundTop,
  }));
  const m = wallWithHoles(len, height, WALL_T, mat, holes);
  m.rotation.y = Math.PI / 2;
  m.position.set(xc - WALL_T / 2, 0, z1);
  g.add(m);
  if (innerMat && inwardLocalZ) {
    const inner = splitFaceByLocalNormal(m, 0, 0, inwardLocalZ, innerMat);
    if (inner) g.add(inner);
  }
  return m;
}

function winHoles(
  wall: string, baseY: number,
): { c0: number; c1: number; y0: number; y1: number; roundTop: boolean }[] {
  // 全屋拱窗：A/B 窗洞一律真拱顶（洞口包围盒不变，只改顶形）；v15：D 型平顶窗走矩形洞
  return WINDOWS.filter((w) => w.wall === wall).map((w) => ({
    c0: w.center - w.width / 2, c1: w.center + w.width / 2,
    y0: rel(w.sillY, baseY), y1: rel(w.sillY + w.height, baseY),
    roundTop: !w.flatTop,
  }));
}

function winHolesEW(
  wall: string, baseY: number,
): { c: number; w: number; y0: number; y1: number; roundTop: boolean }[] {
  return WINDOWS.filter((w) => w.wall === wall).map((w) => ({
    c: w.center, w: w.width,
    y0: rel(w.sillY, baseY), y1: rel(w.sillY + w.height, baseY),
    roundTop: !w.flatTop,
  }));
}

/** 在墙组里给该墙全部窗做鲜奶油白内凹窗框＋极透清玻璃＋法式双开内框＋室内束起小窗帘＋窗台板（cy 用相对高度）。
 *  v17：1F 统一拱窗＋顶部粉白条纹波浪遮阳篷；2F 统一圆润法式方窗，全部非阳台方窗底统一配饱满奶油白木质花箱。 */
function dressWallWindows(
  g: THREE.Group, m: Materials, wall: string, baseY: number,
  facing: "n" | "s" | "e" | "w", zc: number, xc?: number,
) {
  const isF1 = baseY === FLOOR_Y.f1;
  const isF2 = baseY === FLOOR_Y.f2;
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const curtain: "cream" | "pink" = facing === "s" || facing === "e" ? "pink" : "cream";

  for (const w of WINDOWS.filter((x) => x.wall === wall)) {
    const cy = rel(w.sillY + w.height / 2, baseY);
    const sill = rel(w.sillY, baseY) > 0.15;
    const cx = alongX ? w.center : xc!;
    const cz = alongX ? zc : w.center;
    if (w.flatTop) {
      dressFlatWindow(g, m, { cx, cy, cz, w: w.width, h: w.height, facing, sill, curtain });
      // v17：2F 所有非阳台方窗底部统一配饱满奶油白木质花箱（薄荷绿枝叶＋粉白小花）
      if (isF2 && sill) {
        const fbOut = 0.215; // 箱深 0.22，背面 +0.105 离墙外皮 +0.075 精确 0.030 零共面
        flowerBox(
          g, m,
          cx + (alongX ? 0 : sign * fbOut),
          rel(w.sillY - 0.18, baseY),
          cz + (alongX ? sign * fbOut : 0),
          w.width + 0.08, 0.21, 0.22, alongX, sign,
        );
      }
    } else {
      dressWindow(g, m, {
        cx, cy, cz, w: w.width, h: w.height, facing, type: w.type,
        mullionStyle: "frenchDouble",
        curtain,
        awningTopY: isF1 ? rel(2.735, baseY) : undefined,
      });
    }
  }
}

/** 实例化竖栏：positions 为 [x, yBase, z]，栏高 h，默认围栏 0.05 方条。 */
export function balusterMesh(
  positions: [number, number, number][], h: number, mat: THREE.Material,
  thickness = 0.05, castShadow = true,
): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(thickness, h, thickness);
  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const m4 = new THREE.Matrix4();
  positions.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1] + h / 2, p[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = castShadow;
  inst.receiveShadow = true;
  return inst;
}

/** v17 法式圆润细圆柱竖栏：替代单薄铁丝感方条，用于 2F 阳台护栏。 */
function roundBalusterMesh(
  positions: [number, number, number][], h: number, mat: THREE.Material,
  radius = 0.016,
): THREE.InstancedMesh {
  const geo = new THREE.CylinderGeometry(radius, radius, h, 8);
  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const m4 = new THREE.Matrix4();
  positions.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1] + h / 2, p[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = false;
  inst.receiveShadow = true;
  return inst;
}

/** 西南花房弧裁剪楼板轮廓：Shape 坐标 (x, -z)，rotation.x=-PI/2 后 z_world=-y_shape。
 *  excludeTerrace=true（仅 2F）：露台片（x -3.6~-1.2、z 0.4~2.9）另挤一片，
 *  此处沿 x=-1.2 / z=0.4 走直线共边，不再走弧；两片共边不重叠、顶面同高。
 *  inset>0（仅 slab_2f）：外缘从墙中线内收至墙内皮（±3.525/±2.825），消外墙顶×楼板顶共面。 */
function arcCutSlabShape(hole?: { x0: number; x1: number; z0: number; z1: number }, excludeTerrace = false, inset = 0): THREE.Shape {
  const s = new THREE.Shape();
  const x0 = -3.6 + inset, x1 = 3.6 - inset, yN = 2.9 - inset, yS = -(2.9 - inset);
  s.moveTo(x0, yN);
  s.lineTo(x1, yN);
  s.lineTo(x1, yS);
  s.lineTo(-1.2, yS);
  if (excludeTerrace) {
    s.lineTo(-1.2, -0.4);
    s.lineTo(x0, -0.4);
  } else {
    s.absarc(-1.2, -0.5, 2.4, -Math.PI / 2, -Math.PI, true);
  }
  s.lineTo(x0, yN);
  if (hole) {
    const p = new THREE.Path();
    p.moveTo(hole.x0, -hole.z0);
    p.lineTo(hole.x1, -hole.z0);
    p.lineTo(hole.x1, -hole.z1);
    p.lineTo(hole.x0, -hole.z1);
    p.closePath();
    s.holes.push(p);
  }
  return s;
}

/** 2F 露台片形状（Shape 坐标 (x, -z)）：x -3.6~-1.2、z 0.4~2.9，
 *  西南角沿花房弧 R=2.4 裁剪；与室内片共边（x=-1.2、z=0.4）不重叠，
 *  同厚 0.12、同顶面 y=3.00，只换面层材质。 */
function terraceSlabShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-3.6, -0.4);
  s.lineTo(-1.2, -0.4);
  s.lineTo(-1.2, -2.9);
  s.absarc(-1.2, -0.5, 2.4, -Math.PI / 2, -Math.PI, true);
  s.lineTo(-3.6, -0.4);
  s.closePath();
  return s;
}

function arcCutSlabMesh(shape: THREE.Shape, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }), mat,
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 3F 山墙五边形：左右延至东西膝墙外皮（x=0.075~3.675，侧高 0.625 严密落入主屋顶坡面，消 3F 四角缺口）。 */
function pentagonGable(
  mat: THREE.Material,
  hole?: { rect?: { c0: number; c1: number; y0: number; y1: number; roundTop?: boolean }; circle?: { cx: number; cy: number; r: number } },
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0.075, 0);
  shape.lineTo(3.675, 0);
  shape.lineTo(3.675, 0.625);
  shape.lineTo(1.875, 2.43);
  shape.lineTo(0.075, 0.625);
  shape.closePath();
  if (hole?.rect) {
    const r = hole.rect;
    const p = new THREE.Path();
    if (r.roundTop) {
      const rad = (r.c1 - r.c0) / 2;
      const cy = r.y1 - rad;
      p.moveTo(r.c0, r.y0);
      p.lineTo(r.c0, cy);
      p.absarc((r.c0 + r.c1) / 2, cy, rad, Math.PI, 0, true);
      p.lineTo(r.c1, r.y0);
      p.closePath();
    } else {
      p.moveTo(r.c0, r.y0);
      p.lineTo(r.c1, r.y0);
      p.lineTo(r.c1, r.y1);
      p.lineTo(r.c0, r.y1);
      p.closePath();
    }
    shape.holes.push(p);
  }
  if (hole?.circle) {
    const c = hole.circle;
    const p = new THREE.Path();
    p.absarc(c.cx, c.cy, c.r, 0, Math.PI * 2, true);
    shape.holes.push(p);
  }
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: WALL_T, bevelEnabled: false }), mat,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 爬藤粉蔷薇：低面藤条＋实例化花簇＋深灰绿叶（v12 统一叶色 #7d966b），
 * 挂在所爬的墙/露台组下，随墙隐藏。西棚玫瑰藤由 courtyard.ts 另挂在棚柱上。 */
export function roseVine(
  g: THREE.Group, m: Materials,
  vine: [number, number, number, number][],
  flowers: [number, number, number][],
): void {
  for (const [x, y, z, len] of vine) g.add(cyl(0.018, 0.018, len, m.wood, x, y, z, 6));
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), m.shutterPink, flowers.length);
  const m4 = new THREE.Matrix4();
  flowers.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1], p[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = false;
  g.add(inst);
  // 深灰绿叶：每朵花旁一枚小叶，位置按序微偏
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), m.leaf, flowers.length);
  flowers.forEach((p, i) => {
    const s = i % 2 ? 1 : -1;
    m4.makeTranslation(p[0] + 0.07 * s, p[1] - 0.05, p[2] + 0.04 * s);
    leaves.setMatrixAt(i, m4);
  });
  leaves.castShadow = false;
  g.add(leaves);
}

/** v17 饱满奶油白色木质花箱：厚实鲜奶油白箱体＋顶沿加厚框边＋双木托架＋蓬松薄荷绿枝叶＋少量粉白小花。 */
function flowerBox(
  g: THREE.Group, m: Materials,
  cx: number, cy: number, cz: number,
  len: number, h: number, depth: number, alongX: boolean, sign: 1 | -1,
): void {
  const rimH = 0.036;
  const bodyH = h - rimH;
  // 1. 厚实鲜奶油白木质箱体（y: cy-h/2 ~ cy+h/2-rimH）
  g.add(box(
    alongX ? len : depth, bodyH, alongX ? depth : len,
    m.windowTrim, cx, cy - rimH / 2, cz, false,
  ));
  // 2. 顶部外扩木质框沿（与箱体顶面严格衔接不重叠，增厚木质层次）
  g.add(box(
    alongX ? len + 0.045 : depth + 0.036, rimH, alongX ? depth + 0.036 : len + 0.045,
    m.windowTrim, cx, cy + h / 2 - rimH / 2, cz, false,
  ));
  // 3. 底部一对奶油白木质托架（背离墙外皮 ≥0.030 零共面）
  for (const s of [-1, 1] as const) {
    const off = s * Math.max(0.18, len / 2 - 0.16);
    const bx = alongX ? cx + off : cx - sign * 0.04;
    const bz = alongX ? cz - sign * 0.04 : cz + off;
    g.add(box(
      alongX ? 0.055 : 0.14, 0.085, alongX ? 0.14 : 0.055,
      m.windowTrim, bx, cy - h / 2 - 0.0425, bz, false,
    ));
  }
  // 4. 顶沿深色培养土（抬高 0.01 防共面）
  g.add(box(
    alongX ? len - 0.05 : depth - 0.05, 0.02, alongX ? depth - 0.05 : len - 0.05,
    m.walnut, cx, cy + h / 2 + 0.01, cz, false,
  ));
  // 5. 蓬松薄荷绿枝叶丛（双排高低错落舒展，营造丰盈娃娃屋质感）
  const leafCols = Math.max(5, Math.round(len / 0.18));
  const leafPts: [number, number, number, number, number][] = [];
  for (let i = 0; i < leafCols; i++) {
    const k = leafCols === 1 ? 0 : (i / (leafCols - 1) - 0.5) * (len - 0.14);
    const lift = i % 2 === 0 ? 0.068 : 0.048;
    leafPts.push([k, lift, 0.025 * sign, 1.18, 0.82]);
    if (i < leafCols - 1) {
      const k2 = k + ((len - 0.14) / (leafCols - 1)) * 0.5;
      leafPts.push([k2, 0.052, -0.028 * sign, 1.05, 0.76]);
    }
  }
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.086, 7, 5), m.mintLeaf, leafPts.length);
  const m4 = new THREE.Matrix4();
  leafPts.forEach(([k, dy, dOut, sAlong, sY], i) => {
    m4.makeScale(alongX ? sAlong : 0.92, sY, alongX ? 0.92 : sAlong);
    if (alongX) m4.setPosition(cx + k, cy + h / 2 + dy, cz + dOut);
    else m4.setPosition(cx + dOut, cy + h / 2 + dy, cz + k);
    leaves.setMatrixAt(i, m4);
  });
  leaves.castShadow = false;
  g.add(leaves);
  // 6. 少量粉白小花自然嵌于薄荷绿枝叶中（柔粉＋鲜奶油白交替，彻底告别窗台碎红点）
  const bloomN = Math.max(4, Math.min(6, Math.round(len / 0.24)));
  const pinkPts: [number, number, number][] = [];
  const whitePts: [number, number, number][] = [];
  for (let i = 0; i < bloomN; i++) {
    const k = bloomN === 1 ? 0 : (i / (bloomN - 1) - 0.5) * (len - 0.22);
    const outOff = (i % 2 === 0 ? 0.038 : -0.012) * sign;
    const yOff = i % 2 === 0 ? 0.102 : 0.092;
    const pt: [number, number, number] = [
      alongX ? cx + k : cx + outOff,
      cy + h / 2 + yOff,
      alongX ? cz + outOff : cz + k,
    ];
    if (i % 2 === 0) pinkPts.push(pt);
    else whitePts.push(pt);
  }
  const addBlooms = (pts: [number, number, number][], mat: THREE.Material) => {
    if (!pts.length) return;
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.044, 6, 5), mat, pts.length);
    pts.forEach((p, i) => {
      m4.makeTranslation(p[0], p[1], p[2]);
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = false;
    g.add(inst);
  };
  addBlooms(pinkPts, m.shutterPink);
  addBlooms(whitePts, m.windowTrim);
}

/** 山墙斜边白圆珠：沿五边形两斜边（0.15,0.70)→(1.875,2.43)→(3.60,0.70）
 *  等距排小球，z 为所在山墙外侧（相对组基面 f3 的 y）。 */
function gableBeads(g: THREE.Group, m: Materials, z: number): void {
  const pts: [number, number, number][] = [];
  for (const [x0, x1] of [[0.15, 1.875], [1.875, 3.6]] as const) {
    const y0 = x0 === 0.15 ? 0.7 : 2.43;
    const y1 = x1 === 1.875 ? 2.43 : 0.7;
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.3));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + 0.03, z]);
    }
  }
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), m.trim, pts.length);
  const m4 = new THREE.Matrix4();
  pts.forEach((pt, i) => {
    m4.makeTranslation(pt[0], pt[1], pt[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = false;
  g.add(inst);
}

export function buildShell(m: Materials): GroupMap {
  const G: GroupMap = {};
  const H = 2.55; // 外墙通高至上层完成面（勘误 B4，废止 2.4）
  const f1 = FLOOR_Y.f1, f2 = FLOOR_Y.f2, f3 = FLOOR_Y.f3;

  /* ---------- 1F 楼板（slab_1f）：主楼＋茶室段 ---------- */
  {
    const g = makeGroup(G, "slab_1f", f1 - 0.12, 0.12);
    // 主楼板按西南花房弧 R=2.4 裁剪（圆心 (-1.2,0.5)），不再挑出弧外
    g.add(arcCutSlabMesh(arcCutSlabShape(), m.floor));
    g.add(box(3.6, 0.12, 2.25, m.floor, 1.8, 0.06, -4.025)); // 茶室楼板（v13 镜像东移）
    // 楼板边带（奶油白）：南沿只到弧端 x=-1.20
    // P1-3：边带 z 2.90→2.93（z 2.90~2.96），完全位于主板 z≤2.90 外侧，消 y=0.45 共面
    g.add(box(4.8, 0.12, 0.06, m.trim, 1.2, 0.06, 2.93));
  }

  /* ---------- 2F 楼板（slab_2f）：电梯新洞口，旧洞口实板回填 ---------- */
  {
    const g = makeGroup(G, "slab_2f", f2 - 0.12, 0.12);
    // 主楼板按西南花房弧 R=2.4 裁剪＋电梯洞口 x 0.43~1.37 × z -2.62~-1.33（旧洞口实板回填）；
    // P1-3：室内片外缘内收 0.075 至墙内皮（±3.525/±2.825），电梯洞口四边各外扩 0.02（电梯井道零改动）；
    // 露台片另挤一片（m.terraceFloor）：与室内片同厚同高、共边不重叠，面层换浅奶油大方砖
    g.add(arcCutSlabMesh(arcCutSlabShape({ x0: 0.43, x1: 1.37, z0: -2.62, z1: -1.33 }, true, 0.075), m.floor));
    g.add(arcCutSlabMesh(terraceSlabShape(), m.terraceFloor));
    // 2F 腰线：沿楼板外皮一圈 0.06H 微凸奶油白水平腰线 y=3.00，西南沿弧收口；
    // v12 拉出墙皮（中心 x=±3.695 / z=±2.995，精确外凸 0.05）；v13 北段东止 x=0.00，
    // 不在茶室玻璃顶下向室内多凸一条 0.05H 边条
    g.add(box(4.92, 0.06, 0.06, m.trim, 1.23, 0.12, 2.995));
    g.add(box(3.725, 0.06, 0.06, m.trim, -1.8625, 0.12, -2.995));
    g.add(box(0.06, 0.06, 5.8, m.trim, 3.695, 0.12, 0));
    g.add(box(0.06, 0.06, 3.4, m.trim, -3.695, 0.12, -1.2));
    // P1-3：2F 卧室 A 南法式门洞（x 1.85~2.85）内加高 0.02 奶油石门槛压条（y 3.00~3.02），
    // 盖住内收后门洞下 1F 南墙顶（组基面 2.88，相对 y 0.13）
    g.add(box(1.0, 0.02, 0.15, m.stoneCap, 2.35, 0.13, 2.9, false));
    // 东南小阳台半圆板 r=0.80（南向半圆 x 1.55~3.15，z 2.90~3.70），面层同露台大方砖；
    // 整块下沉 0.02（顶面 3.00→2.98），脱离 1F 墙顶/2F 墙底 y=3.00
    // 三面共面闪烁
    const se = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.12, 16, 1, false, -Math.PI / 2, Math.PI), m.terraceFloor);
    se.position.set(2.35, 0.04, 2.9);
    se.castShadow = true; se.receiveShadow = true;
    g.add(se);
    // 东南小阳台 0.72H 半圆法式护栏（v17：加粗圆润扶手＋法式顶带装饰圈＋纤细圆柱竖栏，告别单薄铁丝感且通透不挡小人）
    const sePos: [number, number, number][] = [];
    const seBeads: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      sePos.push([2.35 + 0.78 * Math.sin(a), 0.14, 2.9 + 0.78 * Math.cos(a)]);
      if (i < 8) {
        const am = -Math.PI / 2 + ((i + 0.5) / 8) * Math.PI;
        seBeads.push([2.35 + 0.78 * Math.sin(am), 0.785, 2.9 + 0.78 * Math.cos(am)]);
      }
    }
    g.add(roundBalusterMesh(sePos, 0.7, m.windowTrim, 0.016));
    // 两端贴墙微粗端柱
    for (const x of [1.57, 3.13]) {
      const post = cyl(0.028, 0.028, 0.74, m.windowTrim, x, 0.5, 2.9, 10);
      post.castShadow = false;
      g.add(post);
    }
    // 加粗圆润顶扶手＋法式上装饰细栏＋底栏
    const seRail = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.038, 10, 28, Math.PI), m.windowTrim);
    seRail.rotation.x = Math.PI / 2;
    seRail.position.set(2.35, 0.84, 2.9);
    seRail.castShadow = false;
    g.add(seRail);
    const seFrieze = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.016, 8, 24, Math.PI), m.windowTrim);
    seFrieze.rotation.x = Math.PI / 2;
    seFrieze.position.set(2.35, 0.73, 2.9);
    seFrieze.castShadow = false;
    g.add(seFrieze);
    const seBotRail = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.022, 8, 24, Math.PI), m.windowTrim);
    seBotRail.rotation.x = Math.PI / 2;
    seBotRail.position.set(2.35, 0.15, 2.9);
    seBotRail.castShadow = false;
    g.add(seBotRail);
    {
      const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 7, 5), m.windowTrim, seBeads.length);
      const m4 = new THREE.Matrix4();
      seBeads.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); beads.setMatrixAt(i, m4); });
      beads.castShadow = false;
      g.add(beads);
    }
    // 底部弧形托架（底标高 y=2.80，高于 1F 餐厅南窗顶 2.62）
    const seBracket = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.036, 8, 24, Math.PI), m.windowTrim);
    seBracket.rotation.x = Math.PI / 2;
    seBracket.position.set(2.35, -0.08, 2.9);
    seBracket.castShadow = false;
    g.add(seBracket);
    for (const x of [1.57, 3.13]) g.add(box(0.05, 0.12, 0.05, m.windowTrim, x, -0.06, 2.9, false));
    // 2F 西南 1/4 圆弧露台法式护栏（v17：平滑加粗圆润顶扶手＋法式上装饰带＋圆柱细竖栏，保持镂空通透）
    const arcPos: [number, number, number][] = [];
    const arcBeads: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI / 2 + (i / 10) * (Math.PI / 2);
      arcPos.push([-1.2 + 2.4 * Math.cos(a), 0.14, 0.5 + 2.4 * Math.sin(a)]);
      if (i < 10) {
        const am = Math.PI / 2 + ((i + 0.5) / 10) * (Math.PI / 2);
        arcBeads.push([-1.2 + 2.4 * Math.cos(am), 0.79, 0.5 + 2.4 * Math.sin(am)]);
      }
    }
    arcPos.push([-3.6, 0.14, 0.45]);
    g.add(roundBalusterMesh(arcPos, 0.71, m.windowTrim, 0.017));
    // 两端圆润端柱＋小球柱头
    for (const [px, pz] of [[-1.2, 2.9], [-3.6, 0.5]] as const) {
      const post = cyl(0.032, 0.032, 0.76, m.windowTrim, px, 0.5, pz, 10);
      post.castShadow = false;
      g.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), m.windowTrim);
      cap.position.set(px, 0.9, pz);
      cap.castShadow = false;
      g.add(cap);
    }
    // 平滑圆润 1/4 圆弧顶扶手＋法式装饰细横栏＋底栏（rotation (π/2, -π/2, 0) 精确覆盖西南象限）
    const arcTop = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.04, 10, 28, Math.PI / 2), m.windowTrim);
    arcTop.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
    arcTop.position.set(-1.2, 0.85, 0.5);
    arcTop.castShadow = false;
    g.add(arcTop);
    const arcFrieze = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.016, 8, 24, Math.PI / 2), m.windowTrim);
    arcFrieze.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
    arcFrieze.position.set(-1.2, 0.73, 0.5);
    arcFrieze.castShadow = false;
    g.add(arcFrieze);
    const arcBot = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.022, 8, 24, Math.PI / 2), m.windowTrim);
    arcBot.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
    arcBot.position.set(-1.2, 0.15, 0.5);
    arcBot.castShadow = false;
    g.add(arcBot);
    {
      const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 7, 5), m.windowTrim, arcBeads.length);
      const m4 = new THREE.Matrix4();
      arcBeads.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); beads.setMatrixAt(i, m4); });
      beads.castShadow = false;
      g.add(beads);
    }
    // 西端 0.08H 短直扶手接墙（止于 z=0.48，与角柱圆柱 (-3.6,0.5) 零共面）
    g.add(box(0.056, 0.06, 0.08, m.windowTrim, -3.6, 0.85, 0.44, false));
    g.add(box(0.036, 0.036, 0.08, m.windowTrim, -3.6, 0.15, 0.44, false));
    // 爬藤粉蔷薇（2F 露台栏杆处）
    {
      const vine: [number, number, number, number][] = [];
      const flowers: [number, number, number][] = [];
      for (let i = 0; i < 5; i++) {
        const a = Math.PI / 2 + (i / 4) * (Math.PI / 2);
        const x = -1.2 + 2.42 * Math.cos(a), z = 0.5 + 2.42 * Math.sin(a);
        vine.push([x, 0.5, z, 0.7]);
        flowers.push([x, 0.78, z]);
      }
      roseVine(g, m, vine, flowers);
    }
  }

  /* ---------- 3F 楼板（slab_3f）：仅东块 ---------- */
  {
    const g = makeGroup(G, "slab_3f", f3 - 0.12, 0.12);
    // P1-3：四块板外缘内收至墙内皮（x ±3.525、z ±2.825，3F 西缘收至 0.225），
    // 电梯洞口四边各外扩 0.02（x 0.43~1.37、z -2.62~-1.33，电梯井道零改动）
    g.add(box(0.205, 0.12, 5.65, m.floor, 0.3275, 0.06, 0)); // 西条 x 0.225~0.43
    g.add(box(2.155, 0.12, 5.65, m.floor, 2.4475, 0.06, 0)); // 东块 x 1.37~3.525
    g.add(box(0.94, 0.12, 0.205, m.floor, 0.9, 0.06, -2.7225)); // 北段 z -2.825~-2.62
    g.add(box(0.94, 0.12, 4.155, m.floor, 0.9, 0.06, 0.7475)); // 南段 z -1.33~+2.825
  }

  /* ---------- 1F 北墙：按 x=0.3 拆东/西两段（P1-R2）——
     v16：西段 x -3.6~0.3 真开两扇厨房 1F 大拱窗（w1f_n_kitchen1/2，替代原两处实心浮雕假窗，上下对齐 2F 北西两窗）；
     东段 x 0.3~3.6 开餐厅→茶室门 d_tea_dining；客厅大景只藏东段，西段满高保留 ---------- */
  {
    const g = makeGroup(G, "wall_1f_n_w", f1, H);
    nsWall(g, -3.6, 3.9, -2.9, H, m.wall, winHoles("n1w", f1), m.wallInner, 1);
    dressWallWindows(g, m, "n1w", f1, "n", -2.9);
    // 暖光复古壁灯 ×2：分列两窗外侧（x=-3.15 / -0.10，中心 y=2.05），避让新窗套
    for (const x of [-3.15, -0.1]) dressLantern(g, m, x, rel(2.05, f1), -2.975, "n");
  }
  {
    const g = makeGroup(G, "wall_1f_n_e", f1, H);
    // v13：餐厅北窗拆除，改开茶室门 d_tea_dining（x +1.50~+2.50，双开玻璃门向茶室内开）
    nsWall(g, 0.3, 3.3, -2.9, H, m.wall, [
      ...winHoles("n1", f1),
      { c0: 1.5, c1: 2.5, y0: 0, y1: DOOR_H },
    ], m.wallInner, 1);
    dressWallWindows(g, m, "n1", f1, "n", -2.9);
    for (const s of [-1, 1]) {
      // P1-4：茶室门玻璃改单面 Plane（原 0.04 厚盒体 4 层自叠），内玻璃 renderOrder=11
      g.add(glassPlane(0.48, DOOR_H, m.glassInner, 2.0 + s * 0.25, DOOR_H / 2, -2.9, 0, 11, "inner"));
      g.add(box(0.48, 0.06, 0.05, m.trim, 2.0 + s * 0.25, DOOR_H - 0.03, -2.9));
    }
  }

  /* ---------- 1F 南墙（x -1.2~3.6，西南为花房弧区） ---------- */
  {
    const g = makeGroup(G, "wall_1f_s", f1, H);
    const holes = [
      ...winHoles("s1", f1),
      { c0: 0.025, c1: 1.075, y0: 0, y1: DOOR_H + 0.44, roundTop: true }, // 主门：真拱顶（与亮子同弧，顶 2.29）
    ];
    nsWall(g, -1.2, 4.8, 2.9, H, m.wall, holes, m.wallInner, -1);
    dressWallWindows(g, m, "s1", f1, "s", 2.9);
    // 主门：奶油玫瑰粉双开＋上半玻璃框扇＋中缝立梃＋黄铜门把
    // 门洞 x 0.025~1.075、局部 y 0~1.84（世界 y 0.45~2.29，顶贴亮子金横档底 y=1.84），
    // 左右门扇各含下半门板＋上半内外竖挺＋顶横档＋中缝立梃，严密封合主门上下透光缝且各片零同向共面重叠。
    const doorTopY = DOOR_H - 0.01; // 1.84，背靠背贴合亮子金横档底面（local y=1.84 / world y=2.29）
    const doorMidY = DOOR_H * 0.55; // 1.0175
    const doorGlassTopY = 1.76; // 顶横档 local y 1.76~1.84（world y 2.21~2.29）
    const doorRailTopY = doorMidY + 0.03; // 玻璃下横档 local y 1.0175~1.0475
    // 中缝立梃（盖缝条）：x 0.537~0.563（宽 0.026 ≥ 0.025，居中 x=0.55），全高 0~1.84，与两扇门板零 XY 重叠
    const astragal = box(0.026, doorTopY, 0.05, m.trim, 0.55, doorTopY / 2, 2.9, false);
    g.add(astragal);
    for (const s of [-1, 1]) {
      const px = 0.55 + s * 0.26;
      const leafCx = 0.55 + s * 0.27; // 左 0.023~0.537 / 右 0.563~1.077（宽 0.514，两端嵌墙洞边 0.002 零缝零共面）
      const leafW = 0.514;
      // 下半奶油玫瑰粉门板（local y 0~1.0175，z 2.875~2.925）
      g.add(box(leafW, doorMidY, 0.05, m.pinkDoor, leafCx, doorMidY / 2, 2.9));
      // 上半门扇边框：外竖挺（宽 0.047）＋内竖挺（宽 0.027）＋顶横档（高 0.08，封严 local y 1.76~1.84 / world y 2.21~2.29）
      const upperH = doorGlassTopY - doorMidY;
      const upperCy = (doorMidY + doorGlassTopY) / 2;
      g.add(box(0.047, upperH, 0.05, m.pinkDoor, 0.55 + s * 0.5035, upperCy, 2.9, false));
      g.add(box(0.027, upperH, 0.05, m.pinkDoor, 0.55 + s * 0.0265, upperCy, 2.9, false));
      g.add(box(leafW, doorTopY - doorGlassTopY, 0.05, m.pinkDoor, leafCx, (doorGlassTopY + doorTopY) / 2, 2.9, false));
      // 中部奶油白压条（local y 1.0175~1.0475，厚 0.05 与门扇齐平，离玻璃 z=2.90 双向各 0.025）
      g.add(box(0.44, 0.03, 0.05, m.trim, px, (doorMidY + doorRailTopY) / 2, 2.9, false));
      // P1-4：主门上半玻璃改单面 Plane（外玻璃 renderOrder=10），四边微嵌框槽 0.002 零边界漏缝
      const glassH = doorGlassTopY - doorRailTopY + 0.004;
      g.add(glassPlane(0.444, glassH, m.glass, px, (doorRailTopY + doorGlassTopY) / 2, 2.9));
      // 下半嵌板压线：竖挺 ×2＋横档 ×2，贴叶面外 0.005（叶面 2.925，压线 2.93~2.95），不共面
      for (const dx of [-0.17, 0.17]) {
        const stile = box(0.03, 0.8, 0.02, m.trim, px + dx, DOOR_H * 0.275, 2.94);
        stile.castShadow = false;
        g.add(stile);
      }
      for (const dy of [0.11, 0.91]) {
        const rail = box(0.37, 0.03, 0.02, m.trim, px, dy, 2.94);
        rail.castShadow = false;
        g.add(rail);
      }
    }
    // 主门双黄铜门把：中缝对称（M5）；P1-5：门把关投影；加大加深（r 0.03→0.045，高 0.05→0.08，z 2.94→2.95）
    const handleM1 = cyl(0.045, 0.045, 0.08, m.gold, 0.78, 0.95, 2.95, 8);
    handleM1.castShadow = false;
    g.add(handleM1);
    const handleM2 = cyl(0.045, 0.045, 0.08, m.gold, 0.32, 0.95, 2.95, 8);
    handleM2.castShadow = false;
    g.add(handleM2);
    // 主门拱形亮子（真洞口版）：玻璃进洞口中线，金框拉出墙外皮 0.025，两侧壁灯同旧做法
    dressDoorArchInOpening(g, m, { cx: 0.55, cy: DOOR_H + 0.23, cz: 2.9, w: 1.05, h: 0.42, facing: "s" });
    // 爬藤粉蔷薇（南门廊处，沿主门东侧墙面）
    roseVine(g, m, [[1.35, 1.1, 2.99, 2.2]], [
      [1.28, 0.7, 3.0], [1.42, 1.0, 3.0], [1.3, 1.4, 3.0],
      [1.45, 1.8, 3.0], [1.32, 2.1, 3.0], [1.2, 1.15, 3.0],
    ]);
  }

  /* ---------- 1F 东墙 ---------- */
  {
    const g = makeGroup(G, "wall_1f_e", f1, H);
    ewWall(g, 3.6, -2.9, 2.9, H, m.wall, winHolesEW("e1", f1), m.wallInner, -1);
    dressWallWindows(g, m, "e1", f1, "e", 0, 3.6);
    // 餐厅东室内暖光壁灯（墙面 x=3.525，朝西向室内）
    dressLantern(g, m, 3.525, rel(2.05, f1), -2.4, "w");
  }

  /* ---------- 1F 西墙（z -2.9~0.5）＋厨房侧门 ---------- */
  {
    const g = makeGroup(G, "wall_1f_w", f1, H);
    // v12：厨房侧门 d_kitchen_side（原地法式化）；
    // v14：厨房西窗 w1f_w_kitchen 已删，西墙 1F 只留侧门＋实心墙
    // P0-2：1F 西墙高 H→2.525（顶 2.975），藏于 2F 西腰线 y 2.97~3.03 内，脱离露台面 y=3.00 共面
    ewWall(g, -3.6, -2.9, 0.5, 2.525, m.wall, [
      ...winHolesEW("w1", f1),
      { c: -0.5, w: 0.9, y0: 0, y1: DOOR_H },
    ], m.wallInner, 1);
    // 侧门原地法式化（v12）：外凸奶油门套 #fbf8f2＋石门槛＋上 58% 格栅玻璃／
    // 下 42% 线脚门板＋北侧金把＋扁平门楣＋门顶壁灯（无拱形亮子，净空不够）
    // 门套：两竖挺（z -1.02~-0.95 / -0.05~+0.02）＋顶横档，外凸至 x=-3.735
    for (const z of [-0.985, -0.015]) g.add(box(0.06, 1.92, 0.07, m.fence, -3.705, 0.96, z));
    g.add(box(0.06, 0.07, 1.04, m.fence, -3.705, 1.885, -0.5));
    // 石门槛 #dcd1c1：0.96×0.06，外凸 0.04 至 x=-3.715，绝对 y 0.45~0.51
    g.add(box(0.04, 0.06, 0.96, m.stone, -3.695, 0.03, -0.5));
    // 门扇框：两侧竖挺＋顶横档（rel 1.79~1.85）＋中横档（rel 0.78~0.84）
    for (const z of [-0.925, -0.075]) g.add(box(0.04, DOOR_H, 0.05, m.trim, -3.6, DOOR_H / 2, z));
    g.add(box(0.04, 0.06, 0.86, m.trim, -3.6, 1.82, -0.5));
    g.add(box(0.04, 0.06, 0.86, m.trim, -3.6, 0.81, -0.5));
    // 上 58% 透明玻璃＋2×3 法式六格栅（净 0.74×0.95，rel y 0.84~1.79）
    // P1-4：侧门上玻璃改单面 Plane（原 0.03 厚盒体），外玻璃 renderOrder=10
    g.add(glassPlane(0.74, 0.95, m.glass, -3.6, 1.315, -0.5, Math.PI / 2));
    g.add(box(0.03, 0.95, 0.03, m.trim, -3.62, 1.315, -0.5)); // 格栅竖棂
    for (const y of [1.157, 1.473]) g.add(box(0.03, 0.03, 0.74, m.trim, -3.62, y, -0.5)); // 格栅横棂
    // 下 42% 立体线脚门板：内芯＋奶油回字线脚（rel y 0.02~0.78）
    g.add(box(0.03, 0.7, 0.76, m.stone, -3.6, 0.4, -0.5));
    for (const y of [0.06, 0.74]) g.add(box(0.02, 0.04, 0.8, m.fence, -3.615, y, -0.5));
    for (const z of [-0.89, -0.11]) g.add(box(0.02, 0.72, 0.04, m.fence, -3.615, 0.4, z));
    // 北侧浅香槟金门把（z=-0.85，rel y=0.92）；P1-5：门把关投影
    g.add(box(0.03, 0.14, 0.03, m.gold, -3.64, 0.92, -0.85, false));
    // 扁平奶油门楣（rel y 1.92~1.98）＋门顶暖光壁灯（中心 y=2.50，总高 ≤0.14）
    g.add(box(0.06, 0.06, 1.04, m.fence, -3.705, 1.95, -0.5));
    // 门顶壁灯：简模灯笼罩＋暖光晕（v15 方案 A，墙面 x=-3.675，朝西）
    dressLantern(g, m, -3.675, 2.05, -0.5, "w");
    // v16：撤下北段假窗尺寸浮雕，保持干净实墙面（避让室内冰箱与西棚玫瑰藤）
    // 西墙玫瑰藤已随 v12 移至西棚中柱 -1.25／南柱 +0.35／北柱 -2.85＋顶西梁（见 courtyard.ts），墙面不再挂藤
  }

  /* ---------- 1F 花房（wall_1f_sunroom）：弧玻璃＋5 弧柱＋北界隔断 ---------- */
  {
    const g = makeGroup(G, "wall_1f_sunroom", f1, H);
    const { cx, cz, rGlass, rColumn } = LAYOUT.sunroom;
    // 弧玻璃 R=2.38（圆心/高度不动）：与 2F 露台弧板侧面 R=2.40 错开
    // 0.02，消半圆弧台子 z-fighting 闪烁
    const glassArc = new THREE.Mesh(
      new THREE.CylinderGeometry(rGlass - 0.02, rGlass - 0.02, H, 24, 1, true, Math.PI * 1.5, Math.PI / 2),
      m.glass,
    );
    glassArc.position.set(cx, H / 2, cz);
    glassArc.renderOrder = 10;
    g.add(glassArc);
    // 弧外沿 5 根白细圆柱 R=2.47、径 0.14H
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i / 4) * (Math.PI / 2);
      g.add(cyl(0.07, 0.07, H, m.trim, cx + rColumn * Math.cos(a), H / 2, cz + rColumn * Math.sin(a), 10));
    }
    // 低植带环扇 R 2.62~2.90：落地（y=0 为底、高 0.25H），圆弧严格位于圆心 (-1.2,0.5) 西南象限
    const bedShape = new THREE.Shape();
    bedShape.moveTo(cx, -cz - 2.9);
    bedShape.absarc(cx, -cz, 2.9, -Math.PI / 2, -Math.PI, true);
    bedShape.absarc(cx, -cz, 2.62, -Math.PI, -Math.PI / 2, false);
    bedShape.closePath();
    const bed = new THREE.Mesh(
      new THREE.ExtrudeGeometry(bedShape, { depth: 0.25, bevelEnabled: false }), m.stone,
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = -0.45; // 组基面 f1=0.45，落到绝对 y=0
    g.add(bed);
    // 花房北界 z=0.50（勘误 S2）：满铺 x -3.60~-1.20，0.45H 护墙裙＋细格栅透明玻璃隔断，仅东口通行
    g.add(box(2.4, 0.45, 0.12, m.trim, -2.4, 0.225, 0.5));
    const part = new THREE.Mesh(new THREE.PlaneGeometry(2.4, H - 0.45), m.glassInner);
    part.position.set(-2.4, 0.45 + (H - 0.45) / 2, 0.52); // 黄标闪烁修：玻璃面从 z=0.50 移出，与 1F 西墙南端面（z=0.50）脱开共面
    part.renderOrder = 11;
    g.add(part);
    for (let i = 0; i < 6; i++) {
      g.add(box(0.03, H - 0.45, 0.03, m.trim, -3.45 + i * 0.45, 0.45 + (H - 0.45) / 2, 0.5));
    }
    // P0-2：花房北界顶梁下沉至 H-0.145（顶 2.88，紧贴 slab_2f 底面），
    // 彻底脱离 2F 露台瓷砖顶面 y=3.00（原顶 3.00 与露台面 2.40×0.095 整条精确共面，已核实）
    g.add(box(2.4, 0.05, 0.14, m.trim, -2.4, H - 0.145, 0.5));
  }

  /* ---------- 1F 茶室：北/西玻璃墙＋护墙裙（玻璃与护墙裙分独立组） ----------
     v13 镜像东移：实心东墙（x=+3.60）＋西墙护墙裙＋
     落地玻璃（x=0.00）＋北墙双段玻璃与北门（x=+1.80）；
     v14：东墙 B 窗 w1f_tea_e 已删，东墙成完整实心奶油墙。 */
  {
    const g = makeGroup(G, "wall_1f_tea", f1, H);
    const gGlass = makeGroup(G, "wall_1f_tea_glass", f1, H);
    const gWain = makeGroup(G, "wall_1f_tea_wainscot", f1, H);
    // 北墙：护墙裙两段＋落地玻璃＋双开玻璃门（x +1.80 居中，宽 1.0）
    gWain.add(box(1.3, 0.45, 0.12, m.trim, 0.65, 0.225, -5.15));
    gWain.add(box(1.3, 0.45, 0.12, m.trim, 2.95, 0.225, -5.15));
    const nGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, H - 0.45), m.glass);
    nGlass.position.set(0.65, 0.45 + (H - 0.45) / 2, -5.15);
    nGlass.renderOrder = 10;
    gGlass.add(nGlass);
    // P1-4：茶室北玻璃 nGlass2 宽 1.30→1.22、中心 x 2.95→2.91（x 2.30~3.52，止于东墙内皮），
    // 脱离茶室东墙北端面 x 3.525~3.60 共面（黄标竖带同源点）
    const nGlass2 = new THREE.Mesh(new THREE.PlaneGeometry(1.22, H - 0.45), m.glass);
    nGlass2.position.set(2.91, 0.45 + (H - 0.45) / 2, -5.15);
    nGlass2.renderOrder = 10;
    gGlass.add(nGlass2);
    // 北门归玻璃组（勘误 B6 附带）：门板＋亮子＋壁灯随北玻璃显隐，
    // 不再挂西墙组，daily 藏玻璃时不悬空
    for (const s of [-1, 1]) {
      // P1-4：茶室北门玻璃改单面 Plane（原 0.04 厚盒体），外玻璃 renderOrder=10
      g.add(glassPlane(0.48, DOOR_H, m.glass, 1.8 + s * 0.25, DOOR_H / 2, -5.15));
      gGlass.add(box(0.48, 0.05, 0.05, m.trim, 1.8 + s * 0.25, DOOR_H - 0.025, -5.15));
    }
    // 茶室北门拱形亮子＋金拱框＋两侧壁灯（第二扇主门，同主门做法）
    dressDoorArch(gGlass, m, { cx: 1.8, cy: DOOR_H + 0.23, cz: -5.15, w: 1.0, h: 0.42, facing: "n" });
    // 西墙：0.45H 护墙裙＋拱形细格栅落地玻璃（x=0.00；v13 由东墙变西墙，几何不动）
    gWain.add(box(0.12, 0.45, 2.25, m.trim, 0, 0.225, -4.025));
    const eGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.25, H - 0.45), m.glass);
    eGlass.rotation.y = Math.PI / 2;
    eGlass.position.set(0, 0.45 + (H - 0.45) / 2, -4.025);
    eGlass.renderOrder = 10;
    gGlass.add(eGlass);
    for (let i = 0; i < 5; i++) {
      gGlass.add(box(0.03, H - 0.45, 0.03, m.trim, 0, 0.45 + (H - 0.45) / 2, -4.95 + i * 0.45));
    }
    // 东墙：实心奶油墙（v14：B 窗 w1f_tea_e 已删，z=-4.00 处不再开洞，花箱一并删；
    // winHolesEW("teaE") 现为空，墙体实心）
    ewWall(g, 3.6, -5.15, -2.9, H, m.wall, winHolesEW("teaE", f1), m.wallInner, -1);
    // v14 收口（复用 v13 西翼北墙手法）：东墙外立面石膏线框浮雕＋暖光壁灯
    // 浮雕：中心 z=-4.00，0.95×1.45，y 1.00~2.45；线框外凸 0.04，内衬板外移 0.025 脱离框面防共面（P2-1）
    g.add(box(0.04, 1.45, 0.95, m.trim, 3.695, rel(1.725, f1), -4.0, false));
    g.add(box(0.02, 1.29, 0.79, m.wallInner, 3.75, rel(1.725, f1), -4.0, false));
    // 壁灯：中心 y=2.70（框顶上方），简模灯笼罩＋暖光晕（v15 方案 A，墙面 x=3.675，朝东），不加真实点光源，关投影
    dressLantern(g, m, 3.675, rel(2.7, f1), -4.0, "e");
  }

  /* ---------- 1F 内隔断（part_1f_int） ---------- */
  {
    const g = makeGroup(G, "part_1f_int", f1, H);
    // 壁炉胸墙 x -1.05~-0.15，z=-0.75（装饰壁炉，无竖井无烟囱；净高 WALL_NET_H 止于上层楼板底面）
    g.add(box(0.9, WALL_NET_H, 0.15, m.wallInner, -0.6, WALL_NET_H / 2, -0.75));
    g.add(box(0.7, 0.9, 0.06, m.stoneDark, -0.6, 0.45, -0.66));
    g.add(box(1.0, 0.08, 0.2, m.trim, -0.6, 1.15, -0.75));
    // 西段半高墙 z=0.50（与花房北玻璃对齐），高 1.10H
    g.add(box(0.9, 1.1, 0.12, m.wallInner, -0.6, 0.55, 0.5));
    // 厨房东半高墙略缩至 z=-1.75（勘误附带）：x=-0.4 处半高隔断
    g.add(box(0.12, 1.1, 1.15, m.wallInner, -0.4, 0.55, -2.325));
  }

  /* ---------- 2F 北墙（后阳台门改 B 拱窗 w2f_n_tea，勘误 B6） ---------- */
  {
    const g = makeGroup(G, "wall_2f_n", f2, H);
    nsWall(g, -3.6, 7.2, -2.9, H, m.wall, winHoles("n2", f2), m.wallInner, 1);
    dressWallWindows(g, m, "n2", f2, "n", -2.9);
  }

  /* ---------- 2F 南墙（含工作室南外墙 z=0.40、v17 删正中窗改甜品招牌、左侧大厅方窗＋右侧阳台门） ---------- */
  {
    const g = makeGroup(G, "wall_2f_s", f2, H);
    const balconyDoorH = 1.87; // 顶 y=4.87，与 v17 全部圆润 2F 法式方窗顶边齐平
    const holes = [
      ...winHoles("s2", f2),
      { c0: 1.85, c1: 2.85, y0: 0, y1: balconyDoorH }, // 卧室 A 法式阳台门 x=2.35
    ];
    nsWall(g, -1.2, 4.8, 2.9, H, m.wall, holes, m.wallInner, -1);
    dressWallWindows(g, m, "s2", f2, "s", 2.9);
    // v17：门廊拱顶正上方实心墙面居中新增「奶油白花边圆形甜品招牌」（x=0.55，绝对 y=4.42）
    addDessertSignboard(g, m, 0.55, rel(4.42, f2), 2.9);
    // 卧室 A 南法式阳台门：内凹微蓝清玻璃（out=-0.030）＋鲜奶油白外门套＋横过梁＋法式双开内框（去顶部单横杠）
    g.add(glassPlane(0.98, balconyDoorH, m.glass, 2.35, balconyDoorH / 2, 2.87));
    for (const x of [1.82, 2.88]) g.add(box(0.065, balconyDoorH, 0.043, m.windowTrim, x, balconyDoorH / 2, 2.9965, false));
    g.add(box(1.13, 0.065, 0.043, m.windowTrim, 2.35, balconyDoorH + 0.0325, 2.9965, false));
    g.add(box(1.18, 0.068, 0.09, m.windowTrim, 2.35, balconyDoorH + 0.099, 3.02, false)); // 与 2F 方窗同高鲜奶油白横过梁
    // 法式双开门扇细内框（两侧竖挺＋上下横档＋纤细中缝竖挺＋一对浅金门把，居中于 z=2.904，零共面）
    const doorLeafH = balconyDoorH - 0.056;
    for (const x of [1.88, 2.35, 2.82]) {
      g.add(box(0.024, doorLeafH, 0.018, m.windowTrim, x, 0.028 + doorLeafH / 2, 2.904, false));
    }
    for (const y of [0.038, balconyDoorH - 0.038]) {
      g.add(box(0.916, 0.024, 0.018, m.windowTrim, 2.35, y, 2.904, false));
    }
    for (const dx of [-0.045, 0.045]) {
      g.add(box(0.014, 0.09, 0.016, m.gold, 2.35 + dx, 0.92, 2.922, false));
    }
    // 工作室南外墙 z=0.40（x -3.60~-1.20）：全高实心外墙＋石膏线框浮雕（北侧室内面分拆香草奶白）
    // P1-5：线框关投影；P2-1：内衬板外移至距 trim 框面 0.025H（中心 z 0.545，背面 0.535，与框面 0.51 拉开 0.025）
    const studioSouthWall = box(2.4, H, 0.15, m.wall, -2.4, H / 2, 0.4);
    g.add(studioSouthWall);
    const studioSouthInner = splitFaceByLocalNormal(studioSouthWall, 0, 0, -1, m.wallInner);
    if (studioSouthInner) g.add(studioSouthInner);
    g.add(box(2.0, 1.6, 0.04, m.trim, -2.4, 1.3, 0.49, false));
    g.add(box(1.8, 1.4, 0.02, m.wallInner, -2.4, 1.3, 0.545, false)); // 衬板前面 z=0.555，与 trim 框前面 0.51 拉开，防 z-fighting
    // 工作室南外墙一对自发光复古壁灯（z=0.49，P1-17）；黄标闪烁次修：灯体 castShadow=false，与全屋其他壁灯一致，消灯周阴影 acne
    // v15 方案 A：方块罩改简模灯笼罩＋墙面暖光晕（墙面 z=0.475，朝南）
    for (const x of [-3.5, -1.3]) dressLantern(g, m, x, 1.6, 0.475, "s");
    // 露台玻璃门（P0-11）：x=-1.20 沿 z 向——两道拱形柱廊＋内侧 z 0.85~2.45 双开透明玻璃门
    for (const z of [0.85, 2.45]) g.add(cyl(0.09, 0.09, H, m.trim, -1.2, H / 2, z, 10));
    for (const s of [-1, 1]) {
      // P1-4：露台玻璃门扇改单面 Plane（原 0.04 厚盒体，细框 0.05 厚仍包住玻璃、双向留 0.025 间隙）
      g.add(glassPlane(0.78, DOOR_H, m.glass, -1.2, DOOR_H / 2, 1.65 + s * 0.4, Math.PI / 2));
    }
    // 双开门扇奶油白细框（B1，包住现有玻璃，沿 x 厚 0.05 略凸 0.005 防 z-fighting）
    for (const z of [1.25, 2.05]) {
      g.add(box(0.05, 0.08, 0.78, m.trim, -1.2, 0.04, z, false)); // 下踢脚横档
      g.add(box(0.05, 0.04, 0.78, m.trim, -1.2, 1.83, z, false)); // 上门框横档
    }
    for (const z of [1.62, 1.68]) g.add(box(0.05, DOOR_H, 0.04, m.trim, -1.2, DOOR_H / 2, z, false)); // 中缝一对竖挺（留 0.02 门缝）
    for (const z of [0.96, 2.34]) g.add(box(0.05, DOOR_H, 0.04, m.trim, -1.2, DOOR_H / 2, z, false)); // 靠柱一对竖挺（贴柱内皮）
    // 中缝一对浅金法式竖拉手（B2，露台外侧 x=-1.24）
    for (const z of [1.58, 1.72]) g.add(box(0.03, 0.14, 0.02, m.gold, -1.24, 0.95, z, false));
    // 余段固定透明玻璃密封：z 0.40~0.85 / 2.45~2.90
    for (const z of [0.625, 2.675]) {
      // P1-4：固定侧玻改单面 Plane（原 0.04 厚盒体），外玻璃 renderOrder=10
      // 黑圈修（2026-12-11）：侧玻 x -1.2→-1.225→-1.25——
      // -1.225 仍与露台弧栏杆首根竖条西面（x=-1.225，竖条 0.05 宽居中 x=-1.2，
      // z 2.875~2.925 × y 3.00~3.72）精确共面，上轮移位撞上竖条未修掉；
      // 再西移 0.025 至 -1.25：离竖条 0.025、离 B3 横挺西面（x=-1.23）0.02、
      // 离顶梁西面（x=-1.26）0.01、离 2F 南墙西端面（x=-1.20）0.05，均脱离共面
      g.add(glassPlane(0.45, H, m.glass, -1.25, H / 2, z, Math.PI / 2));
    }
    // 门上亮子封口（A）：门扇顶 y=4.85 至柱廊顶梁底 y=5.43 之间 0.58 高整段原为空洞
    g.add(box(0.08, 0.06, 1.6, m.trim, -1.2, 1.88, 1.65, false)); // 门楣横挺，压住门扇顶沿，两端接进圆柱
    // P1-4：门上亮子玻璃改单面 Plane（原 0.04 厚盒体），外玻璃 renderOrder=10
    g.add(glassPlane(1.58, 0.56, m.glass, -1.2, 2.16, 1.65, Math.PI / 2)); // 固定亮子玻璃：下沿埋入横挺中线、上沿微嵌顶梁底 0.01
    for (const z of [1.25, 1.65, 2.05]) g.add(box(0.05, 0.52, 0.03, m.trim, -1.2, 2.17, z, false)); // 亮子竖棂 3 根，均分 4 格，中棂对齐门中缝
    // 两侧固定侧玻同高横挺（B3）：与门楣横挺拉通整面 2.50 宽法式横档线
    for (const z of [0.625, 2.675]) g.add(box(0.06, 0.05, 0.45, m.trim, -1.2, 1.88, z, false));
    g.add(box(0.12, 0.12, 2.5, m.trim, -1.2, H - 0.06, 1.65)); // 柱廊顶梁
  }

  /* ---------- 2F 东墙 / 西墙 ---------- */
  {
    const g = makeGroup(G, "wall_2f_e", f2, H);
    ewWall(g, 3.6, -2.9, 2.9, H, m.wall, winHolesEW("e2", f2), m.wallInner, -1);
    dressWallWindows(g, m, "e2", f2, "e", 0, 3.6);
    // 书房东室内暖光壁灯（墙面 x=3.525，朝西向室内）
    dressLantern(g, m, 3.525, rel(4.6, f2), -2.4, "w");
    // 朱丽叶小阳台（w2f_e_a2，z=+1.45）：底板顶与窗台 3.05 齐平（板中心 3.025，红线不回退）；
    // v17：加粗圆润顶扶手＋法式装饰细横栏＋圆珠点缀＋纤细圆柱竖栏＋四角小圆球端柱，通透精致
    g.add(box(0.26, 0.05, 1.28, m.windowTrim, 3.805, rel(3.025, f2), 1.45, false));
    const jPos: [number, number, number][] = [];
    const jBeads: [number, number, number][] = [];
    for (let i = 0; i <= 5; i++) {
      const z = 0.85 + i * 0.24;
      jPos.push([3.925, rel(3.07, f2), z]);
      if (i < 5) jBeads.push([3.925, rel(3.565, f2), z + 0.12]);
    }
    jPos.push([3.8, rel(3.07, f2), 0.84], [3.8, rel(3.07, f2), 2.06]);
    g.add(roundBalusterMesh(jPos, 0.54, m.windowTrim, 0.016));
    // 两枚外角端柱＋圆润柱头小球
    for (const z of [0.84, 2.06]) {
      const post = cyl(0.026, 0.026, 0.57, m.windowTrim, 3.925, rel(3.345, f2), z, 10);
      post.castShadow = false;
      g.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), m.windowTrim);
      cap.position.set(3.925, rel(3.65, f2), z);
      cap.castShadow = false;
      g.add(cap);
    }
    // 加粗圆润顶扶手＋法式上装饰细栏＋底栏
    g.add(box(0.052, 0.044, 1.28, m.windowTrim, 3.925, rel(3.62, f2), 1.45, false));
    g.add(box(0.024, 0.022, 1.22, m.windowTrim, 3.925, rel(3.515, f2), 1.45, false));
    g.add(box(0.03, 0.028, 1.22, m.windowTrim, 3.925, rel(3.08, f2), 1.45, false));
    for (const z of [0.84, 2.06]) {
      g.add(box(0.24, 0.044, 0.046, m.windowTrim, 3.8, rel(3.62, f2), z, false));
      g.add(box(0.24, 0.026, 0.028, m.windowTrim, 3.8, rel(3.08, f2), z, false));
    }
    {
      const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 7, 5), m.windowTrim, jBeads.length);
      const m4 = new THREE.Matrix4();
      jBeads.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); beads.setMatrixAt(i, m4); });
      beads.castShadow = false;
      g.add(beads);
    }
    for (const z of [0.95, 1.95]) g.add(box(0.05, 0.12, 0.05, m.windowTrim, 3.75, rel(2.94, f2), z, false));
  }
  {
    const g = makeGroup(G, "wall_2f_w", f2, H);
    // 勘误 S2：西墙收平于 z=0.40
    ewWall(g, -3.6, -2.9, 0.4, H, m.wall, winHolesEW("w2", f2), m.wallInner, 1);
    dressWallWindows(g, m, "w2", f2, "w", 0, -3.6);
    // 2F 西墙山墙三角：底 z -2.77~+0.27（y=5.55），顶点 z=-1.25（y=6.175），
    // 斜边全程收在西低坡瓦板厚内（roofBot+0.054 ~ roofTop-0.034），既严丝合缝又不戳穿瓦面
    const gable2f = gableWall(-2.77, 0.27, rel(5.55, f2), -1.25, rel(6.175, f2), WALL_T, m.wall);
    gable2f.rotation.y = -Math.PI / 2;
    gable2f.position.set(-3.525, 0, 0);
    g.add(gable2f);
    const gable2fIn = splitFaceByLocalNormal(gable2f, 0, 0, -1, m.wallInner);
    if (gable2fIn) g.add(gable2fIn);
  }

  /* ---------- 2F 内隔断（part_2f_int）：卧室 A 西隔断＋书房半高墙 ---------- */
  {
    const g = makeGroup(G, "part_2f_int", f2, H);
    // v16 穿帮修：卧室 A 西隔断起于 z=-0.30（与平面图一致，原 -1.33 堵死书房入口且从正中横切西 2F 工作室主窗）
    ewWall(g, 1.35, -0.3, 2.75, WALL_NET_H, m.wallInner, [
      { c: 2.3, w: 0.9, y0: 0, y1: DOOR_H }, // 卧室 A 移门 z 1.85~2.75
    ]);
    // 隐轨移门板（全开贴墙 x 1.35~1.45 / z 0.95~1.85）
    g.add(box(0.08, DOOR_H, 0.9, m.trim, 1.4, DOOR_H / 2, 1.4));
    // 书房南侧半高墙：x 1.35~2.0 / z=-0.36，高 1.10H
    g.add(box(0.65, 1.1, 0.12, m.wallInner, 1.675, 0.55, -0.36));
  }

  /* ---------- 茶室单坡玻璃顶（roof_tea_glass，勘误 B6） ----------
     拆 v11 实心顶板＋2F 后阳台栏杆，改单坡法式细格栅玻璃顶：
     南沿贴 2F 北墙 y=3.25 → 北沿齐茶室北玻璃顶 y=3.00，
     沿用花房采光顶语汇（玻璃＋0.03 细格栅＋四边压条＋小圆珠）。
     全件 castShadow=false，俯视不给茶室投黑影；daily/open/focus
     在 views.ts 隐藏，show 完整外壳才露面。 */
  {
    const g = makeGroup(G, "roof_tea_glass", f2, 0.25);
    const tr = LAYOUT.teaRoof;
    const run = tr.z1 - tr.z0; // 2.25
    const rise = tr.ySouth - tr.yNorth; // 0.25
    const slopeLen = Math.hypot(run, rise);
    const ang = Math.atan2(rise, run);
    const cx = (tr.x0 + tr.x1) / 2, cz = (tr.z0 + tr.z1) / 2;
    const cy = rel((tr.ySouth + tr.yNorth) / 2, f2);
    // 坡面玻璃（南高北低，rotation.x 取负）
    const glass = box(tr.x1 - tr.x0, 0.03, slopeLen, m.glass, cx, cy, cz);
    glass.rotation.x = -ang;
    glass.renderOrder = 10;
    glass.castShadow = false;
    g.add(glass);
    // 细格栅：顺坡 7 根（x 向 8 等分）＋横坡 3 根（坡向 4 等分），贴玻璃面
    for (let i = 1; i < 8; i++) {
      const bar = box(0.03, 0.03, slopeLen, m.trim, tr.x0 + ((tr.x1 - tr.x0) * i) / 8, cy + 0.025, cz);
      bar.rotation.x = -ang;
      bar.castShadow = false;
      g.add(bar);
    }
    for (let i = 1; i < 4; i++) {
      const bar = box(
        tr.x1 - tr.x0, 0.03, 0.03, m.trim,
        cx, rel(tr.yNorth + (rise * i) / 4, f2) + 0.025, tr.z0 + (run * i) / 4,
      );
      bar.rotation.x = -ang;
      bar.castShadow = false;
      g.add(bar);
    }
    // 四边压条：南/北水平（南压条贴 2F 北墙外皮作泛水），东西顺坡
    const southTrim = box(tr.x1 - tr.x0 + 0.06, 0.07, 0.07, m.trim, cx, rel(tr.ySouth, f2), tr.z1 - WALL_T / 2);
    southTrim.castShadow = false;
    g.add(southTrim);
    const northTrim = box(tr.x1 - tr.x0 + 0.06, 0.07, 0.07, m.trim, cx, rel(tr.yNorth, f2), tr.z0);
    northTrim.castShadow = false;
    g.add(northTrim);
    for (const x of [tr.x0, tr.x1]) {
      const side = box(0.07, 0.07, slopeLen, m.trim, x, cy, cz);
      side.rotation.x = -ang;
      side.castShadow = false;
      g.add(side);
    }
    // 东西三角玻璃封头：封坡面与茶室东西墙顶（y=3.00）之间的三角口
    for (const x of [tr.x0, tr.x1]) {
      const s = new THREE.Shape();
      // shape x = -z_world（rotation.y=π/2 后 z_world=-x_shape），y 相对 f2
      s.moveTo(-tr.z0, 0);
      s.lineTo(-tr.z1, 0);
      s.lineTo(-tr.z1, rise);
      s.closePath();
      const cheek = new THREE.Mesh(new THREE.ShapeGeometry(s), m.glass);
      cheek.rotation.y = Math.PI / 2;
      cheek.position.set(x, 0, 0);
      cheek.renderOrder = 10;
      cheek.castShadow = false;
      g.add(cheek);
    }
    // 小圆珠：北沿＋东西顺坡边（花房语汇）
    const pts: [number, number, number][] = [];
    const beadLine = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 0.25));
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, z0 + (z1 - z0) * k]);
      }
    };
    beadLine(tr.x0, rel(tr.yNorth, f2) + 0.05, tr.z0, tr.x1, rel(tr.yNorth, f2) + 0.05, tr.z0);
    beadLine(tr.x0, rel(tr.yNorth, f2) + 0.05, tr.z0, tr.x0, rel(tr.ySouth, f2) + 0.05, tr.z1);
    beadLine(tr.x1, rel(tr.yNorth, f2) + 0.05, tr.z0, tr.x1, rel(tr.ySouth, f2) + 0.05, tr.z1);
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 6, 4), m.trim, pts.length);
    const m4 = new THREE.Matrix4();
    pts.forEach((p, i) => {
      m4.makeTranslation(p[0], p[1], p[2]);
      beads.setMatrixAt(i, m4);
    });
    beads.castShadow = false;
    g.add(beads);
  }

  /* ---------- 3F 山墙（南北独立组）＋膝墙（东西独立组） ---------- */
  {
    const g = makeGroup(G, "wall_3f_n_gable", f3, RIDGE_Y - f3);
    // 北山墙：B 窗 x 1.475~2.275，sillY=6.30、高 0.90H（勘误 B5；v17 加回奶油白细十字窗格）
    const n = pentagonGable(m.wall, { rect: { c0: 1.475, c1: 2.275, y0: 6.3 - f3, y1: 7.2 - f3, roundTop: true } });
    n.position.set(0, 0, -2.9 - WALL_T / 2);
    g.add(n);
    const nIn = splitFaceByLocalNormal(n, 0, 0, 1, m.wallInner);
    if (nIn) g.add(nIn);
    dressWindow(g, m, {
      cx: 1.875, cy: 6.75 - f3, cz: -2.9, w: 0.8, h: 0.9,
      facing: "n", type: "B", mullionStyle: "cross", curtain: false,
    });
    gableBeads(g, m, -3.02); // 北山墙斜边白圆珠
  }
  {
    const g = makeGroup(G, "wall_3f_s_gable", f3, RIDGE_Y - f3);
    // 南山墙：全屋唯一圆窗 C（x=1.875, y=6.75, r=0.45；v17 加回奶油白细十字窗格）
    const rw = ROUND_WINDOWS[0];
    const s = pentagonGable(m.wall, { circle: { cx: rw.center, cy: rw.y - f3, r: rw.r } });
    s.position.set(0, 0, 2.9 - WALL_T / 2);
    g.add(s);
    const sIn = splitFaceByLocalNormal(s, 0, 0, -1, m.wallInner);
    if (sIn) g.add(sIn);
    dressRoundWindow(g, m, rw.center, rw.y - f3, 2.9, rw.r, "s");
    gableBeads(g, m, 3.02); // 南山墙斜边白圆珠
  }
  {
    const g = makeGroup(G, "wall_3f_e_knee", f3, 0.67);
    // 膝墙高 0.67（y 5.55~6.22，低于主坡顶面 6.246 且高于内衬底面 6.195，不戳穿瓦面、室内无缝）；
    // z 收至 ±2.825 紧顶南北山墙内皮，避免与山墙外皮共面
    const eKnee = box(0.15, 0.67, 5.65, m.wall, 3.6, 0.335, 0);
    g.add(eKnee);
    const eKneeIn = splitFaceByLocalNormal(eKnee, -1, 0, 0, m.wallInner);
    if (eKneeIn) g.add(eKneeIn);
    // v12：3F 东檐底线脚（0.08×0.08，y 5.90~5.98，沿 x=+3.675~+3.755）
    g.add(box(0.08, 0.08, 5.8, m.trim, 3.715, 0.39, 0));
  }
  {
    const g = makeGroup(G, "wall_3f_w_knee", f3, 0.67);
    const wKnee = box(0.15, 0.67, 5.65, m.wall, 0.15, 0.335, 0);
    g.add(wKnee);
    const wKneeIn = splitFaceByLocalNormal(wKnee, 1, 0, 0, m.wallInner);
    if (wKneeIn) g.add(wKneeIn);
  }

  void Z_EPS;
  return G;
}
