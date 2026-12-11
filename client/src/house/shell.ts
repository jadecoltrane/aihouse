import * as THREE from "three";
import {
  DOOR_H, FLOOR_Y, LAYOUT, RIDGE_Y, ROUND_WINDOWS, WALL_NET_H, WALL_T, WINDOWS, Z_EPS,
} from "./villaConfig";
import {
  addDessertSignboard, addTieBackCurtains, archRingMesh, archShape, box, cyl, dressDoorArch, dressDoorArchInOpening, dressLantern, dressRoundWindow, dressWindow, gableWall, placeOnWall, splitFaceByLocalNormal, wallWithHoles,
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
  // 全屋拱窗：所有窗洞一律真拱顶（洞口包围盒不变，只改顶形）；2F 方窗已全部改为圆拱窗
  return WINDOWS.filter((w) => w.wall === wall).map((w) => ({
    c0: w.center - w.width / 2, c1: w.center + w.width / 2,
    y0: rel(w.sillY, baseY), y1: rel(w.sillY + w.height, baseY),
    roundTop: true,
  }));
}

function winHolesEW(
  wall: string, baseY: number,
): { c: number; w: number; y0: number; y1: number; roundTop: boolean }[] {
  return WINDOWS.filter((w) => w.wall === wall).map((w) => ({
    c: w.center, w: w.width,
    y0: rel(w.sillY, baseY), y1: rel(w.sillY + w.height, baseY),
    roundTop: true,
  }));
}

/** 在墙组里给该墙全部窗做童话圆拱窗：鲜奶油白内凹窗框＋极透清玻璃＋拱顶极细十字线＋轻薄纱帘＋窗台板（cy 用相对高度）。
 * 拱窗体系：全屋 1F 观景大拱窗＋2F 秀气小拱窗＋3F 拱窗统一圆拱；花箱只留 3 扇重点 2F 窗（正面 2F 左窗 w2f_s_hall、
 * 东面 2F 北窗 w2f_e_a1、背面 2F 主窗 w2f_n_study），其余 2F 窗只留薄窗台；雨棚只留 3 扇 1F 主拱窗
 * （东面 1F 两窗 w1f_e_a1/w1f_e_a2、背面 1F 厨房窗 w1f_n_kitchen1），抬高至 rel(2.935, f1) 确保波浪底沿高于白拱外框。 */
function dressWallWindows(
  g: THREE.Group, m: Materials, wall: string, baseY: number,
  facing: "n" | "s" | "e" | "w", zc: number, xc?: number,
) {
  const isF1 = baseY === FLOOR_Y.f1;
  const isF2 = baseY === FLOOR_Y.f2;
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const curtain: "cream" | "pink" = facing === "s" || facing === "e" ? "pink" : "cream";
  // 重点花箱只留 3 扇：正面 2F 左窗、东面 2F 北窗、背面 2F 主窗（其余 2F 窗只留薄窗台）
  const FLOWER_BOX_IDS = new Set(["w2f_s_hall", "w2f_e_a1", "w2f_n_study"]);
  // 雨棚只留 3 扇最开阔的 1F 主拱窗：东面 1F 两窗＋背面 1F 厨房窗（正面 1F 右窗雨棚已删，避让 2F 阳台底板）
  const AWNING_IDS = new Set(["w1f_e_a1", "w1f_e_a2", "w1f_n_kitchen1"]);

  for (const w of WINDOWS.filter((x) => x.wall === wall)) {
    const cy = rel(w.sillY + w.height / 2, baseY);
    const sill = rel(w.sillY, baseY) > 0.15;
    const cx = alongX ? w.center : xc!;
    const cz = alongX ? zc : w.center;
    dressWindow(g, m, {
      cx, cy, cz, w: w.width, h: w.height, facing, type: w.type,
      curtain,
      // v19 P0-2：雨棚抬高至 rel(2.935, f1)，波浪最低沿 y≈2.76 完整高于白色圆拱外框顶 2.685，不切拱顶
      awningTopY: isF1 && AWNING_IDS.has(w.id) ? rel(2.935, baseY) : undefined,
    });
    // 重点 2F 窗底配饱满奶油白木质花箱（薄荷绿枝叶＋粉白小花，底部平整无托架）
    if (isF2 && sill && FLOWER_BOX_IDS.has(w.id)) {
      const fbOut = 0.215; // 箱深 0.22，背面 +0.105 离墙外皮 +0.075 精确 0.030 零共面
      flowerBox(
        g, m,
        cx + (alongX ? 0 : sign * fbOut),
        rel(w.sillY - 0.18, baseY),
        cz + (alongX ? sign * fbOut : 0),
        w.width + 0.08, 0.21, 0.22, alongX, sign,
      );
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
  // v19 P2-1：枝蔓加粗至 r=0.028 并换深灰绿藤色（m.leaf），每朵花配双侧贴枝绿叶丛，消除花球浮空感
  for (const [x, y, z, len] of vine) {
    const stem = cyl(0.028, 0.032, len, m.leaf, x, y, z, 7);
    stem.castShadow = false;
    g.add(stem);
  }
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), m.shutterPink, flowers.length);
  const m4 = new THREE.Matrix4();
  flowers.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1], p[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = false;
  g.add(inst);
  // 深灰绿叶：每朵花旁配两枚贴枝小叶，连续包裹枝蔓
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.054, 6, 4), m.leaf, flowers.length * 2);
  flowers.forEach((p, i) => {
    const s = i % 2 ? 1 : -1;
    m4.makeScale(1.15, 0.85, 0.9);
    m4.setPosition(p[0] + 0.05 * s, p[1] - 0.035, p[2] + 0.02 * s);
    leaves.setMatrixAt(i * 2, m4);
    m4.makeScale(0.95, 1.1, 0.9);
    m4.setPosition(p[0] - 0.04 * s, p[1] + 0.03, p[2] - 0.015 * s);
    leaves.setMatrixAt(i * 2 + 1, m4);
  });
  leaves.castShadow = false;
  g.add(leaves);
}

