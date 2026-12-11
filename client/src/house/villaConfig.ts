/**
 * 粉色别墅 · houseLayout v2 —— 阶段二空房唯一坐标源。
 * 依据：阶段一 v17 平面图（法式童话甜品店立面精修，Jade 五点指示）＋勘误 03-phase2-errata.md
 * （与 v17 图打架时以图为准）。几何以坐标速查为准，
 * 忽略 v11 正文中 3 处电梯北移旧文案残存。
 * 坐标：1 单位 = 1H；+x 东，+z 南（前），y 上；北朝上。
 * 楼面：1F y=0.45、2F y=3.00、3F y=5.55、室外 y=0.00。
 * 门高统一 1.85H（F1 口径 1）；工作室西窗为 B 类无百叶（F1 口径 2，
 * 勘误 S1）；采光顶为水平平顶 y=5.55 收口（勘误 B1 改：四边齐平拉平，不再斜坡＋三角封头）。
 * 茶室顶为单坡细格栅玻璃顶（南 y=3.25→北 y=3.00）、2F 后阳台门改
 * B 拱窗（勘误 B6：废止 v11 茶室实心顶板＋2F 后阳台，daily/open/focus 藏玻璃顶）。
 * 未在 v11 文本中给全的窗中心坐标源自 SVG 量取（见 WINDOWS 备注）。
 */

export const Z_EPS = 0.015;
export const DOOR_H = 1.85; // 全屋门高统一 1.85H
export const WALL_T = 0.15;
export const FLOOR_Y = { f1: 0.45, f2: 3.0, f3: 5.55, out: 0 } as const;
export const STOREY_H = 2.55;
export const SLAB_T = 0.12;
/** 有上层楼板处内墙净高 2.43H（勘误 B4）；外墙通高至上层完成面。 */
export const WALL_NET_H = 2.43;
export const RIDGE_Y = 7.98;

/** 性能预算（§E）：总三角面 ≤300k、Draw call ≤150、空房约 98k–105k 面 / 76–80 DC。 */
export const PERF_BUDGET = {
  maxTriangles: 300_000,
  maxDrawCalls: 150,
  emptyHouseTriangles: [98_000, 105_000],
  emptyHouseDrawCalls: [76, 80],
  singleModelMB: 2.5,
} as const;

/** 材质色值（v17：曲奇米色外墙＋鲜奶油白窗框 #FFFDF8＋香草奶白内墙＋高透微蓝清玻璃）。 */
export const VILLA_COLORS = {
  wallCream: 0xe8d5bc, // 温暖曲奇米色外墙，与 #FFFDF8 鲜奶油白窗框拉开明快层次
  wallCreamDark: 0xdcc5a8,
  wallInnerVanilla: 0xfffbf2, // 柔和明亮的香草奶白色房间内墙（微缩甜品橱窗感）
  plaster: 0xf3ede6,
  windowWhite: 0xfffdf8, // 全屋统一鲜奶油白外窗框、窗套、外凸窗台板与阳台护栏
  tileRoof: 0xe49ea3, // 草莓粉瓦暖调
  tileRoofLight: 0xedaebd, // 瓦片描边浅粉
  awningPink: 0xe78ca2, // 遮阳篷与甜品招牌草莓粉（与屋顶、大门呼应）
  doorPink: 0xdfa4b4, // 主门奶油玫瑰粉
  shutterPink: 0xe8a8b8, // 粉蔷薇花色
  curtainCream: 0xfff8f2, // 浅奶油白小窗帘
  curtainPink: 0xfce6ee, // 淡粉色小窗帘
  mintLeaf: 0x8fd1a6, // 花箱蓬松薄荷绿枝叶
  champagne: 0xe4cfa8, // 浅金（电梯法式化：去深金，融进奶油白骨架）
  woodLight: 0xdec5a5, // 原木
  woodWalnut: 0x6b4a2f, // 深棕核桃木托盘
  stoneWarm: 0xdcd1c1, // 基座裙边石
  stoneCap: 0xf5efe6, // 顶沿压顶石
  stoneDark: 0xbdb1a0, // 底沿暖灰暗槽
  paveWarm: 0xefe6d6, // 前院暖米白
  pavePink: 0xf0ddd9, // Terrace 藕粉
  paveEdge: 0xd5c9b8, // 暖石灰岩嵌边
  fountainWater: 0x9ec4d1, // 法式灰调淡青水蓝
  glassWarm: 0xe6f4ff, // 极透微浅天蓝清玻璃（不发灰不糊人，带轻微镜面高光）
  fenceWhite: 0xfbf8f2,
  floorWood: 0xe8cfa3,
} as const;

