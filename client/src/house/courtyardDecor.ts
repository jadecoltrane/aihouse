import * as THREE from "three";
import { FURNITURE_COLORS, SEAT_HEIGHTS } from "./furnitureConfig";
import { box, cyl, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 阶段三 · 庭院软装与法式绿化（courtyardDecor.ts）。
 * 验收要点（design-framework-v0.4.0.pdf 阶段三）：
 * - 东南硬质活动平台（x 2.2~4.5, z 4.7~6.4，铺装顶 y=0.05）：法式会议圆餐桌＋
 *   4 把户外法式餐椅（Work_Meeting 4 座）＋遮阳伞杆垂直居中穿过餐桌中心＋下午茶点心；
 * - 树木自然入土且完全位于草坪内（无悬浮圆盘底座、不压砖草交界线）；
 * - 地砖上无无盆灌木（硬地边缘仅用奶油白陶盆装盆点缀），玻璃房周边无挡路花坛；
 * - 返回组 furn_courtyard，在 index.ts 中与 courtyard 同显隐合并，零额外 Draw call。
 */

function addOutdoorChair(
  parent: THREE.Group,
  frameMat: THREE.Material,
  seatMat: THREE.Material,
  x: number,
  yBase: number,
  z: number,
  rotY: number,
) {
  const ch = new THREE.Group();
  ch.position.set(x, yBase, z);
  ch.rotation.y = rotY;
  const sh = SEAT_HEIGHTS.chair; // 0.34
  const legH = sh - 0.04;
  for (const dx of [-0.14, 0.14]) {
    for (const dz of [-0.14, 0.14]) {
      const leg = cyl(0.016, 0.013, legH, frameMat, dx, legH / 2, dz, 7);
      leg.castShadow = false;
      ch.add(leg);
    }
  }
  // 座面＋软垫（顶面精确 y = sh = 0.34）
  ch.add(box(0.34, 0.036, 0.34, frameMat, 0, sh - 0.046, 0, false));
  ch.add(box(0.3, 0.032, 0.3, seatMat, 0, sh - 0.016, 0, false));
  // 法式圆拱靠背（沿 -z 侧，椅子正面朝 +z）
  for (const dx of [-0.14, 0.14]) {
    const post = cyl(0.014, 0.014, 0.34, frameMat, dx, sh + 0.16, -0.145, 6);
    post.castShadow = false;
    ch.add(post);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 7, 14, Math.PI), frameMat);
  arch.position.set(0, sh + 0.32, -0.145);
  arch.castShadow = false;
  ch.add(arch);
  ch.add(box(0.28, 0.03, 0.024, frameMat, 0, sh + 0.18, -0.145, false));
  parent.add(ch);
}

