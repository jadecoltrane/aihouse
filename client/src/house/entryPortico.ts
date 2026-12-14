import * as T from "three";
import { archShape, box, cyl, projectPitchedRoof, type Materials } from "./materials";
import { DOOR_H } from "./villaConfig";

const cx = 0.55, z = 2.9;
type Outline = readonly (readonly [number, number])[];

/**
 * 优雅法式海滨庄园拱券柱廊门厅（柔化替代原厚重罗马柱＋三角形山花门头）：
 *  - 纤细洁白法式圆柱＋雕花柱头与精致小方基座，与左侧弧形法式花房廊柱风格完全统一
 *  - 正面及东西两侧三面优雅法式圆拱券＋浮雕拱心石，通透轻盈
 *  - 洁白顶板吊顶（不发棕）＋覆盆子玫瑰粉坡顶雨篷与瓷白檐口线脚
 *  - 保持门厅占地与悬吊门灯/双扇法式拱门无缝衔接
 */
export function addEntryPortico(g: T.Group, m: Materials) {
  const paint = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.62 });
  const white = m.windowTrim;
  const cream = m.trim; // Same warm ivory as the entrance steps and urns.
  const petal = paint(0xfde6ef);
  const pearl = m.gold;
  // 主门下半门板与雕花/门把（主人 2026-12-14 南法配色）：门板浅干枯
  // 玫瑰米粉，雕花板框与门把哑光香槟金；只用在门扇本体，不动 m.gold 全局。
  const rosePanel = paint(0xe8cfcb);
  const champagne = new T.MeshStandardMaterial({ color: 0xd4ba90, roughness: 0.45, metalness: 0.5 });

  function add(name: string, mesh: T.Mesh) {
    mesh.name = "entry_" + name;
    mesh.castShadow = false;
    mesh.receiveShadow = mesh.material !== m.glass;
    g.add(mesh);
    return mesh;
  }
  function part(name: string, geo: T.BufferGeometry, mat: T.Material, x: number, y: number, depth: number) {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, depth);
    return add(name, mesh);
  }
  const slab = (name: string, w: number, h: number, d: number, mat: T.Material, x: number, y: number, depth: number) =>
    add(name, box(w, h, d, mat, x, y, depth, false));

  // 1. 纤细洁白法式圆柱（前排两根主柱＋靠墙两根壁柱），彻底告别粗笨土黄罗马柱
  const colSpan = 0.82;
  const frontZ = 3.765;
  const backZ = 2.995;
  const springY = 1.88;
  const entablatureY = 2.46;

  const turned = (name: string, points: Outline, mat: T.Material, x: number, depth: number) =>
    part(name, new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), 18), mat, x, 0, depth);

  for (const s of [-1, 1]) {
    const x = cx + s * colSpan;
    // 前排独立法式圆廊柱（纤细顺滑瓷白石灰岩质感）
    slab("plinth", 0.24, 0.08, 0.24, cream, x, 0.04, frontZ);
    slab("plinth_cap", 0.21, 0.14, 0.21, white, x, 0.15, frontZ);
    turned("base_mould", [[0.105, 0.22], [0.098, 0.25], [0.082, 0.28], [0.088, 0.30], [0.076, 0.32]], white, x, frontZ);
    // 纤细柔和收分柱身
    const shaft = new T.CylinderGeometry(0.068, 0.078, 1.44, 20);
    part("shaft", shaft, white, x, 1.04, frontZ);
    // 精致法式双环颈线＋柔和钟形柱头
    turned("capital", [[0.068, 1.76], [0.079, 1.775], [0.070, 1.792], [0.088, 1.835], [0.108, 1.868], [0.112, 1.88]], white, x, frontZ);
    slab("abacus", 0.24, 0.048, 0.24, white, x, 1.904, frontZ);
    // 纤细珍珠玫瑰银细饰环
    const ring = new T.Mesh(new T.TorusGeometry(0.074, 0.008, 6, 18), pearl);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 1.775, frontZ);
    add("capital_ring", ring);

    // 靠墙对称法式半圆壁柱（稳稳承托东西两侧圆拱券）
    slab("pilaster_plinth", 0.21, 0.22, 0.13, white, x, 0.11, backZ);
    slab("pilaster_shaft", 0.14, 1.56, 0.10, white, x, 1.00, backZ);
    slab("pilaster_cap", 0.22, 0.06, 0.14, white, x, 1.89, backZ);
  }

  // 2. 优雅法式三面圆拱券柱廊（正面宽幅法式拱券＋东西两侧精致圆拱券）
  const buildSpandrelArch = (
    outerHalfW: number,
    innerHalfW: number,
    yBase: number,
    yTop: number,
    rise: number,
    thick: number,
  ) => {
    const sh = new T.Shape();
    sh.moveTo(-outerHalfW, yBase);
    sh.lineTo(-innerHalfW, yBase);
    // 柔和椭圆法式篮柄拱曲线（优雅圆润、高度精准贴合门厅檐下）
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI * (1 - i / segs);
      sh.lineTo(Math.cos(a) * innerHalfW, yBase + Math.sin(a) * rise);
    }
    sh.lineTo(outerHalfW, yBase);
    sh.lineTo(outerHalfW, yTop);
    sh.lineTo(-outerHalfW, yTop);
    sh.closePath();
    return new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 16 });
  };

  // 正面主拱券墙体＋外凸法式叠级拱券线脚＋雕花拱心石
  const frontOuterW = colSpan + 0.12;
  const frontInnerW = colSpan - 0.11;
  const frontRise = 0.45;
  part("front_arch_spandrel", buildSpandrelArch(frontOuterW, frontInnerW, springY + 0.02, entablatureY, frontRise, 0.14), white, cx, 0, frontZ - 0.07);
  // 拱券内缘精致浮雕线脚（稍突出 0.02m 增强法式光影层次）
  {
    const rim = new T.Shape();
    const rOut = frontInnerW + 0.055;
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI * (1 - i / segs);
      const px = Math.cos(a) * rOut, py = springY + 0.02 + Math.sin(a) * (frontRise + 0.048);
      if (i === 0) rim.moveTo(px, py); else rim.lineTo(px, py);
    }
    for (let i = segs; i >= 0; i--) {
      const a = Math.PI * (1 - i / segs);
      rim.lineTo(Math.cos(a) * frontInnerW, springY + 0.02 + Math.sin(a) * frontRise);
    }
    rim.closePath();
    part("front_archivolt", new T.ExtrudeGeometry(rim, { depth: 0.172, bevelEnabled: false }), cream, cx, 0, frontZ - 0.086);
    // 拱顶中央法式雕花拱心石＋微珍珠饰扣
    const keyShape = new T.Shape();
    keyShape.moveTo(-0.048, -0.055);
    keyShape.lineTo(0.048, -0.055);
    keyShape.lineTo(0.068, 0.068);
    keyShape.lineTo(-0.068, 0.068);
    keyShape.closePath();
    part("front_keystone", new T.ExtrudeGeometry(keyShape, { depth: 0.036, bevelEnabled: false }), cream, cx, springY + 0.02 + frontRise + 0.012, frontZ + 0.072);
    const pearlMedallion = new T.Mesh(new T.SphereGeometry(0.022, 10, 8), pearl);
    pearlMedallion.scale.set(1, 1.2, 0.55);
    pearlMedallion.position.set(cx, springY + 0.02 + frontRise + 0.018, frontZ + 0.112);
    add("keystone_bead", pearlMedallion);
  }

  // 东西两侧优雅小圆拱券（形成通透三面法式柱廊）
  const sideSpan = (frontZ - backZ) * 0.5; // 0.385
  const sideCenterZ = (frontZ + backZ) * 0.5;
  const sideInnerW = sideSpan - 0.10;
  const sideRise = 0.34;
  for (const s of [-1, 1]) {
    const sx = cx + s * colSpan;
    const sideGeo = buildSpandrelArch(sideSpan + 0.06, sideInnerW, springY + 0.04, entablatureY, sideRise, 0.12);
    sideGeo.translate(0, 0, -0.06);
    sideGeo.rotateY(Math.PI / 2);
    part("side_arch_spandrel", sideGeo, white, sx, 0, sideCenterZ);
  }

  // 3. 洁白法式平顶天花＋叠级檐口线脚＋柔和覆盆子粉法式四坡小雨篷（彻底替代原厚重罗马三角山花）
  // 洁白雨篷底面天花板（悬吊门灯直接垂挂其下，绝不发棕！）
  slab("soffit_ceiling", 1.88, 0.046, 0.94, white, cx, entablatureY - 0.015, 3.41);
  // 叠级洁白法式檐口
  slab("architrave", 1.96, 0.045, 0.99, cream, cx, entablatureY + 0.030, 3.44);
  slab("frieze", 2.02, 0.065, 1.03, white, cx, entablatureY + 0.085, 3.455);
  slab("cornice", 2.14, 0.046, 1.11, white, cx, entablatureY + 0.140, 3.485);

  // 柔和法式海滨覆盆子玫瑰粉坡顶小雨篷（呼应全屋粉瓦与曲线花房）
  {
    const baseY = entablatureY + 0.163;
    const roofW = 2.06;
    const roofD = 1.02;
    const riseH = 0.34;
    const pitchAng = Math.atan2(riseH, roofD);
    const slopeLen = Math.hypot(roofD, riseH);
    // 主坡瓦面（朝南微斜下垂，与整座别墅法式斜屋顶语汇呼应）
    const canopy = box(roofW, 0.068, slopeLen, m.roof, cx, baseY + riseH * 0.5, 2.97 + roofD * 0.5, false);
    canopy.rotation.x = pitchAng;
    projectPitchedRoof(canopy, "z", pitchAng);
    add("french_canopy_roof", canopy);
    // 两侧温柔洁白小三角封端（收口严密不露空缝）
    for (const s of [-1, 1]) {
      const cheek = new T.Shape();
      cheek.moveTo(0, 0);
      cheek.lineTo(roofD - 0.03, 0);
      cheek.lineTo(0, riseH - 0.02);
      cheek.closePath();
      const cGeo = new T.ExtrudeGeometry(cheek, { depth: 0.06, bevelEnabled: false });
      cGeo.rotateY(-Math.PI / 2);
      part("canopy_cheek", cGeo, white, cx + s * (roofW * 0.5 - 0.03) + 0.03, baseY, 2.97);
    }
    // 雨篷顶沿纤细洁白法式蕾丝封边＋瓷白小圆珠收口
    slab("canopy_ridge", roofW + 0.04, 0.045, 0.06, white, cx, baseY + riseH + 0.01, 2.99);
    for (let i = -3; i <= 3; i++) {
      const finial = new T.Mesh(new T.SphereGeometry(0.024, 8, 6), white);
      finial.position.set(cx + i * 0.30, baseY + 0.02, 3.995);
      add("canopy_eave_bead", finial);
    }
  }

  // 4. 奶白法式拱顶双开门＋香槟金雕花门板＋放射状扇形亮子窗
  // （原玫瑰粉门扇换奶白，雕花板框换香槟金，芯板留浅樱粉）
  const r = 0.525, spring = DOOR_H + 0.44 - r;
  function surround(inner: number, outer: number, back: number, front: number, mat: T.Material) {
    const a = new T.Shape();
    a.moveTo(-outer, 0); a.lineTo(-outer, spring);
    a.absarc(0, spring, outer, Math.PI, 0, true);
    a.lineTo(outer, 0); a.lineTo(inner, 0); a.lineTo(inner, spring);
    a.absarc(0, spring, inner, 0, Math.PI, false);
    a.lineTo(-inner, 0); a.closePath();
    part("surround", new T.ExtrudeGeometry(a, { depth: front - back, bevelEnabled: false, curveSegments: 14 }), mat, cx, 0, back);
  }
  surround(0.515, 0.635, 2.975, 3.040, white);
  surround(0.492, 0.515, 2.938, 3.066, cream);
  surround(0.615, 0.635, 3.040, 3.074, cream);
  function glass(geo: T.BufferGeometry, x: number, y: number) {
    const pane = part("glazing", geo, m.glass, x, y, z);
    pane.renderOrder = 10; pane.userData.glassLayer = "outer";
  }
  glass(new T.ShapeGeometry(archShape(2 * r, r), 16), cx, spring + r / 2);
  slab("transom", 2 * r, 0.054, 0.104, white, cx, spring - 0.027, z);
  for (let i = 1; i < 6; i++) {
    const a = Math.PI * i / 6, length = 0.478;
    const bar = slab("fan", 0.018, length, 0.03, white, cx + Math.cos(a) * 0.257, spring + Math.sin(a) * 0.257, z + 0.054);
    bar.rotation.z = a - Math.PI / 2;
  }
  part("fan_pivot", new T.CylinderGeometry(0.046, 0.046, 0.05, 12).rotateX(Math.PI / 2), white, cx, spring, z + 0.055);
  const panelH = 0.84, upperH = spring - 0.054 - panelH;
  for (const s of [-1, 1]) {
    const x = cx + s * r / 2;
    slab("leaf", r, panelH, 0.065, rosePanel, x, panelH / 2, z);
    const field = new T.Shape();
    field.moveTo(-0.135, -0.315); field.lineTo(0.135, -0.315);
    field.lineTo(0.169, -0.281); field.lineTo(0.169, 0.281);
    field.lineTo(0.135, 0.315); field.lineTo(-0.135, 0.315);
    field.lineTo(-0.169, 0.281); field.lineTo(-0.169, -0.281); field.closePath();
    part("panel", new T.ExtrudeGeometry(field, { depth: 0.017, bevelSegments: 1, bevelThickness: 0.012, bevelSize: 0.018 }), champagne, x, 0.42, 2.9445);
    slab("field", 0.255, 0.516, 0.028, petal, x, 0.42, 2.9875);
    const cy = panelH + upperH / 2;
    for (const dir of [-1, 1]) slab("stile", 0.045, upperH, 0.068, white, x + dir * 0.24, cy, z);
    slab("rail", 0.435, 0.048, 0.068, white, x, panelH + 0.024, z);
    glass(new T.PlaneGeometry(0.435, upperH - 0.048), x, cy + 0.024);
    slab("muntin", 0.435, 0.019, 0.029, white, x, cy + 0.024, z + 0.041);
    const gripX = cx + s * 0.062;
    for (const y of [0.578, 0.772]) {
      const anchor = add("handle_anchor", cyl(0.023, 0.023, 0.094, champagne, gripX, y, 2.978, 8));
      anchor.rotation.x = Math.PI / 2;
    }
    add("handle", cyl(0.014, 0.014, 0.24, champagne, gripX, 0.675, 3.026, 8));
  }
}
