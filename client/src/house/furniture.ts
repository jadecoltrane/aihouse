import * as THREE from "three";
import { FLOOR_Y } from "./villaConfig";
import { box, cyl, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 阶段三家具 · 1F（玄关＋客厅＋餐厅＋厨房＋茶室），按 v19 平面图。
 * 1F 组基面 f1=0.45，子件 y 均为相对值（0＝楼面）。
 * 全部简单几何＋现有材质（鲜奶油白／原木／粉色），与法式童话风格一致。
 * 防闪（04-anti-flicker-rules.md §2.5）：同向叠面一律拉开 ≥0.03；
 * 贴墙件背脸埋进墙 0.025～0.05 或留 ≥0.03 缝，不与墙面共面。
 * 动线：不挡电梯南门（x 0.55~1.25、z -1.35 向南）、不挡主门进门路
 * （x 0.1~1.0 向北）、不挡茶室北门南北动线（x 1.3~2.3）。
 */

/** 餐椅：座＋靠背＋4 腿；back 为靠背朝向（远离餐桌的一侧）。
 * 防闪：靠背比座窄 0.06（侧脸离座边 0.03），靠背中心离座边 0.15
 * （外脸离座边 0.035）；腿外脸离座边 0.04；腿顶与靠背底在 y 上不重叠。 */
function diningChair(
  g: THREE.Group, m: Materials,
  cx: number, cz: number, back: "n" | "s" | "e" | "w",
): void {
  g.add(box(0.42, 0.05, 0.42, m.windowTrim, cx, 0.45, cz));
  const alongX = back === "e" || back === "w";
  const s = back === "n" || back === "w" ? -1 : 1;
  g.add(box(
    alongX ? 0.05 : 0.36, 0.5, alongX ? 0.36 : 0.05, m.windowTrim,
    alongX ? cx + s * 0.15 : cx, 0.725, alongX ? cz : cz + s * 0.15,
  ));
  for (const [dx, dz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] as const) {
    g.add(box(0.04, 0.43, 0.04, m.walnut, cx + dx, 0.215, cz + dz, false));
  }
}

export function buildFurniture1F(m: Materials): GroupMap {
  const G: GroupMap = {};
  const g = new THREE.Group();
  g.name = "furniture_1f";
  g.position.y = FLOOR_Y.f1;
  g.userData = { fullH: 2.55, baseY: FLOOR_Y.f1 };
  G.furniture_1f = g;

  /* ---------- 玄关：主门东侧墙面（南墙内皮 z=2.825） ---------- */
  // 鞋柜：背脸离墙 0.03，顶板原木
  g.add(box(0.7, 0.85, 0.32, m.windowTrim, 1.45, 0.425, 2.635));
  g.add(box(0.74, 0.04, 0.36, m.wood, 1.45, 0.87, 2.635));
  for (const hx of [1.3, 1.6]) {
    g.add(box(0.03, 0.03, 0.03, m.gold, hx, 0.55, 2.46, false));
  }
  // 挂衣钩 ×3：背端埋进墙 0.005
  for (const hx of [1.2, 1.45, 1.7]) {
    g.add(box(0.05, 0.05, 0.1, m.walnut, hx, 1.5, 2.78, false));
  }
  // 换鞋凳（餐厅窗下，窗台 1.02，高 0.445 不挡窗；离鞋柜东脸 0.05）
  g.add(box(0.4, 0.05, 0.35, m.wood, 2.05, 0.42, 2.6));
  for (const [dx, dz] of [[-0.13, -0.11], [0.13, -0.11], [-0.13, 0.11], [0.13, 0.11]] as const) {
    g.add(box(0.04, 0.4, 0.04, m.walnut, 2.05 + dx, 0.2, 2.6 + dz, false));
  }

  /* ---------- 客厅：沙发朝南（电视柜在南墙主门以西），壁炉在沙发身后 ---------- */
  // 沙发（1.5 宽，x -1.2~0.3：西脸齐花房东口线，不进花房；东缘 0.3，留进门路）
  for (const [lx, lz] of [[-1.1, 0.73], [0.2, 0.73], [-1.1, 1.37], [0.2, 1.37]] as const) {
    g.add(box(0.06, 0.15, 0.06, m.walnut, lx, 0.075, lz, false));
  }
  g.add(box(1.5, 0.4, 0.8, m.shutterPink, -0.45, 0.35, 1.05));
  g.add(box(1.5, 0.6, 0.18, m.shutterPink, -0.45, 0.85, 0.72));
  for (const ax of [-1.11, 0.21]) {
    g.add(box(0.18, 0.35, 0.8, m.shutterPink, ax, 0.775, 1.05));
  }
  for (const cx of [-0.87, -0.45, -0.03]) {
    g.add(box(0.42, 0.12, 0.62, m.windowTrim, cx, 0.61, 1.06));
  }
  for (const cx of [-0.78, -0.12]) {
    g.add(box(0.66, 0.45, 0.12, m.windowTrim, cx, 0.85, 0.88));
  }
  // 茶几＋地毯（地毯底贴楼面 0，茶几腿底落毯面 0.03）
  g.add(box(0.9, 0.05, 0.5, m.wood, -0.45, 0.4, 1.95));
  for (const [dx, dz] of [[-0.38, -0.18], [0.38, -0.18], [-0.38, 0.18], [0.38, 0.18]] as const) {
    g.add(box(0.05, 0.35, 0.05, m.walnut, -0.45 + dx, 0.205, 1.95 + dz, false));
  }
  g.add(box(1.6, 0.03, 1.0, m.shutterPink, -0.45, 0.015, 2.05, false));
  // 电视柜（南墙，西缘 -0.95 不碰主门洞 x≥0.025）＋电视（框＋深灰屏，屏面比框面凸 0.03）
  g.add(box(0.9, 0.45, 0.4, m.wood, -0.5, 0.225, 2.6));
  for (const dx of [-0.72, -0.28]) {
    g.add(box(0.4, 0.35, 0.03, m.windowTrim, dx, 0.225, 2.385));
  }
  for (const hx of [-0.72, -0.28]) {
    g.add(box(0.03, 0.08, 0.03, m.gold, hx, 0.25, 2.355, false));
  }
  g.add(box(0.3, 0.05, 0.2, m.walnut, -0.5, 0.475, 2.6));
  g.add(box(1.06, 0.66, 0.03, m.windowTrim, -0.5, 0.83, 2.63));
  g.add(box(1.0, 0.6, 0.02, m.stoneDark, -0.5, 0.83, 2.595));

  /* ---------- 餐厅：餐桌＋4 椅＋东墙餐边柜 ---------- */
  g.add(box(1.4, 0.06, 0.9, m.wood, 2.35, 0.75, 1.3));
  for (const [dx, dz] of [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]] as const) {
    g.add(box(0.07, 0.72, 0.07, m.walnut, 2.35 + dx, 0.36, 1.3 + dz, false));
  }
  diningChair(g, m, 2.35, 0.72, "n");
  diningChair(g, m, 2.35, 1.88, "s");
  diningChair(g, m, 1.58, 1.3, "w");
  diningChair(g, m, 3.12, 1.3, "e");
  // 餐边柜：东墙两窗之间（z -0.6~0.6），东脸离墙内皮 0.03
  g.add(box(0.35, 0.75, 1.2, m.windowTrim, 3.32, 0.375, 0));
  g.add(box(0.4, 0.04, 1.26, m.wood, 3.32, 0.77, 0));
  const vase = cyl(0.05, 0.06, 0.16, m.shutterPink, 3.32, 0.87, -0.3, 10);
  vase.castShadow = false;
  g.add(vase);

  /* ---------- 厨房：北墙一字柜（油烟机／吊柜只在 x -3.40~-2.70） ---------- */
  // 台面下柜＋石台面（背脸埋进北墙，西端埋进西墙）
  g.add(box(3.05, 0.8, 0.5, m.windowTrim, -2.025, 0.4, -2.6));
  g.add(box(3.05, 0.05, 0.6, m.stoneCap, -2.025, 0.825, -2.6));
  // 吊柜（x -3.40~-2.70）＋原木门板（门面比柜面凸 0.03，门侧脸离柜侧脸 0.04）
  g.add(box(0.7, 0.65, 0.35, m.windowTrim, -3.05, 1.825, -2.725));
  for (const dx of [-3.22, -2.88]) {
    g.add(box(0.28, 0.55, 0.03, m.wood, dx, 1.825, -2.535));
  }
  // 油烟机：罩＋烟道（顶 2.51，低于墙顶 2.55）
  g.add(box(0.6, 0.04, 0.5, m.stoneCap, -3.05, 2.17, -2.62));
  g.add(box(0.25, 0.32, 0.25, m.stoneCap, -3.05, 2.35, -2.7));
  // 灶台：深灰灶面＋4 炉头（炉头顶比灶面高 0.03）
  g.add(box(0.6, 0.03, 0.5, m.stoneDark, -3.05, 0.865, -2.6));
  for (const [dx, dz] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]] as const) {
    const burner = cyl(0.06, 0.06, 0.03, m.stoneDark, -3.05 + dx, 0.895, -2.6 + dz, 10);
    burner.castShadow = false;
    g.add(burner);
  }
  // 水槽（-2.20 窗下，盆沿比台面高 0.03）＋浅金龙头
  g.add(box(0.5, 0.05, 0.4, m.stoneDark, -2.2, 0.855, -2.6));
  const faucet = cyl(0.018, 0.018, 0.28, m.gold, -2.2, 0.99, -2.82, 8);
  faucet.castShadow = false;
  g.add(faucet);
  const spout = cyl(0.015, 0.015, 0.25, m.gold, -2.2, 1.1, -2.7, 8);
  spout.rotation.x = Math.PI / 2;
  spout.castShadow = false;
  g.add(spout);
  // 冰箱：西墙北段（西脸离墙 0.075，北脸离台面 0.075），浅金把手凸 0.03
  g.add(box(0.5, 1.8, 0.55, m.windowTrim, -3.2, 0.9, -2.0));
  for (const hz of [-2.15, -1.85]) {
    g.add(box(0.03, 0.3, 0.03, m.gold, -2.935, 1.0, hz, false));
  }

  /* ---------- 茶室：茶桌＋茶垫西移（让出 x 1.3~2.3 南北动线），矮柜贴东墙 ---------- */
  g.add(box(0.9, 0.05, 0.6, m.wood, 0.7, 0.42, -4.0));
  for (const [dx, dz] of [[-0.38, -0.22], [0.38, -0.22], [-0.38, 0.22], [0.38, 0.22]] as const) {
    g.add(box(0.05, 0.4, 0.05, m.walnut, 0.7 + dx, 0.2, -4.0 + dz, false));
  }
  for (const mz of [-3.4, -4.6]) {
    g.add(box(0.55, 0.05, 0.55, m.shutterPink, 0.7, 0.035, mz, false));
  }
  // 矮柜：东脸离东墙内皮 0.03
  g.add(box(0.35, 0.7, 0.9, m.windowTrim, 3.32, 0.35, -3.4));
  g.add(box(0.4, 0.04, 0.95, m.wood, 3.32, 0.72, -3.4));

  /* ---------- 1F 细化（参考图质感：暖、软、住着人） ----------
     只加小件，不改已有家具位置；材料沿用本组已有的桶（vc-s／frame／金），
     不新增 Draw call。软件（枕头／毯子）底沉入座面 0.04，叠放件用 0 间隙贴合。 */
  // 客厅沙发：3 只靠枕（粉／奶油／粉，底离扶手底 0.04，顶低于扶手顶 0.03，左右两只离扶手 0.04）
  for (const [px, pmat] of [[-0.84, m.shutterPink], [-0.45, m.wallInner], [-0.06, m.shutterPink]] as const) {
    g.add(box(0.28, 0.28, 0.12, pmat, px, 0.78, 1.05));
  }
  g.add(box(0.22, 0.04, 0.75, m.shutterPink, -1.11, 1.0, 1.05));
  // 茶几：3 本书并排（底离桌面 0.03，x 向错开不重叠、顶高错开）＋小花瓶
  g.add(box(0.28, 0.03, 0.2, m.walnut, -0.76, 0.47, 1.92));
  g.add(box(0.24, 0.04, 0.18, m.shutterPink, -0.5, 0.475, 1.98));
  g.add(box(0.2, 0.03, 0.16, m.wood, -0.24, 0.47, 1.95));
  const v1 = cyl(0.04, 0.05, 0.14, m.shutterPink, -0.15, 0.495, 1.95, 10);
  v1.castShadow = false;
  g.add(v1);
  // 餐桌：果碗＋3 颗粉果＋2 只奶油杯
  const bowl = cyl(0.12, 0.09, 0.06, m.stoneCap, 2.35, 0.81, 1.3, 12);
  bowl.castShadow = false;
  g.add(bowl);
  for (const [fx, fz] of [[2.3, 1.26], [2.4, 1.33], [2.35, 1.3]] as const) {
    const fr = new THREE.Mesh(new THREE.SphereGeometry(0.04, 7, 5), m.shutterPink);
    fr.position.set(fx, 0.85, fz);
    fr.castShadow = false;
    g.add(fr);
  }
  for (const cx of [2.0, 2.7]) {
    const cup = cyl(0.035, 0.03, 0.07, m.wallInner, cx, 0.815, 1.3, 8);
    cup.castShadow = false;
    g.add(cup);
  }
  // 厨房：台面 3 只罐子＋砧板＋小香草盆
  const jarData: [number, number, number, THREE.Material][] = [
    [-1.5, 0.18, 0.07, m.stoneCap],
    [-1.32, 0.22, 0.08, m.wood],
    [-1.68, 0.15, 0.06, m.shutterPink],
  ];
  for (const [jx, jh, jr, jmat] of jarData) {
    const jar = cyl(jr, jr, jh, jmat, jx, 0.85 + jh / 2, -2.6, 10);
    jar.castShadow = false;
    g.add(jar);
  }
  g.add(box(0.35, 0.06, 0.25, m.wood, -2.6, 0.88, -2.6)); // 砧板：底贴台面，顶离灶面／水槽顶 0.03
  const herb = cyl(0.06, 0.05, 0.1, m.stoneCap, -1.0, 0.9, -2.6, 8);
  herb.castShadow = false;
  g.add(herb);
  const herbTop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 5), m.mintLeaf);
  herbTop.position.set(-1.0, 1.0, -2.6);
  herbTop.castShadow = false;
  g.add(herbTop);
  // 茶桌：茶壶＋2 只杯
  const pot = cyl(0.09, 0.07, 0.12, m.wallInner, 0.7, 0.505, -4.0, 10);
  pot.castShadow = false;
  g.add(pot);
  for (const cx of [0.45, 0.95]) {
    const cup = cyl(0.035, 0.03, 0.06, m.wallInner, cx, 0.475, -4.0, 8);
    cup.castShadow = false;
    g.add(cup);
  }

  return G;
}