/** 法式庭院花树（参考 IMG_0316.JPG 右侧奶油白花树）：树干自然入土（y=0），无悬浮底座，树冠蓬松自然。 */
function addFloweringTree(
  parent: THREE.Group,
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  blossomMat: THREE.Material,
  x: number,
  z: number,
  scale = 1,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  // 自然入土主树干（底 y=0 嵌入草坪，无圆盘底座）＋2 根斜枝
  const trunk = cyl(0.065, 0.105, 1.35, trunkMat, 0, 0.675, 0, 9);
  trunk.castShadow = true;
  g.add(trunk);

  const b1 = cyl(0.032, 0.052, 0.62, trunkMat, 0.16, 1.32, 0.08, 7);
  b1.rotation.z = -0.52;
  b1.rotation.x = 0.2;
  b1.castShadow = false;
  g.add(b1);

  const b2 = cyl(0.03, 0.048, 0.56, trunkMat, -0.15, 1.26, -0.09, 7);
  b2.rotation.z = 0.48;
  b2.rotation.x = -0.22;
  b2.castShadow = false;
  g.add(b2);

  // 蓬松多层叶冠（球体曲面，不共面，不投阴影以防条纹阴影 acne）
  const leafClumps: [number, number, number, number][] = [
    [0, 1.82, 0, 0.52],
    [-0.34, 1.58, 0.18, 0.38],
    [0.36, 1.64, -0.14, 0.4],
    [0.14, 1.56, 0.34, 0.35],
    [-0.2, 1.66, -0.3, 0.36],
  ];
  for (const [lx, ly, lz, r] of leafClumps) {
    const lf = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), leafMat);
    lf.scale.set(1.12, 0.86, 1.08);
    lf.position.set(lx, ly, lz);
    lf.castShadow = false;
    g.add(lf);
  }

  // 外层点缀粉白／奶油白花簇
  const blossomClumps: [number, number, number, number][] = [
    [0.05, 2.08, 0.06, 0.26],
    [-0.42, 1.72, 0.26, 0.22],
    [0.46, 1.76, -0.1, 0.23],
    [0.24, 1.7, 0.4, 0.21],
    [-0.26, 1.82, -0.34, 0.22],
    [0.32, 1.94, 0.22, 0.2],
    [-0.3, 1.96, 0.05, 0.21],
  ];
  for (const [bx, by, bz, r] of blossomClumps) {
    const bl = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), blossomMat);
    bl.scale.set(1.1, 0.85, 1.05);
    bl.position.set(bx, by, bz);
    bl.castShadow = false;
    g.add(bl);
  }

  parent.add(g);
}

/** 草坪自然低矮开花灌木（严格仅置于草坪区，绝不放地砖上）。 */
function addLawnShrub(
  parent: THREE.Group,
  leafMat: THREE.Material,
  flowerMat: THREE.Material,
  x: number,
  z: number,
  scale = 1,
) {
  const g = new THREE.Group();
  g.position.set(x, 0.025, z);
  g.scale.setScalar(scale);
  for (const [dx, dy, dz, r] of [
    [0, 0.18, 0, 0.22],
    [-0.16, 0.14, 0.08, 0.16],
    [0.16, 0.15, -0.06, 0.17],
  ] as const) {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), leafMat);
    bush.scale.set(1.15, 0.82, 1.1);
    bush.position.set(dx, dy, dz);
    bush.castShadow = false;
    g.add(bush);
  }
  for (const [fx, fy, fz] of [[-0.08, 0.3, 0.12], [0.1, 0.28, 0.08], [0.02, 0.33, -0.06]] as const) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 4), flowerMat);
    fl.position.set(fx, fy, fz);
    fl.castShadow = false;
    g.add(fl);
  }
  parent.add(g);
}

/** 奶油白陶盆装饰绿植（用于门廊/院门硬地边缘，绝不无盆摆地砖）。 */
function addEntryPot(
  parent: THREE.Group,
  potMat: THREE.Material,
  soilMat: THREE.Material,
  leafMat: THREE.Material,
  flowerMat: THREE.Material,
  x: number,
  yBase: number,
  z: number,
) {
  const pot = cyl(0.13, 0.095, 0.22, potMat, x, yBase + 0.11, z, 10);
  pot.castShadow = false;
  parent.add(pot);
  const rim = cyl(0.145, 0.135, 0.036, potMat, x, yBase + 0.22, z, 10);
  rim.castShadow = false;
  parent.add(rim);
  const soil = cyl(0.115, 0.115, 0.028, soilMat, x, yBase + 0.23, z, 10);
  soil.castShadow = false;
  parent.add(soil);
  const bush = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), leafMat);
  bush.scale.set(1.05, 1.12, 1.05);
  bush.position.set(x, yBase + 0.39, z);
  bush.castShadow = false;
  parent.add(bush);
  for (const [dx, dy, dz] of [[-0.08, 0.46, 0.08], [0.09, 0.43, 0.05], [0, 0.52, -0.05]] as const) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 4), flowerMat);
    fl.position.set(x + dx, yBase + dy, z + dz);
    fl.castShadow = false;
    parent.add(fl);
  }
}