export type WindowType = "A" | "B" | "C";
export type WallId =
  | "n1" | "n1w" | "s1" | "e1" | "w1" | "teaN" | "teaW" | "teaE"
  | "n2" | "s2" | "e2" | "w2" | "gableN" | "gableS";

/**
 * v17 全屋窗表（15 扇独立窗洞：7 拱＋7 方＋1 圆）：
 * - 1F 统一法式大拱形窗（头高统一 2.62；法式双开内框＋室内束起小窗帘＋顶部粉白条纹波浪遮阳篷）。
 * - 2F 删除正面正中窗 w2f_s_center 改回实心外墙与圆形甜品招牌；全屋 2F 方窗略缩短略放宽（高 1.22，头高统一 4.87，标准窗台 3.65；东 2F 南落地窗维持 3.05 齐平朱丽叶阳台红线）。
 * - 3F 正面尖顶圆窗 c3f_s 与背面阁楼拱窗 w3f_n_gable 加回奶油白细十字窗格。
 * - center 为沿墙水平坐标（南北墙取 x，东西墙取 z）；sillY / height 为绝对 y。
 */
export const WINDOWS: {
  id: string; wall: WallId; center: number; width: number; type: WindowType;
  sillY: number; height: number;
  /** flatTop=true 为法式平顶方窗/落地阳台窗（2F 全层统一），false/缺省为法式拱窗（1F 与 3F 北山墙）。 */
  flatTop?: boolean;
}[] = [
  // ---------- 1F（统一法式大拱形窗，头高统一 y=2.62） ----------
  // 1F 南墙：客厅大拱窗 x=-0.70（与 2F 大厅窗同轴）、餐厅大拱窗 x=+2.35（与 2F 卧室 A 法式门同轴）
  { id: "w1f_s_living", wall: "s1", center: -0.7, width: 0.74, type: "B", sillY: 1.02, height: 1.6 },
  { id: "w1f_s_dining", wall: "s1", center: 2.35, width: 1.0, type: "B", sillY: 1.02, height: 1.6 },
  // 1F 东墙：南北对称双大拱窗（维持 v16 原样，上下对齐 2F 东两窗 z=±1.45）
  { id: "w1f_e_a1", wall: "e1", center: -1.45, width: 1.0, type: "B", sillY: 1.02, height: 1.6 },
  { id: "w1f_e_a2", wall: "e1", center: 1.45, width: 1.0, type: "B", sillY: 1.02, height: 1.6 },
  // 1F 北墙西段（厨房）：两扇大拱窗，上下对齐 2F 北西两窗（x=-2.20 / -0.95）
  { id: "w1f_n_kitchen1", wall: "n1w", center: -2.2, width: 0.9, type: "B", sillY: 1.35, height: 1.27 },
  { id: "w1f_n_kitchen2", wall: "n1w", center: -0.95, width: 0.86, type: "B", sillY: 1.35, height: 1.27 },

  // ---------- 2F（圆润比例法式方窗 / 落地阳台窗，头高统一 y=4.87，标准窗台 y=3.65） ----------
  // 2F 南墙：删除正中窗 w2f_s_center 改回实心外墙与甜品招牌，只保留左侧大厅方窗 x=-0.70 与右侧卧室 A 阳台门
  { id: "w2f_s_hall", wall: "s2", center: -0.7, width: 0.8, type: "B", sillY: 3.65, height: 1.22, flatTop: true },
  // 2F 北墙：工作室西/东两窗对齐 1F 厨房北窗（x=-2.20 / -0.95），书房窗 x=+2.50，全部放宽缩短更圆润
  { id: "w2f_n_tea", wall: "n2", center: -2.2, width: 1.0, type: "B", sillY: 3.65, height: 1.22, flatTop: true },
  { id: "w2f_n_studio", wall: "n2", center: -0.95, width: 0.96, type: "B", sillY: 3.65, height: 1.22, flatTop: true },
  { id: "w2f_n_study", wall: "n2", center: 2.5, width: 1.06, type: "B", sillY: 3.65, height: 1.22, flatTop: true },
  // 2F 东墙：北窗法式方窗（z=-1.45）＋南窗落地阳台窗（z=+1.45，窗台 3.05 齐平朱丽叶阳台红线）
  { id: "w2f_e_a1", wall: "e2", center: -1.45, width: 1.0, type: "B", sillY: 3.65, height: 1.22, flatTop: true },
  { id: "w2f_e_a2", wall: "e2", center: 1.45, width: 0.96, type: "B", sillY: 3.05, height: 1.82, flatTop: true },
  // 2F 西墙：工作室主活动区宽阔法式方窗（居中 z=-1.25）
  { id: "w2f_w_studio", wall: "w2", center: -1.25, width: 1.4, type: "B", sillY: 3.65, height: 1.22, flatTop: true },

  // ---------- 3F 阁楼 ----------
  // 3F 北山墙小拱窗（勘误 B5：sillY=6.30、窗高 0.90H、窗顶 7.20，加回细十字窗格）
  { id: "w3f_n_gable", wall: "gableN", center: 1.875, width: 0.8, type: "B", sillY: 6.3, height: 0.9 },
];