/* ==================================================================
 * 阶段三家具 · 2F／3F／庭院（参考图质感：暖木＋奶油白＋粉点缀，住着人）
 * Draw call 铁律：新组只用哑光纯色（vc-s 桶：wood／walnut／shutterPink／
 * wallInner／stoneCap／stoneDark／awningPink／pinkDoor／mintLeaf／leaf／
 * fence／brassMatte），不碰 windowTrim（frame 桶）／wall／trim（warm 桶）／
 * 金／灯暖／玻璃／帘子；全部 castShadow 默认 true → 每组只剩 1 次绘制。
 * 贴合面：软件（被子／枕头）底沉入支撑面 0.04；叠放件 0 间隙贴合；
 * 贴墙件背脸离墙 ≥0.03；并排侧脸留 ≥0.03。
 * ================================================================== */

/** 单人床（娃娃 H=1.0）：框 0.55×0.23×0.95、床垫顶 0.35、被子＋2 枕头。
 * head 为床头朝向（靠墙的一侧），headH 为床头板高（2F 0.60／3F 0.45）。 */
function singleBed(
  g: THREE.Group, m: Materials,
  cx: number, cz: number, head: "n" | "s" | "e" | "w", headH = 0.6,
): void {
  const bed = new THREE.Group();
  bed.position.set(cx, 0, cz);
  if (head === "s") bed.rotation.y = Math.PI;
  else if (head === "e") bed.rotation.y = -Math.PI / 2;
  else if (head === "w") bed.rotation.y = Math.PI / 2;
  // 局部坐标：床头在 -z，床向 +z 伸展；床头板南脸离框北脸 0.03
  bed.add(box(0.55, 0.23, 0.95, m.wood, 0, 0.115, 0));
  bed.add(box(0.55, headH, 0.06, m.wood, 0, headH / 2 - 0.03, -0.535)); // 床头板底埋进楼面 0.03（不与墙底脸共面），顶低 0.03 不挡窗
  bed.add(box(0.49, 0.12, 0.86, m.wallInner, 0, 0.29, 0.01)); // 床垫缩进：侧脸离框 0.03，端脸离框 ≥0.035
  bed.add(box(0.59, 0.06, 0.48, m.shutterPink, 0, 0.35, 0.15)); // 粉被子：顶离床垫顶 0.03，南沿离床垫南沿 0.05，两侧各出 0.05
  bed.add(box(0.4, 0.09, 0.22, m.wallInner, 0, 0.355, -0.28)); // 奶油枕：北沿离床垫北沿 0.05
  g.add(bed);
}

