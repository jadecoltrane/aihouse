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

  return G;
}