/** 圆窗 C：全屋仅正面 3F 尖顶保留唯一圆窗 (x=1.875, y=6.75, r=0.45) 作视觉焦点。 */
export const ROUND_WINDOWS = [
  { id: "c3f_s", wall: "gableS" as WallId, center: 1.875, y: 6.75, r: 0.45 },
] as const;

/** 门洞表：center 沿墙水平坐标，width 洞宽，wall 同窗表。 */
export const DOORS: { id: string; wall: WallId; center: number; width: number; kind: string }[] = [
  { id: "d_main", wall: "s1", center: 0.55, width: 1.05, kind: "main" }, // 主门双开
  { id: "d_kitchen_side", wall: "w1", center: -0.5, width: 0.9, kind: "side" }, // 厨房侧门 z -0.95~-0.05
  // d_tea_kitchen 已封实（v13）：西段北墙成完整无缝奶油墙
  { id: "d_tea_dining", wall: "n1", center: 2.0, width: 1.0, kind: "tea-dining" }, // 餐厅→茶室 x +1.50~+2.50，双开玻璃门向茶室内开
  { id: "d_tea_north", wall: "teaN", center: 1.8, width: 1.0, kind: "tea-north" }, // 茶室北门双开（v13 镜像至 x=+1.80）
  // 2F 后阳台门已删（勘误 B6），原门位改 B 拱窗 w2f_n_tea
  { id: "d_bedroom_s", wall: "s2", center: 2.35, width: 1.0, kind: "bedroom-french" }, // 卧室 A 南墙法式门
]; // 卧室 A 移门（x=1.35 内隔断，洞 z 1.85~2.75）在 shell.ts 内隔断处另开