/** 简椅（全 vc-s）：木座＋木靠背＋核桃木腿；facing 为落座朝向。 */
function simpleChair(
  g: THREE.Group, m: Materials,
  cx: number, cz: number, facing: "n" | "s" | "e" | "w",
): void {
  const ch = new THREE.Group();
  ch.position.set(cx, 0, cz);
  if (facing === "s") ch.rotation.y = Math.PI;
  else if (facing === "e") ch.rotation.y = -Math.PI / 2;
  else if (facing === "w") ch.rotation.y = Math.PI / 2;
  // 局部：朝向 +z，靠背在 -z
  ch.add(box(0.42, 0.05, 0.42, m.wood, 0, 0.45, 0));
  ch.add(box(0.36, 0.5, 0.05, m.wood, 0, 0.725, -0.185));
  for (const [dx, dz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] as const) {
    ch.add(box(0.04, 0.43, 0.04, m.walnut, dx, 0.215, dz));
  }
  g.add(ch);
}

/** 书架（全 vc-s）：高 1.5，3 层搁板，每层 5~6 本彩色书；开口朝 +z。 */
function bookshelf(
  g: THREE.Group, m: Materials,
  cx: number, cz: number, facing: "n" | "s" | "e" | "w",
): void {
  const sh = new THREE.Group();
  sh.position.set(cx, 0, cz);
  if (facing === "s") sh.rotation.y = Math.PI;
  else if (facing === "e") sh.rotation.y = -Math.PI / 2;
  else if (facing === "w") sh.rotation.y = Math.PI / 2;
  // 框：两侧板＋顶底板（0.35 深）
  sh.add(box(0.05, 1.5, 0.35, m.wood, -0.475, 0.75, 0));
  sh.add(box(0.05, 1.5, 0.35, m.wood, 0.475, 0.75, 0));
  sh.add(box(1.0, 0.05, 0.35, m.wood, 0, 1.475, 0));
  sh.add(box(1.0, 0.05, 0.35, m.wood, 0, 0.025, 0));
  // 2 层中搁板
  for (const sy of [0.52, 1.0]) {
    sh.add(box(0.9, 0.04, 0.32, m.walnut, 0, sy, 0));
  }
  // 书：每层一排，色块错开，底贴搁板（0 间隙）
  const bookMats = [m.walnut, m.shutterPink, m.wood, m.stoneDark, m.mintLeaf, m.awningPink];
  const rows: [number, number][] = [[0.065, 0.42], [0.545, 0.42], [1.025, 0.42]]; // [搁板顶 y, 书高]
  for (let r = 0; r < 3; r++) {
    const [shelfY, bh] = rows[r]!;
    let x = -0.42;
    let i = r * 2;
    while (x < 0.4) {
      const bw = 0.06 + ((i * 37) % 3) * 0.015;
      sh.add(box(bw, bh, 0.22, bookMats[i % bookMats.length]!, x + bw / 2, shelfY + bh / 2, 0.02));
      x += bw + 0.012;
      i++;
    }
  }
  g.add(sh);
}

