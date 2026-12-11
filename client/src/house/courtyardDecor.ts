import * as THREE from "three";
import { box, cyl, type Materials } from "./materials";
import { FURNITURE_COLORS } from "./furnitureConfig";
import type { GroupMap } from "./shell";

/**
 * 庭院精装与法式花园（courtyard_decor）：
 * 参考 IMG_0316 2.JPG 的轻盈繁花庭院——
 * - 4 棵纤细枝干繁花树（InstancedMesh 微缩花簇＋橄榄小叶，告别臃肿大圆球）
 * - 右侧硬质平台法式粉白条纹遮阳伞＋雕花茶桌＋4 把蝴蝶结软垫餐椅＋双层甜品架
 * - 门廊与院门两侧 4 尊法式修剪球形盆景（Topiary Urns）
 * - 庭院草坪边缘点缀低矮绣球花丛
 * 全件植物与小装饰 castShadow = false，平行面间距 ≥ 0.028 严守防闪门禁。
 */
export function buildCourtyardDecor(m: Materials): { groups: GroupMap; extraMaterials: THREE.Material[] } {
  const G: GroupMap = {};
  const g = new THREE.Group();
  g.name = "courtyard_decor";
  g.userData = { fullH: 1, baseY: 0 };
  G.courtyard_decor = g;

  const extraMaterials: THREE.Material[] = [];
  const mkMat = (color: number, roughness = 0.82, metalness = 0.0) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    extraMaterials.push(mat);
    return mat;
  };

  const barkMat = mkMat(FURNITURE_COLORS.walnutSoft, 0.9);
  const blossomCream = mkMat(0xfff5ee, 0.85);
  const blossomPink = mkMat(0xf4becb, 0.85);
  const leafOlive = mkMat(FURNITURE_COLORS.oliveLeaf, 0.88);
  const leafMint = mkMat(FURNITURE_COLORS.mintFoliage, 0.88);
  const urnStone = mkMat(0xf3eadc, 0.8);
  const cushionPink = mkMat(FURNITURE_COLORS.blushPink, 0.85);
  const cakeGold = mkMat(FURNITURE_COLORS.brassAntique, 0.4, 0.25);

  /* ---------- 1. 4 棵纤细法式繁花庭院树（InstancedMesh 细腻花枝） ---------- */
  const treeSpecs: { x: number; z: number; h: number; r: number; seed: number }[] = [
    { x: -5.45, z: -5.75, h: 2.35, r: 0.95, seed: 11 },
    { x: 4.55, z: -5.65, h: 2.15, r: 0.85, seed: 23 },
    { x: -5.45, z: 5.85, h: 2.25, r: 0.9, seed: 37 },
    { x: 4.65, z: 1.85, h: 2.05, r: 0.8, seed: 53 },
  ];

  const creamPts: [number, number, number, number][] = [];
  const pinkPts: [number, number, number, number][] = [];
  const leafPts: [number, number, number, number][] = [];

  for (const t of treeSpecs) {
    // 纤细主干（底部略粗，顶部自然收细）
    const trunk = cyl(0.055, 0.095, t.h * 0.56, barkMat, t.x, t.h * 0.28, t.z, 8);
    trunk.castShadow = true;
    g.add(trunk);

    // 3 根分叉斜枝，撑起轻盈舒展树冠（参考 IMG_0316 2.JPG）
    const branchAngles = [0.2, 2.3, 4.35];
    const branchTips: [number, number, number][] = [[t.x, t.h * 0.88, t.z]];
    branchAngles.forEach((ang, idx) => {
      const len = t.h * (0.34 + (idx % 2) * 0.06);
      const tilt = 0.52 + (idx % 2) * 0.1;
      const bx = t.x + Math.cos(ang) * len * Math.sin(tilt) * 0.5;
      const bz = t.z + Math.sin(ang) * len * Math.sin(tilt) * 0.5;
      const by = t.h * 0.48 + len * Math.cos(tilt) * 0.5;
      const br = cyl(0.028, 0.045, len, barkMat, bx, by, bz, 6);
      br.rotation.z = -Math.cos(ang) * tilt;
      br.rotation.x = Math.sin(ang) * tilt;
      br.castShadow = false;
      g.add(br);
      branchTips.push([
        t.x + Math.cos(ang) * len * Math.sin(tilt),
        t.h * 0.48 + len * Math.cos(tilt),
        t.z + Math.sin(ang) * len * Math.sin(tilt),
      ]);
    });

    // 围绕树梢与分叉点散布细碎花团＋嫩绿小叶（确定性伪随机，构建稳定）
    let s = t.seed;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (const [cx, cy, cz] of branchTips) {
      for (let i = 0; i < 16; i++) {
        const a = rand() * Math.PI * 2;
        const elev = (rand() - 0.35) * Math.PI * 0.75;
        const dist = (0.14 + rand() * 0.42) * t.r;
        const px = cx + Math.cos(a) * Math.cos(elev) * dist;
        const py = cy + Math.sin(elev) * dist * 0.72 + 0.12;
        const pz = cz + Math.sin(a) * Math.cos(elev) * dist;
        const sc = 0.75 + rand() * 0.65;
        const pick = i % 3;
        if (pick === 0) creamPts.push([px, py, pz, sc]);
        else if (pick === 1) pinkPts.push([px, py, pz, sc * 0.92]);
        else leafPts.push([px, py - 0.04, pz, sc * 1.05]);
      }
    }
  }

  const addInstancedSpheres = (
    pts: [number, number, number, number][],
    r: number,
    mat: THREE.Material,
  ) => {
    if (!pts.length) return;
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 7, 5), mat, pts.length);
    const m4 = new THREE.Matrix4();
    pts.forEach(([x, y, z, sc], i) => {
      m4.makeScale(sc * 1.1, sc * 0.82, sc * 1.05);
      m4.setPosition(x, y, z);
      im.setMatrixAt(i, m4);
    });
    im.castShadow = false;
    im.receiveShadow = true;
    g.add(im);
  };
  addInstancedSpheres(creamPts, 0.095, blossomCream);
  addInstancedSpheres(pinkPts, 0.088, blossomPink);
  addInstancedSpheres(leafPts, 0.092, leafOlive);

  /* ---------- 2. 右侧硬质平台：粉白条纹遮阳伞＋法式下午茶桌椅 ---------- */
  {
    const px = 3.35, pz = 5.55, floorY = 0.05;
    // 遮阳伞立柱＋底座（顶面 0.085 离地坪 0.05 有 0.035 间距）
    g.add(cyl(0.24, 0.28, 0.04, urnStone, px, floorY + 0.02, pz, 16));
    const pole = cyl(0.032, 0.036, 2.12, m.windowTrim, px, floorY + 1.1, pz, 10);
    pole.castShadow = false;
    g.add(pole);

    // 10 瓣粉白交替遮阳伞顶（带轻微弧垂与顶部圆珠）
    const panels = 10;
    const umbrellaR = 1.02;
    const apexY = floorY + 2.24;
    const eaveY = floorY + 1.88;
    for (let i = 0; i < panels; i++) {
      const a0 = (i / panels) * Math.PI * 2;
      const a1 = ((i + 1) / panels) * Math.PI * 2;
      const geo = new THREE.BufferGeometry();
      const verts = new Float32Array([
        px, apexY, pz,
        px + Math.cos(a0) * umbrellaR, eaveY, pz + Math.sin(a0) * umbrellaR,
        px + Math.cos(a1) * umbrellaR, eaveY, pz + Math.sin(a1) * umbrellaR,
      ]);
      geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
      geo.computeVertexNormals();
      const mat = i % 2 === 0 ? m.awningPink : m.windowTrim;
      // DoubleSide 伞瓣从下往上看也有暖色面
      const panelMat = mat.clone();
      panelMat.side = THREE.DoubleSide;
      extraMaterials.push(panelMat);
      const tri = new THREE.Mesh(geo, panelMat);
      tri.castShadow = false;
      tri.receiveShadow = true;
      g.add(tri);
    }
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), cakeGold);
    finial.position.set(px, apexY + 0.04, pz);
    finial.castShadow = false;
    g.add(finial);

    // 法式圆茶桌（高 0.62，直径 0.96）
    g.add(cyl(0.48, 0.46, 0.045, m.windowTrim, px, floorY + 0.62, pz, 20));
    g.add(cyl(0.06, 0.08, 0.56, m.windowTrim, px, floorY + 0.32, pz, 12));
    // 桌上双层点心架＋茶壶＋两只茶杯
    const tY = floorY + 0.6425;
    g.add(cyl(0.14, 0.14, 0.018, urnStone, px + 0.14, tY + 0.04, pz - 0.1, 14));
    g.add(cyl(0.09, 0.09, 0.016, urnStone, px + 0.14, tY + 0.13, pz - 0.1, 14));
    g.add(cyl(0.012, 0.016, 0.16, cakeGold, px + 0.14, tY + 0.085, pz - 0.1, 8));
    // 马卡龙小圆点
    for (const [dx, dz, col] of [[-0.04, 0.02, blossomPink], [0.05, -0.02, blossomCream], [0.01, 0.04, leafMint]] as const) {
      const mac = cyl(0.028, 0.028, 0.022, col, px + 0.14 + dx, tY + 0.062, pz - 0.1 + dz, 8);
      mac.castShadow = false;
      g.add(mac);
    }
    const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), urnStone);
    teapot.position.set(px - 0.15, tY + 0.068, pz + 0.08);
    teapot.castShadow = false;
    g.add(teapot);

    // 4 把法式圆背餐椅（环绕圆桌）
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI * 0.25 + (i * Math.PI) / 2;
      const cx = px + Math.cos(ang) * 0.72;
      const cz = pz + Math.sin(ang) * 0.72;
      const chair = new THREE.Group();
      chair.position.set(cx, floorY, cz);
      chair.rotation.y = -ang + Math.PI / 2;
      // 座框＋粉软垫
      chair.add(cyl(0.18, 0.17, 0.035, m.windowTrim, 0, 0.38, 0, 14));
      const pad = cyl(0.155, 0.16, 0.036, cushionPink, 0, 0.422, 0, 14);
      pad.castShadow = false;
      chair.add(pad);
      // 4 根细腿
      for (const [lx, lz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]] as const) {
        const leg = cyl(0.016, 0.012, 0.37, m.windowTrim, lx, 0.185, lz, 6);
        leg.castShadow = false;
        chair.add(leg);
      }
      // 圆拱镂空椅背
      const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 18), m.windowTrim);
      backRing.position.set(0, 0.63, -0.15);
      backRing.castShadow = false;
      chair.add(backRing);
      for (const sx of [-0.12, 0.12]) {
        const post = cyl(0.014, 0.014, 0.24, m.windowTrim, sx, 0.5, -0.15, 6);
        post.castShadow = false;
        chair.add(post);
      }
      g.add(chair);
    }
  }

  /* ---------- 3. 4 尊法式修剪球形盆景（门廊＋院门两侧） ---------- */
  for (const [ux, uz] of [
    [-0.58, 3.65], [1.68, 3.65],
    [-0.58, 6.72], [1.68, 6.72],
  ] as const) {
    g.add(cyl(0.16, 0.12, 0.06, urnStone, ux, 0.055, uz, 12));
    g.add(cyl(0.08, 0.1, 0.14, urnStone, ux, 0.155, uz, 12));
    g.add(cyl(0.2, 0.13, 0.16, urnStone, ux, 0.305, uz, 12));
    const stem = cyl(0.025, 0.03, 0.32, barkMat, ux, 0.54, uz, 6);
    stem.castShadow = false;
    g.add(stem);
    const ball1 = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), leafOlive);
    ball1.position.set(ux, 0.68, uz);
    ball1.castShadow = false;
    g.add(ball1);
    const ball2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 9, 7), leafMint);
    ball2.position.set(ux, 0.94, uz);
    ball2.castShadow = false;
    g.add(ball2);
    // 点缀 3 朵小红粉小花
    for (const [dx, dy, dz] of [[0.14, 0.72, 0.06], [-0.12, 0.66, 0.1], [0.06, 0.96, 0.09]] as const) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), blossomPink);
      fl.position.set(ux + dx, dy, uz + dz);
      fl.castShadow = false;
      g.add(fl);
    }
  }

  /* ---------- 4. 前院草坪低矮法式绣球花丛 ---------- */
  const bushCoords: [number, number][] = [
    [-5.8, 2.6], [-5.8, 3.5], [4.75, 3.4], [4.75, 4.1],
    [-2.0, 6.6], [2.4, 6.75], [-4.8, 6.65],
  ];
  const bushLeaves: [number, number, number, number][] = [];
  const bushBlooms: [number, number, number, number][] = [];
  for (const [bx, bz] of bushCoords) {
    bushLeaves.push([bx, 0.14, bz, 1.35], [bx + 0.18, 0.12, bz - 0.1, 1.05], [bx - 0.16, 0.12, bz + 0.12, 1.1]);
    bushBlooms.push([bx + 0.05, 0.24, bz + 0.06, 0.75], [bx - 0.1, 0.22, bz - 0.04, 0.68]);
  }
  addInstancedSpheres(bushLeaves, 0.16, leafOlive);
  addInstancedSpheres(bushBlooms, 0.09, blossomPink);

  return { groups: G, extraMaterials };
}