/** 主楼外框 / 茶室 / 花房 / 电梯 / 屋顶关键坐标。 */
export const LAYOUT = {
  main: { x0: -3.6, x1: 3.6, z0: -2.9, z1: 2.9 },
  tea: { x0: 0, x1: 3.6, z0: -5.15, z1: -2.9 }, // v13 镜像东移：北面东侧
  teaRoof: { x0: 0, x1: 3.6, z0: -5.15, z1: -2.9, ySouth: 3.25, yNorth: 3.0 }, // 单坡玻璃顶（勘误 B6）：南贴 2F 北墙、北齐茶室北玻璃顶，随茶室迁东
  sunroom: { cx: -1.2, cz: 0.5, rGlass: 2.4, rColumn: 2.47, rBed: 2.62 },
  elevator: { x0: 0.45, x1: 1.35, z0: -2.6, z1: -1.35, carTopY: 7.1 },
  ridgeX: 1.875,
  ridgeY: 7.98,
  eaveY: 6.25,
  westEaveX: 0.075,
  westEaveY: 6.175, // 主西坡方程 y=6.25+1.0029·(x-0.15) 在 x=0.075 处
  westLowRidge: { z: -1.25, y: 6.175 }, // 勘误 B2 方案 A：脊高 6.25→6.175
  westLow: { x0: -3.6, x1: 0.075, z0: -2.9, z1: 0.4 },
  skylight: { x0: -1.6, x1: 0, z0: -1.2, z1: 0.3 },
  orangerie: { x0: -1.35, x1: 0.075, z0: 0.4, z1: 3.0, y: 5.55 }, // 水平平顶，四边齐平 y=5.55
  dormer: { x0: 0.4, x1: 1.55, z0: -2.65, z1: -1.3, eaveY: 7.2, ridgeY: 7.65, sillY: 6.6 },
  gable3f: { x0: 0.15, x1: 3.6, kneeH: 0.7 },
  fence: { x0: -6.45, x1: 5.35, z0: -6.85, z1: 7.15, h: 0.72 },
  tray: { x0: -6.8, x1: 5.7, z0: -7.2, z1: 7.5, y0: -0.3, y1: 0 },
  fountain: { cx: -2.8, cz: 5.6, r: 1.25 },
  gateX: 0.55,
} as const;

/** 主西坡方程（勘误 B2/B3 锁死）：y(x)=6.25+1.0029·(x−0.15)。 */
export function mainWestRoofY(x: number): number {
  return 6.25 + 1.0029 * (x - 0.15);
}
/** 西低坡方程（B2 方案 A）：y(z)=6.175−(0.70/1.65)·|z+1.25|。 */
export function westLowRoofY(z: number): number {
  return 6.175 - (0.7 / 1.65) * Math.abs(z + 1.25);
}
/** 视角规则表（§D3）：相机参考与墙体升降，见 views.ts。 */
export const VIEW_CAMERA = {
  daily: { azimuthDeg: 10.5, elevationDeg: 16, fov: 44, target: { x: 0, y: 3.6, z: 0 } },
  open: { azimuthDeg: 40, elevationDeg: 32, fov: 45, target: { x: 0, y: 3.4, z: 0 } },
  show: { azimuthDeg: 225, elevationDeg: 21, fov: 42, target: { x: 0, y: 3.8, z: 0 } },
  f1: { azimuthDeg: 35, elevationDeg: 48, fov: 44, target: { x: 0, y: 1.7, z: 0 } },
  f2: { azimuthDeg: 35, elevationDeg: 48, fov: 44, target: { x: 0, y: 4.2, z: 0 } },
  f3: { azimuthDeg: 35, elevationDeg: 46, fov: 44, target: { x: 1.8, y: 6.4, z: 0 } },
  living: { azimuthDeg: 62, elevationDeg: 23, fov: 47, target: { x: 0.4, y: 1.7, z: 0.5 } },
  studio: { azimuthDeg: 10, elevationDeg: 23, fov: 47, target: { x: -2.0, y: 4.2, z: -1.2 } },
  focus: { azimuthDeg: 35, elevationDeg: 32, fov: 45, target: { x: 0, y: 3.4, z: 0 } },
} as const;