/** 花盆：石托盆＋薄荷叶球＋2 朵粉花。 */
function flowerPot(g: THREE.Group, m: Materials, cx: number, cz: number): void {
  const pot = cyl(0.16, 0.12, 0.3, m.stoneCap, cx, 0.15, cz, 10);
  g.add(pot);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), m.mintLeaf);
  leaf.scale.set(1, 0.85, 1);
  leaf.position.set(cx, 0.42, cz);
  leaf.castShadow = true; // 与组内其余件同桶（vc-s:c1），不另占 Draw call
  g.add(leaf);
  for (const [dx, dz] of [[0.1, 0.06], [-0.08, 0.1]] as const) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 5), m.shutterPink);
    fl.position.set(cx + dx, 0.55, cz + dz);
    fl.castShadow = true; // 同上
    g.add(fl);
  }
}

export function buildFurniture2F(m: Materials): GroupMap {
  const G: GroupMap = {};
  const g = new THREE.Group();
  g.name = "furniture_2f";
  g.position.y = FLOOR_Y.f2;
  g.userData = { fullH: 2.55, baseY: FLOOR_Y.f2 };
  G.furniture_2f = g;

  /* ---------- 卧室 A（x 1.35~3.6，z -0.3~2.9）：两床沿东墙 ---------- */
  // A1（北，z 0.1）、A2（南，z 1.45，东窗 w2f_e_a2 下，床头 0.60 不挡窗）；床头板北脸离东墙 0.03
  singleBed(g, m, 2.93, 0.1, "e", 0.6);
  singleBed(g, m, 2.93, 1.45, "e", 0.6);
  // 床头柜：两床之间一只＋A2 南侧一只（金把手改 brassMatte，留 vc-s 桶）
  for (const [nx, nz] of [[3.2, 0.75], [3.2, 2.1]] as const) {
    g.add(box(0.4, 0.45, 0.35, m.wood, nx, 0.225, nz));
    g.add(box(0.44, 0.04, 0.39, m.walnut, nx, 0.5, nz)); // 顶板底离柜顶 0.03
    g.add(box(0.03, 0.03, 0.03, m.brassMatte, nx - 0.215, 0.3, nz)); // 西脸把手：背贴柜面、前出 0.03
  }
  // 衣柜：贴西隔断北段（西脸离隔断东脸 0.035，不挡 z 1.85~2.75 移门）
  g.add(box(0.5, 1.9, 1.0, m.wood, 1.71, 0.95, 0.25));
  for (const dz of [-0.01, 0.51]) {
    g.add(box(0.03, 1.7, 0.46, m.walnut, 1.975, 0.95, dz));
  }
  for (const hz of [0.2, 0.3]) {
    g.add(box(0.03, 0.08, 0.03, m.brassMatte, 2.005, 1.0, hz));
  }
  // 地毯（房中，离两床各 ≥0.05）
  g.add(box(0.7, 0.03, 0.6, m.shutterPink, 2.05, 0.015, 1.3));

  /* ---------- 书房（东北，x 1.35~3.6，z -2.9~-0.3） ---------- */
  // 书桌贴北窗（w2f_n_study x=2.50）＋合起的笔电＋两本书并排
  g.add(box(1.2, 0.05, 0.6, m.wood, 2.5, 0.745, -2.48)); // 北沿离北墙内皮 0.045
  for (const [dx, dz] of [[-0.52, -0.22], [0.52, -0.22], [-0.52, 0.22], [0.52, 0.22]] as const) {
    g.add(box(0.06, 0.72, 0.06, m.walnut, 2.5 + dx, 0.36, -2.48 + dz));
  }
  g.add(box(0.35, 0.04, 0.25, m.walnut, 2.6, 0.82, -2.53)); // 合起的笔电：底离桌面 0.03
  g.add(box(0.2, 0.03, 0.18, m.walnut, 2.05, 0.815, -2.53));
  g.add(box(0.18, 0.03, 0.16, m.shutterPink, 2.28, 0.815, -2.53));
  simpleChair(g, m, 2.5, -2.08, "n");
  // 书架贴东墙（东窗 w2f_e_a1 在 z=-1.45，书架放 z=-0.7 不挡窗；东脸离墙内皮 0.035）
  bookshelf(g, m, 3.29, -0.7, "w");
  // 单人扶手椅（书房西南角，朝东）
  g.add(box(0.7, 0.4, 0.7, m.shutterPink, 1.7, 0.35, -0.7));
  g.add(box(0.7, 0.55, 0.15, m.shutterPink, 1.7, 0.8, -1.0));
  g.add(box(0.5, 0.1, 0.55, m.wallInner, 1.7, 0.6, -0.68));

  /* ---------- 工作室（西，x -3.6~1.35，z -2.9~0.4） ---------- */
  // 大工作桌（参考图：长桌＋笔电＋书＋花瓶）＋两把椅子
  g.add(box(1.6, 0.05, 0.9, m.wood, -1.6, 0.745, -1.2));
  for (const [dx, dz] of [[-0.72, -0.37], [0.72, -0.37], [-0.72, 0.37], [0.72, 0.37]] as const) {
    g.add(box(0.07, 0.72, 0.07, m.walnut, -1.6 + dx, 0.36, -1.2 + dz));
  }
  g.add(box(0.35, 0.04, 0.25, m.walnut, -1.6, 0.82, -1.3)); // 合起的笔电：底离桌面 0.03
  g.add(box(0.26, 0.03, 0.2, m.shutterPink, -2.1, 0.815, -1.2)); // 书底离桌面 0.03
  const wv = cyl(0.04, 0.05, 0.14, m.shutterPink, -1.1, 0.84, -1.2, 10);
  g.add(wv);
  simpleChair(g, m, -1.6, -2.0, "s");
  simpleChair(g, m, -1.6, -0.4, "n");
  // 书架贴西墙（西窗 w2f_w_studio 在 z=-1.25，书架放 z=-0.2 不挡窗；西脸离墙内皮 0.035）
  bookshelf(g, m, -3.29, -0.2, "e");
  // 扶手椅＋圆墩（东南角，不进电梯南门通道 x 0.45~1.35）
  g.add(box(0.7, 0.4, 0.7, m.shutterPink, -0.3, 0.35, -0.3));
  g.add(box(0.15, 0.55, 0.7, m.shutterPink, -0.62, 0.8, -0.3));
  g.add(box(0.5, 0.1, 0.55, m.wallInner, -0.28, 0.6, -0.3));
  const pouf = cyl(0.25, 0.25, 0.3, m.shutterPink, -0.9, 0.15, 0.1, 12);
  g.add(pouf);
  // 地毯（桌下，桌椅腿都在毯外）
  g.add(box(1.2, 0.03, 0.7, m.shutterPink, -1.6, 0.015, -1.2));

  /* ---------- 2F 露台（西南户外，x -3.6~-1.2，z 0.4~2.9） ---------- */
  const tTop = cyl(0.35, 0.35, 0.04, m.wood, -2.4, 0.7, 1.6, 14);
  g.add(tTop);
  const tLeg = cyl(0.05, 0.07, 0.68, m.walnut, -2.4, 0.34, 1.6, 8);
  g.add(tLeg);
  simpleChair(g, m, -2.4, 1.0, "s");
  simpleChair(g, m, -2.4, 2.2, "n");
  flowerPot(g, m, -3.3, 0.7);
  flowerPot(g, m, -1.5, 2.6);

  return G;
}