/** 饱满奶油白色木质花箱：厚实鲜奶油白箱体＋顶沿加厚框边＋蓬松薄荷绿枝叶＋少量粉白小花（底部平整无托架，紧贴窗台板）。
 *  courtyard.ts 的茶室外花箱复用（落草坪，cy 以草坪顶 0.025 为底）。 */
export function flowerBox(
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
  // 3. 顶沿深色培养土（抬高 0.01 防共面）
  g.add(box(
    alongX ? len - 0.05 : depth - 0.05, 0.02, alongX ? depth - 0.05 : len - 0.05,
    m.walnut, cx, cy + h / 2 + 0.01, cz, false,
  ));
  // 4. 蓬松薄荷绿枝叶丛（双排高低错落舒展，营造丰盈娃娃屋质感）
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
  // 5. 少量粉白小花自然嵌于薄荷绿枝叶中（柔粉＋鲜奶油白交替，彻底告别窗台碎红点）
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
    // v19 P1-2：2F 水平腰线改鲜奶油白（m.windowTrim）、外角齐平交接（无东南/东北缺口）；
    // 高 0.065（世界 y 2.9675~3.0325，高于 1F 雨棚顶轨 2.961）；北段严格止于 x=0.00，不伸入茶室玻璃顶下
    g.add(box(4.93, 0.065, 0.06, m.windowTrim, 1.265, 0.12, 3.0, false));
    g.add(box(3.73, 0.065, 0.06, m.windowTrim, -1.865, 0.12, -3.0, false));
    g.add(box(0.06, 0.065, 6.06, m.windowTrim, 3.7, 0.12, 0, false));
    g.add(box(0.06, 0.065, 3.53, m.windowTrim, -3.7, 0.12, -1.265, false));
    // P1-3：2F 卧室 A 南法式门洞（x 1.85~2.85）内加高 0.03 奶油石门槛压条（y 3.00~3.03），
    // 盖住内收后门洞下 1F 南墙顶（组基面 2.88，相对 y 0.135）；
    // 2026-12-11 系统性防闪：原 0.02 厚时顶面距楼板顶仅 0.02（近共面），加厚到 0.03 拉开到 0.03
    g.add(box(1.0, 0.03, 0.15, m.stoneCap, 2.35, 0.135, 2.9, false));
    // v19 P1-4：东南小阳台半圆板减薄至 0.08（世界 y 2.90~2.98，顶面仍低于 3.00 防共面），
    // 拉开与下方 1F 餐厅大拱窗外框顶（2.685）的墙面间距
    const se = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 16, 1, false, -Math.PI / 2, Math.PI), m.terraceFloor);
    se.position.set(2.35, 0.06, 2.9);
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
    // v19 P1-4：底部弧形托架微抬收细（底标高 y≈2.85，高出 1F 餐厅拱窗外框顶 2.685 达 0.165H，不压拱顶）
    const seBracket = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.024, 8, 24, Math.PI), m.windowTrim);
    seBracket.rotation.x = Math.PI / 2;
    seBracket.position.set(2.35, 0.0, 2.9);
    seBracket.castShadow = false;
    g.add(seBracket);
    for (const x of [1.57, 3.13]) g.add(box(0.05, 0.08, 0.05, m.windowTrim, x, 0.0, 2.9, false));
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
    // v19 P1-2：西端延至 -3.675 齐平外转角，消除 1F/2F 西北角凹槽
    nsWall(g, -3.675, 3.975, -2.9, H, m.wall, winHoles("n1w", f1), m.wallInner, 1);
    dressWallWindows(g, m, "n1w", f1, "n", -2.9);
    // v19 P2-2：暖光复古壁灯 ×2 对称微调至 x=-2.98 / -0.24，远离茶室玻璃转角 x=0.00 且不贴西北角
    for (const x of [-2.98, -0.24]) dressLantern(g, m, x, rel(2.05, f1), -2.975, "n");
  }
  {
    const g = makeGroup(G, "wall_1f_n_e", f1, H);
    // v13：餐厅北窗拆除，改开茶室门 d_tea_dining（x +1.50~+2.50，双开玻璃门向茶室内开）
    // v19 P1-2：东端延至 +3.675 齐平 3F 山墙外皮，消除东北角竖向凹槽
    nsWall(g, 0.3, 3.375, -2.9, H, m.wall, [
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
    // v19 P1-2：东端延至 +3.675 齐平 3F 山墙外皮，消除东南角竖向凹槽
    nsWall(g, -1.2, 4.875, 2.9, H, m.wall, holes, m.wallInner, -1);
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
    // v19 P2-1：爬藤粉蔷薇（门廊东侧 x=1.52，双枝加粗贴墙，避让外移后的右侧壁灯 x=1.375，花簇紧贴枝蔓不浮空）
    roseVine(g, m, [[1.52, 1.08, 2.995, 2.15], [1.47, 0.92, 2.995, 1.75]], [
      [1.50, 0.62, 3.005], [1.55, 0.96, 3.005], [1.47, 1.24, 3.005],
      [1.54, 1.56, 3.005], [1.49, 1.84, 3.005], [1.53, 2.08, 3.005],
    ]);
  }

  /* ---------- 1F 东墙 ---------- */
  {
    const g = makeGroup(G, "wall_1f_e", f1, H);
    // v19 P1-2：z 收至 ±2.825 紧顶南北外墙内皮，外转角完全齐平无凹槽、零共面重叠
    ewWall(g, 3.6, -2.825, 2.825, H, m.wall, winHolesEW("e1", f1), m.wallInner, -1);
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
    ewWall(g, -3.6, -2.825, 0.5, 2.525, m.wall, [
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
     v14：东墙 B 窗 w1f_tea_e 已删，东墙成完整实心奶油墙。
     茶室改造第 1~2 步：骨架全换鲜奶油白 m.windowTrim＋西北角柱＋回字线板＋双层檐口，
     北门金拱改白、门顶通长腰线＋每格法式小圆拱。 */
  {
    const g = makeGroup(G, "wall_1f_tea", f1, H);
    const gGlass = makeGroup(G, "wall_1f_tea_glass", f1, H);
    const gWain = makeGroup(G, "wall_1f_tea_wainscot", f1, H);
    // 北墙：护墙裙两段＋落地玻璃＋双开玻璃门（x +1.80 居中，宽 1.0）
    // 茶室改造：护墙裙改鲜奶油白；西段两端各埋 0.05 进角柱／门柱（x 0.02~1.30），东段不动（x 2.30~3.60，西端已埋进门柱）
    gWain.add(box(1.28, 0.45, 0.12, m.windowTrim, 0.66, 0.225, -5.15));
    gWain.add(box(1.3, 0.45, 0.12, m.windowTrim, 2.95, 0.225, -5.15));
    // 护墙裙外侧法式回字凹凸线板（0.04 宽线框，北面 z=-5.23，背贴裙面、面离裙面 0.04）
    const fretN = (cx: number, w: number) => {
      gWain.add(box(w, 0.04, 0.04, m.windowTrim, cx, 0.35, -5.23, false));
      gWain.add(box(w, 0.04, 0.04, m.windowTrim, cx, 0.10, -5.23, false));
      gWain.add(box(0.04, 0.21, 0.04, m.windowTrim, cx - w / 2 + 0.02, 0.225, -5.23, false));
      gWain.add(box(0.04, 0.21, 0.04, m.windowTrim, cx + w / 2 - 0.02, 0.225, -5.23, false));
    };
    fretN(0.66, 1.12);
    fretN(2.95, 1.14);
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
    // v19 P0-3：茶室北墙补齐垂直格栅立挺（x=0.45/1.08/2.52/3.05，壁灯直接落于 1.08/2.52 格栅柱上不浮空）
    // 茶室改造：立挺改鲜奶油白
    for (const mx of [0.45, 1.08, 2.52, 3.05]) {
      gGlass.add(box(0.036, H - 0.45, 0.046, m.windowTrim, mx, 0.45 + (H - 0.45) / 2, -5.15, false));
    }
    // 北门门框立柱（加粗至 0.08，中心 x=1.29/2.31，内缘 1.33/2.27 与门扇齐平）＋门楣横梁（缩至 0.94，卡进两柱内缘），与门心 x=1.80 精确对称
    for (const jx of [1.29, 2.31]) {
      gGlass.add(box(0.08, H, 0.056, m.windowTrim, jx, H / 2, -5.15, false));
    }
    gGlass.add(box(0.94, 0.05, 0.056, m.windowTrim, 1.8, DOOR_H + 0.025, -5.15, false));
    // 北门双开玻璃门完整归入 gGlass（wall_1f_tea_glass），补齐鲜奶油白法式门扇边框、细格栅与浅金门把
    for (const s of [-1, 1]) {
      const leafCx = 1.8 + s * 0.245;
      gGlass.add(glassPlane(0.45, DOOR_H - 0.12, m.glass, leafCx, 0.08 + (DOOR_H - 0.12) / 2, -5.15));
      // 门扇顶横档 / 中横档 / 底踢脚横档
      gGlass.add(box(0.47, 0.05, 0.048, m.windowTrim, leafCx, DOOR_H - 0.025, -5.15, false));
      gGlass.add(box(0.47, 0.036, 0.048, m.windowTrim, leafCx, 0.85, -5.15, false));
      gGlass.add(box(0.47, 0.08, 0.048, m.windowTrim, leafCx, 0.04, -5.15, false));
      // 外竖挺 / 中缝竖挺 / 门扇中棂
      gGlass.add(box(0.04, DOOR_H, 0.048, m.windowTrim, 1.8 + s * 0.46, DOOR_H / 2, -5.15, false));
      gGlass.add(box(0.036, DOOR_H, 0.048, m.windowTrim, 1.8 + s * 0.026, DOOR_H / 2, -5.15, false));
      gGlass.add(box(0.022, DOOR_H - 0.13, 0.036, m.windowTrim, leafCx, 0.08 + (DOOR_H - 0.13) / 2, -5.15, false));
      // 浅金法式竖门把（北面外侧 z=-5.185）
      gGlass.add(box(0.02, 0.14, 0.024, m.gold, 1.8 + s * 0.065, 0.94, -5.185, false));
    }
    // 茶室北门拱形亮子＋奶油白拱框＋两侧壁灯：wallHalfT=0.025 贴齐玻璃门框（中心严格对齐 x=1.80）
    dressDoorArch(gGlass, m, { cx: 1.8, cy: DOOR_H + 0.23, cz: -5.15, w: 1.0, h: 0.42, facing: "n", wallHalfT: 0.025 });
    // 西墙：0.45H 护墙裙＋拱形细格栅落地玻璃（x=0.00；v13 由东墙变西墙，几何不动）
    // 茶室改造：护墙裙改鲜奶油白，北端埋 0.05 进角柱（z -5.13~-2.90）
    gWain.add(box(0.12, 0.45, 2.23, m.windowTrim, 0, 0.225, -4.015));
    // 西护墙裙外侧法式回字线板（西面 x=-0.08）
    gWain.add(box(0.04, 0.04, 2.07, m.windowTrim, -0.08, 0.35, -4.015, false));
    gWain.add(box(0.04, 0.04, 2.07, m.windowTrim, -0.08, 0.10, -4.015, false));
    gWain.add(box(0.04, 0.21, 0.04, m.windowTrim, -0.08, 0.225, -5.03, false));
    gWain.add(box(0.04, 0.21, 0.04, m.windowTrim, -0.08, 0.225, -3.00, false));
    const eGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.25, H - 0.45), m.glass);
    eGlass.rotation.y = Math.PI / 2;
    eGlass.position.set(0, 0.45 + (H - 0.45) / 2, -4.025);
    eGlass.renderOrder = 10;
    gGlass.add(eGlass);
    // 茶室改造：西墙立挺改鲜奶油白
    for (let i = 0; i < 5; i++) {
      gGlass.add(box(0.03, H - 0.45, 0.03, m.windowTrim, 0, 0.45 + (H - 0.45) / 2, -4.95 + i * 0.45));
    }
    // 茶室改造：西北转角 0.14×0.14 奶油白方柱（x=0, z=-5.15），底座／柱头各 0.20×0.20×0.12，护墙裙与腰线均埋进柱身
    // （归 wainscot 组常驻，日常／敞开／show 视图都显示，护墙裙转角不再留缺口）
    gWain.add(box(0.2, 0.12, 0.2, m.windowTrim, 0, 0.06, -5.15, false));
    gWain.add(box(0.14, H - 0.24, 0.14, m.windowTrim, 0, 0.12 + (H - 0.24) / 2, -5.15, false));
    gWain.add(box(0.2, 0.12, 0.2, m.windowTrim, 0, H - 0.06, -5.15, false));
    // 茶室改造：门顶通长腰线（y=DOOR_H=1.85，中心严格落门顶），0.05 高×0.14 深，两端各埋 0.05 进角柱／门柱／东墙
    // 防闪：北段深 0.14（前脸 z=-5.22），与壁灯光晕面 z=-5.187 拉开 0.033（深 0.10 时前脸 -5.20 只隔 0.013，腰线下移后与光晕重叠面超限）
    gGlass.add(box(1.28, 0.05, 0.14, m.windowTrim, 0.66, DOOR_H, -5.15, false));
    gGlass.add(box(1.35, 0.05, 0.14, m.windowTrim, 2.975, DOOR_H, -5.15, false));
    gGlass.add(box(0.1, 0.05, 2.23, m.windowTrim, 0, DOOR_H, -4.015, false));
    // 茶室改造：每格玻璃上方法式小圆拱券框（archRingMesh，框宽 0.04、深 0.04，底坐腰线顶 y=1.875、顶齐 y=2.495，
    // 框边离立挺面 0.032，框体骑跨玻璃面 out=-0.03，北墙 4 格＋西墙 4 格；两端 0.20/0.25 窄边不设拱）
    const bayArch = (w: number, cx: number, cz: number, facing: "n" | "w") => {
      const ring = archRingMesh(w, -0.31, 0.31, w - 0.08, -0.27, 0.27, 0.04, m.windowTrim);
      if (facing === "n") placeOnWall(ring, cx, DOOR_H + 0.335, cz, "n", -0.03);
      else placeOnWall(ring, 0, DOOR_H + 0.335, cz, "w", -0.03);
      gGlass.add(ring);
    };
    bayArch(0.28, 0.26, -5.15, "n");
    bayArch(0.53, 0.765, -5.15, "n");
    bayArch(0.43, 2.785, -5.15, "n");
    bayArch(0.37, 3.285, -5.15, "n");
    for (const cz of [-4.725, -4.275, -3.825, -3.375]) bayArch(0.35, 0, cz, "w");
    // 茶室改造第 5 步：室内转角束起轻薄纱帘（主楼同款，归玻璃组、随玻璃显隐；h=2.0 顶底各留 0.07 不出玻璃）
    // 北门西侧玻璃奶油白、北门东侧玻璃樱花粉（收窄避东墙）；西墙玻璃奶油白收窄收矮（顶 2.40、北端 -4.93），
    // 与北侧纱帘顶边／转角错开 0.10 以上，消除两帘顶边精确共面与转角侧面近贴
    addTieBackCurtains(gGlass, m, 0.65, 1.48, -5.15, 1.3, 2.0, "n", "cream");
    addTieBackCurtains(gGlass, m, 2.91, 1.48, -5.15, 1.05, 2.0, "n", "pink");
    addTieBackCurtains(gGlass, m, 0, 1.43, -4.025, 1.7, 1.9, "w", "cream");
    // 东墙：实心奶油墙（v14：B 窗 w1f_tea_e 已删；v19 P1-2：南止于 -2.975 紧顶主楼北墙外皮，零重叠）
    ewWall(g, 3.6, -5.15, -2.975, H, m.wall, winHolesEW("teaE", f1), m.wallInner, -1);
    // 茶室改造第 4 步：东墙小矩形浮雕改圆拱形法式石膏线框（z=-4.00，0.78×1.05，世界 y 1.25~2.30），
    // 呼应主楼 1F 东墙大拱窗；拱形内衬比框内洞小 0.002、边不叠框。
    // 防闪：内衬挤出 0.03 厚（前脸离墙 0.03 ≥0.025）、框体同步外移 0.014（背贴内衬前脸），前脸与墙／框互不近贴
    {
      const rCy = rel(1.775, f1), rW = 0.78, rH = 1.05, bar = 0.044;
      // 拱形同色微凸内衬（x 3.675~3.705）
      const panel = new THREE.Mesh(
        new THREE.ExtrudeGeometry(archShape(rW - bar * 2 - 0.002, rH - bar * 2 - 0.002), { depth: 0.03, bevelEnabled: false, curveSegments: 16 }),
        m.wall,
      );
      placeOnWall(panel, 3.6, rCy, -4.0, "e", 0.075);
      panel.castShadow = false;
      panel.receiveShadow = true;
      g.add(panel);
      // 奶油白圆拱框（x 3.705~3.741，背贴内衬前脸）
      const ring = archRingMesh(rW, -rH / 2, rH / 2, rW - bar * 2, -rH / 2 + bar, rH / 2 - bar, 0.036, m.windowTrim);
      placeOnWall(ring, 3.6, rCy, -4.0, "e", 0.105);
      g.add(ring);
    }
    // 壁灯：中心 y=2.70（框顶上方），简模灯笼罩＋暖光晕（v15 方案 A，墙面 x=3.675，朝东），不加真实点光源，关投影
    dressLantern(g, m, 3.675, rel(2.7, f1), -4.0, "e");
    // 茶室改造第 5 步：玻璃顶正中垂挂暖黄微缩吊灯（x=1.8，z=-4.025），傍晚开灯时整间茶室像发光的玻璃水晶盒；
    // 归实心墙组（日常也可见），细金杆顶嵌进玻璃顶底面、穿过正中主梁与横梁交点，灯罩用 lampWarm（傍晚自发光）
    {
      const chX = 1.8, chZ = -4.025;
      const rod = cyl(0.012, 0.012, 0.5, m.gold, chX, rel(2.87, f1), chZ, 6);
      rod.castShadow = false;
      g.add(rod);
      const shade = cyl(0.07, 0.07, 0.16, m.lampWarm, chX, rel(2.54, f1), chZ, 6);
      shade.castShadow = false;
      g.add(shade);
      // 金珠顶饰（r=0.045 球面，底恰贴灯罩顶面无平行面近贴；杆穿珠心）
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), m.gold);
      bead.position.set(chX, rel(2.665, f1), chZ);
      bead.castShadow = false;
      g.add(bead);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), m.gold);
      finial.position.set(chX, rel(2.44, f1), chZ);
      finial.castShadow = false;
      g.add(finial);
      // 暖光晕（朝北，傍晚／夜晚显形）
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), m.halo);
      halo.position.set(chX, rel(2.54, f1), chZ);
      halo.rotation.y = Math.PI;
      halo.renderOrder = 9;
      halo.castShadow = false;
      halo.receiveShadow = false;
      g.add(halo);
    }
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
    // v19 P1-2：东西延至 ±3.675 齐平 3F 山墙外皮，消除东北/西北外转角竖向凹槽
    nsWall(g, -3.675, 7.35, -2.9, H, m.wall, winHoles("n2", f2), m.wallInner, 1);
    dressWallWindows(g, m, "n2", f2, "n", -2.9);
  }

  /* ---------- 2F 南墙（含工作室南外墙 z=0.40、v17 删正中窗改甜品招牌、左侧大厅方窗＋右侧阳台门） ---------- */
  {
    const g = makeGroup(G, "wall_2f_s", f2, H);
    const balconyDoorH = 1.87; // 顶 y=4.87，与全部圆润 2F 拱窗顶边齐平；拱顶半径 0.5，弹簧线 y=1.37
    const doorSpringY = balconyDoorH - 0.5; // 1.37
    const holes = [
      ...winHoles("s2", f2),
      { c0: 1.85, c1: 2.85, y0: 0, y1: balconyDoorH, roundTop: true }, // 卧室 A 拱顶法式阳台门 x=2.35
    ];
    // v19 P1-2：东端延至 +3.675 齐平 3F 山墙外皮，消除东南外转角竖向凹槽
    nsWall(g, -1.2, 4.875, 2.9, H, m.wall, holes, m.wallInner, -1);
    dressWallWindows(g, m, "s2", f2, "s", 2.9);
    // v17：门廊拱顶正上方实心墙面居中新增「奶油白花边圆形甜品招牌」（x=0.55，绝对 y=4.42）
    addDessertSignboard(g, m, 0.55, rel(4.42, f2), 2.9, 0.75);
    // 卧室 A 南拱顶法式阳台门：拱形内凹微蓝清玻璃（out=-0.030）＋鲜奶油白拱形外门套＋拱顶法式双开内框（v19 P0-4：已删拱顶上方残留直横过梁）
    const doorGlass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.98, balconyDoorH), 16), m.glass);
    placeOnWall(doorGlass, 2.35, balconyDoorH / 2, 2.9, "s", -0.03);
    doorGlass.renderOrder = 10;
    doorGlass.userData.glassLayer = "outer";
    doorGlass.castShadow = false;
    doorGlass.receiveShadow = false;
    g.add(doorGlass);
    // 拱形外门套（外宽 1.13，内宽 0.94，与窗框同做法；out +0.125，与原边柱同 z 面，边柱已并入门套不再单设；
    // 2026-12-11 系统性防闪：环背 z=3.025，距墙外皮 2.975 拉开 0.05（原 0.0965 只留 0.0215，近共面闪））
    const doorArchRing = archRingMesh(
      1.13, -balconyDoorH / 2, balconyDoorH / 2,
      0.94, -balconyDoorH / 2 + 0.03, balconyDoorH / 2 - 0.03,
      0.043, m.windowTrim,
    );
    placeOnWall(doorArchRing, 2.35, balconyDoorH / 2, 2.9, "s", 0.125);
    g.add(doorArchRing);
    // 法式双开门扇细内框：两侧竖挺止于弹簧线，中缝竖挺伸入拱顶（顶 y=1.82，距拱内缘 ≥0.03），
    // 横档改到弹簧线 y=1.37＋底档 y=0.038；一对浅金门把居中于 z=2.904，零共面
    const doorSideStileH = doorSpringY - 0.028; // 1.342
    for (const x of [1.88, 2.82]) {
      g.add(box(0.024, doorSideStileH, 0.018, m.windowTrim, x, 0.028 + doorSideStileH / 2, 2.904, false));
    }
    const doorCentreStileH = 1.82 - 0.028; // 1.792，伸入拱顶
    g.add(box(0.024, doorCentreStileH, 0.018, m.windowTrim, 2.35, 0.028 + doorCentreStileH / 2, 2.904, false));
    for (const y of [0.038, doorSpringY]) {
      g.add(box(0.916, 0.024, 0.018, m.windowTrim, 2.35, y, 2.904, false));
    }
    for (const dx of [-0.045, 0.045]) {
      g.add(box(0.014, 0.09, 0.016, m.gold, 2.35 + dx, 0.92, 2.922, false));
    }
    // 工作室南外墙 z=0.40（x -3.60~-1.20）：全高实心外墙＋石膏线框浮雕（北侧室内面分拆香草奶白）
    // P1-5：线框关投影；P2-1：内衬板外移至距 trim 框面 0.025H（中心 z 0.545，背面 0.535，与框面 0.51 拉开 0.025）
    // v19 P1-2：西端收至 -3.525 紧顶 2F 西墙内皮，与 wall_2f_w(z 至 0.475) 齐平交角零重叠
    const studioSouthWall = box(2.325, H, 0.15, m.wall, -2.3625, H / 2, 0.4);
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
    // v19 P1-2：z 收至 ±2.825 紧顶南北外墙内皮，消除东南/东北角凹槽与半截竖条错觉
    ewWall(g, 3.6, -2.825, 2.825, H, m.wall, winHolesEW("e2", f2), m.wallInner, -1);
    dressWallWindows(g, m, "e2", f2, "e", 0, 3.6);
    // 书房东室内暖光壁灯（墙面 x=3.525，朝西向室内）
    dressLantern(g, m, 3.525, rel(4.6, f2), -2.4, "w");
  }
  {
    const g = makeGroup(G, "wall_2f_w", f2, H);
    // v19 P1-2：北端收至 -2.825 紧顶北墙内皮，南端延至 0.475 齐平工作室南外墙外皮
    ewWall(g, -3.6, -2.825, 0.475, H, m.wall, winHolesEW("w2", f2), m.wallInner, 1);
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
    // 茶室改造第 3 步：顶棚做减法——7×3 细密格栅精简为 3 根较粗顺坡主梁（对齐下方立挺／门心 x=0.45/1.8/3.05）＋1 根居中横梁，屋顶透亮大方
    for (const bx of [0.45, 1.8, 3.05]) {
      const beam = box(0.06, 0.05, slopeLen, m.windowTrim, bx, cy + 0.03, cz);
      beam.rotation.x = -ang;
      beam.castShadow = false;
      g.add(beam);
    }
    {
      const cross = box(tr.x1 - tr.x0, 0.05, 0.06, m.windowTrim, cx, rel(tr.yNorth + rise / 2, f2) + 0.03, tr.z0 + run / 2);
      cross.rotation.x = -ang;
      cross.castShadow = false;
      g.add(cross);
    }
    // 茶室改造第 3 步：屋顶北沿檐底奶油白圆弧花边挂落（小扁圆珠，呼应正面甜品屋蕾丝花边；贴檐底、离北玻璃 0.02）
    {
      const lacePts: [number, number, number][] = [];
      for (let i = 0; i < 12; i++) lacePts.push([0.15 + i * 0.3, rel(tr.yNorth, f2) - 0.1, tr.z0 - 0.07]);
      const lace = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), m.windowTrim, lacePts.length);
      const m4 = new THREE.Matrix4();
      lacePts.forEach((p, i) => {
        m4.makeScale(1, 0.8, 1);
        m4.setPosition(p[0], p[1], p[2]);
        lace.setMatrixAt(i, m4);
      });
      lace.castShadow = false;
      g.add(lace);
    }
    // 四边压条：南/北水平（南压条贴 2F 北墙外皮作泛水），东西顺坡
    // 茶室改造：压条改鲜奶油白，并各加一层 0.04 厚、宽出 0.03 的阶梯线脚（双层檐口）
    const southTrim = box(tr.x1 - tr.x0 + 0.06, 0.07, 0.07, m.windowTrim, cx, rel(tr.ySouth, f2), tr.z1 - WALL_T / 2);
    southTrim.castShadow = false;
    g.add(southTrim);
    const southTrim2 = box(tr.x1 - tr.x0 + 0.06, 0.04, 0.13, m.windowTrim, cx, rel(tr.ySouth, f2) - 0.055, tr.z1 - WALL_T / 2);
    southTrim2.castShadow = false;
    g.add(southTrim2);
    const northTrim = box(tr.x1 - tr.x0 + 0.06, 0.07, 0.07, m.windowTrim, cx, rel(tr.yNorth, f2), tr.z0);
    northTrim.castShadow = false;
    g.add(northTrim);
    const northTrim2 = box(tr.x1 - tr.x0 + 0.06, 0.04, 0.13, m.windowTrim, cx, rel(tr.yNorth, f2) - 0.055, tr.z0);
    northTrim2.castShadow = false;
    g.add(northTrim2);
    for (const x of [tr.x0, tr.x1]) {
      const side = box(0.07, 0.07, slopeLen, m.windowTrim, x, cy, cz);
      side.rotation.x = -ang;
      side.castShadow = false;
      g.add(side);
      const side2 = box(0.13, 0.04, slopeLen, m.windowTrim, x, cy - 0.0547, cz + 0.0061);
      side2.rotation.x = -ang;
      side2.castShadow = false;
      g.add(side2);
    }
    // v19 P0-3：东西三角玻璃封头（双面 m.glass）＋底边/南立柱/中棂鲜奶油白细压条框，彻底封严两侧三角口
    const zSouthFace = tr.z1 - WALL_T / 2;
    const cheekRun = zSouthFace - tr.z0;
    const cheekCz = (tr.z0 + zSouthFace) / 2;
    for (const x of [tr.x0, tr.x1]) {
      const s = new THREE.Shape();
      // shape x = -z_world（rotation.y=π/2 后 z_world=-x_shape），y 相对 f2
      s.moveTo(-tr.z0, 0);
      s.lineTo(-zSouthFace, 0);
      s.lineTo(-zSouthFace, rise);
      s.closePath();
      const cheek = new THREE.Mesh(new THREE.ShapeGeometry(s), m.glass);
      cheek.rotation.y = Math.PI / 2;
      cheek.position.set(x, 0, 0);
      cheek.renderOrder = 10;
      cheek.castShadow = false;
      g.add(cheek);
      // 底边水平压条（紧贴墙顶 y=3.00）
      g.add(box(0.05, 0.04, cheekRun, m.windowTrim, x, 0.02, cheekCz, false));
      // 南端竖向封边立柱（贴 2F 北墙外皮 z=-2.975）
      g.add(box(0.05, rise, 0.045, m.windowTrim, x, rise / 2, zSouthFace, false));
      // 中部竖向细格栅（强化三角玻璃封头可视封闭感；x 加宽至 0.04，离玻璃 0.02 防屏闪）
      g.add(box(0.04, rise * 0.5, 0.032, m.windowTrim, x, rise * 0.25, cheekCz, false));
    }
    // 小圆珠：北沿＋东西顺坡边（花房语汇）；茶室改造：改鲜奶油白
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
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 6, 4), m.windowTrim, pts.length);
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
    // v19 P1-2：3F 东檐底线脚延至 ±2.975 与南北山墙外皮齐平收口（y 5.90~5.98）
    g.add(box(0.08, 0.08, 5.95, m.windowTrim, 3.715, 0.39, 0, false));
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