export function buildCourtyardDecor(m: Materials): { groups: GroupMap; materials: THREE.Material[] } {
  const G: GroupMap = {};
  const g = new THREE.Group();
  g.name = "furn_courtyard";
  g.userData = { fullH: 1, baseY: 0 };
  G.furn_courtyard = g;

  const mk = (color: number, roughness = 0.84) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const creamMat = mk(FURNITURE_COLORS.creamPaint, 0.72);
  const oakMat = mk(FURNITURE_COLORS.honeyOak, 0.78);
  const trunkMat = mk(FURNITURE_COLORS.warmWalnut, 0.88);
  const cushionMat = mk(FURNITURE_COLORS.blushRose, 0.88);
  const canopyPink = mk(FURNITURE_COLORS.dustyPink, 0.8);
  const canopyCream = mk(FURNITURE_COLORS.creamSoft, 0.78);
  const blossomPink = mk(FURNITURE_COLORS.blossomPink, 0.85);
  const blossomCream = mk(FURNITURE_COLORS.blossomCream, 0.85);
  const sageLeaf = mk(FURNITURE_COLORS.sageGreen, 0.88);

  const materials: THREE.Material[] = [
    creamMat, oakMat, trunkMat, cushionMat, canopyPink, canopyCream,
    blossomPink, blossomCream, sageLeaf,
  ];

  /* ========================================================================
   * 1. 东南硬质活动平台会议餐桌＋居中遮阳伞＋4 把法式餐椅（x 2.2~4.5, z 4.7~6.4）
   * ======================================================================== */
  {
    const cx = 3.35, cz = 5.55, yFloor = 0.05;
    // 遮阳伞石底座（y 0.05~0.12）
    const uBase = cyl(0.22, 0.25, 0.07, m.stone, cx, yFloor + 0.035, cz, 12);
    uBase.castShadow = false;
    g.add(uBase);
    // 圆餐桌（高 0.56，顶面 y = 0.61，半径 0.56）
    const tblTop = cyl(0.56, 0.56, 0.048, oakMat, cx, yFloor + 0.536, cz, 20);
    tblTop.castShadow = true;
    g.add(tblTop);
    const tblApron = cyl(0.46, 0.46, 0.045, creamMat, cx, yFloor + 0.49, cz, 16);
    tblApron.castShadow = false;
    g.add(tblApron);
    // 4 条法式桌腿（略内缩，避开中心伞杆）
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = cyl(0.024, 0.018, 0.5, creamMat, cx + 0.36 * Math.cos(a), yFloor + 0.25, cz + 0.36 * Math.sin(a), 8);
      leg.castShadow = false;
      g.add(leg);
    }

    // 遮阳伞杆：垂直居中穿过餐桌中心 (cx, cz)（y 0.12 → 2.38）
    const pole = cyl(0.026, 0.028, 2.26, oakMat, cx, yFloor + 1.25, cz, 10);
    pole.castShadow = true;
    g.add(pole);
    // 遮阳伞 8 瓣粉白交替条纹伞顶（底沿 y=1.96，伞顶 y=2.36，半径 1.12）
    const segs = 8;
    const uR = 1.12, uH = 0.42, uBaseY = yFloor + 1.94;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const segGeo = new THREE.ConeGeometry(uR, uH, 3, 1, false, a0, (Math.PI * 2) / segs);
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? canopyPink : canopyCream);
      seg.position.set(cx, uBaseY + uH / 2, cz);
      seg.castShadow = false; // 薄伞面不投阴影，防条纹 acne
      seg.receiveShadow = true;
      g.add(seg);
    }
    // 伞顶奶油白圆珠顶饰
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), creamMat);
    finial.position.set(cx, uBaseY + uH + 0.035, cz);
    finial.castShadow = false;
    g.add(finial);

    // 4 把法式户外餐椅（均匀分布在桌周东北/东南/西南/西北，留足 Work_Meeting 4 个 slot）
    const chairAngles = [
      Math.PI * 0.25, // 东南 (+x, +z)
      Math.PI * 0.75, // 西南 (-x, +z)
      Math.PI * 1.25, // 西北 (-x, -z)
      Math.PI * 1.75, // 东北 (+x, -z)
    ];
    for (const a of chairAngles) {
      const chX = cx + 0.84 * Math.cos(a);
      const chZ = cz + 0.84 * Math.sin(a);
      // 椅子正面朝 +z，指向桌心 (cx - chX, cz - chZ)
      const rotY = Math.atan2(cx - chX, cz - chZ);
      addOutdoorChair(g, creamMat, cushionMat, chX, yFloor, chZ, rotY);
    }

    // 桌面下午茶点心（绕开中心伞杆）
    const teaPlate = cyl(0.12, 0.11, 0.03, canopyCream, cx + 0.26, yFloor + 0.575, cz - 0.14, 12);
    teaPlate.castShadow = false;
    g.add(teaPlate);
    const cake = cyl(0.075, 0.08, 0.06, cushionMat, cx + 0.26, yFloor + 0.62, cz - 0.14, 10);
    cake.castShadow = false;
    g.add(cake);
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), canopyCream);
    pot.position.set(cx - 0.24, yFloor + 0.61, cz + 0.14);
    pot.castShadow = false;
    g.add(pot);
  }

  /* ========================================================================
   * 2. 庭院树木（严格自然入土、完全位于草坪内、远离围栏与铺装交界线）
   * ======================================================================== */
  // 东南前院草坪（右侧平台东侧草坪，参考 IMG_0316.JPG 右侧奶油白花树）
  addFloweringTree(g, trunkMat, sageLeaf, blossomCream, 4.92, 6.42, 0.96);
  // 西南前院草坪（喷泉 (-3.35, 5.55, r=1.0) 西侧开阔草坪）
  addFloweringTree(g, trunkMat, sageLeaf, blossomPink, -5.42, 5.95, 1.04);
  // 西北后院草坪（呼应花架长椅）
  addFloweringTree(g, trunkMat, m.leaf, blossomCream, -5.15, -5.55, 1.0);
  // 东北角草坪（茶室东北侧，远离北围栏 z=-6.85 与东围栏 x=5.35）
  addFloweringTree(g, trunkMat, sageLeaf, blossomPink, 4.58, -5.95, 0.92);

  /* ========================================================================
   * 3. 草坪开花灌木丛（仅落草坪，绝不碰地砖）＋门口成对陶盆绿植
   * ======================================================================== */
  addLawnShrub(g, m.mintLeaf, blossomPink, -5.75, 4.55, 0.95);
  addLawnShrub(g, sageLeaf, blossomCream, -5.65, 2.35, 0.9);
  addLawnShrub(g, m.mintLeaf, blossomPink, 4.72, 3.65, 0.88);
  addLawnShrub(g, sageLeaf, blossomCream, 4.65, -2.05, 0.85);
  addLawnShrub(g, m.mintLeaf, blossomPink, -3.55, -6.15, 0.92);
  addLawnShrub(g, sageLeaf, blossomCream, 3.45, -6.2, 0.88);

  // 入户院门内侧草坪边缘成对奶油白陶盆（装盆，不挡主道 x -0.25~1.35）
  addEntryPot(g, creamMat, trunkMat, m.mintLeaf, m.shutterPink, -0.52, 0.025, 6.72);
  addEntryPot(g, creamMat, trunkMat, m.mintLeaf, m.shutterPink, 1.62, 0.025, 6.72);
  // 主门平台两侧边缘陶盆（落平台顶 y=0.49，不挡门扇 x 0.025~1.075）
  addEntryPot(g, creamMat, trunkMat, sageLeaf, m.shutterPink, -0.05, 0.49, 3.35);
  addEntryPot(g, creamMat, trunkMat, sageLeaf, m.shutterPink, 1.15, 0.49, 3.35);

  return { groups: G, materials };
}