export function buildFurniture3F(m: Materials): GroupMap {
  const G: GroupMap = {};
  const g = new THREE.Group();
  g.name = "furniture_3f";
  g.position.y = FLOOR_Y.f3;
  g.userData = { fullH: 2.43, baseY: FLOOR_Y.f3 };
  G.furniture_3f = g;

  /* ---------- 阁楼（卧室 B）：两床＋矮柜 ---------- */
  // B1（北山墙，x=2.6，北窗东侧不挡窗）、B2（东膝墙，z=0.6）；床头 0.45，贴合斜顶；床头板外脸离墙 0.03
  singleBed(g, m, 2.6, -2.275, "n", 0.45);
  singleBed(g, m, 2.93, 0.6, "e", 0.45);
  // 矮柜贴南山墙（顶 0.6，低于圆窗底 0.75）
  g.add(box(1.0, 0.6, 0.4, m.wood, 1.875, 0.3, 2.65));
  g.add(box(1.04, 0.04, 0.44, m.walnut, 1.875, 0.62, 2.65));
  // 地毯（两床之间）
  g.add(box(1.0, 0.03, 0.8, m.shutterPink, 2.2, 0.015, -0.5));

  /* ---------- 浴室（阁楼西南，电梯井以南） ---------- */
  // 洗手台贴南山墙（背脸离墙 0.035）＋石台盆＋小龙头
  g.add(box(0.9, 0.8, 0.45, m.wood, 0.72, 0.4, 2.64));
  g.add(box(0.5, 0.08, 0.35, m.stoneCap, 0.72, 0.84, 2.64));
  const tap = cyl(0.015, 0.015, 0.2, m.brassMatte, 0.72, 0.98, 2.78, 8);
  g.add(tap);
  // 镜子：南山墙挂，石墨面＋奶油框（背脸离墙 0.04）
  g.add(box(0.58, 0.68, 0.02, m.stoneDark, 0.72, 1.35, 2.87));
  g.add(box(0.66, 0.04, 0.02, m.fence, 0.72, 1.71, 2.87));
  g.add(box(0.66, 0.04, 0.02, m.fence, 0.72, 0.99, 2.87));
  g.add(box(0.04, 0.68, 0.02, m.fence, 0.41, 1.35, 2.87));
  g.add(box(0.04, 0.68, 0.02, m.fence, 1.03, 1.35, 2.87));
  // 浴缸沿西膝墙南段（西脸离墙内皮 0.045，不进电梯井）
  g.add(box(0.6, 0.5, 1.3, m.wallInner, 0.57, 0.25, 0.5));
  g.add(box(0.64, 0.04, 1.34, m.fence, 0.57, 0.52, 0.5));
  // 浴室小毯（洗手台前）
  g.add(box(0.6, 0.03, 0.4, m.shutterPink, 0.6, 0.015, 2.0));

  return G;
}

export function buildFurnitureOut(m: Materials): GroupMap {
  const G: GroupMap = {};
  const g = new THREE.Group();
  g.name = "furniture_out";
  g.position.y = FLOOR_Y.out;
  g.userData = { fullH: 1.0, baseY: FLOOR_Y.out };
  G.furniture_out = g;

  /* ---------- 庭院（地面）：右平台户外桌椅＋主道两侧花盆 ---------- */
  const tTop = cyl(0.4, 0.4, 0.05, m.wood, 3.3, 0.7, 5.5, 14);
  g.add(tTop);
  const tLeg = cyl(0.06, 0.08, 0.68, m.walnut, 3.3, 0.34, 5.5, 8);
  g.add(tLeg);
  simpleChair(g, m, 3.3, 4.9, "s");
  simpleChair(g, m, 3.3, 6.1, "n");
  flowerPot(g, m, 1.8, 6.9);
  flowerPot(g, m, -1.5, 6.9);

  return G;
}
