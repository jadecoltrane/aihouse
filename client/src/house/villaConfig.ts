/**
 * 粉色别墅 · houseLayout v2 —— 阶段二空房唯一坐标源。
 * 依据：阶段一 v17 平面图（法式童话甜品店立面精修，Jade 五点指示）＋勘误 03-phase2-errata.md
 * （与 v17 图打架时以图为准）。几何以坐标速查为准，
 * 忽略 v11 正文中 3 处电梯北移旧文案残存。
 * 坐标：1 单位 = 1H；+x 东，+z 南（前），y 上；北朝上。
 * 楼面：1F y=0.45、2F y=3.00、3F y=5.55、室外 y=0.00。
 * 门高统一 1.85H（F1 口径 1）；工作室西窗为 B 类浅拱三联窗配装饰百叶；采光顶为水平平顶 y=5.55 收口（勘误 B1 改：四边齐平拉平，不再斜坡＋三角封头）。
 * 茶室顶为单坡草莓粉扇贝瓦顶（南 y=3.25→北 y=3.00，改法一）、2F 后阳台门改
 * B 拱窗（勘误 B6：废止 v11 茶室实心顶板＋2F 后阳台，daily/open/focus 藏茶室顶）。
 * 未在 v11 文本中给全的窗中心坐标源自 SVG 量取（见 WINDOWS 备注）。
 */

export const Z_EPS = 0.015;
export const DOOR_H = 1.85; // 全屋门高统一 1.85H
export const WALL_T = 0.15;
export const FLOOR_Y = { f1: 0.45, f2: 3.0, f3: 5.55, out: 0 } as const;
/** 有上层楼板处内墙净高 2.43H（勘误 B4）；外墙通高至上层完成面。 */
export const WALL_NET_H = 2.43;
export const RIDGE_Y = 7.98;

/** 材质色值（奶油白外墙＋鲜奶油白窗框 #FFFDF8＋香草奶白内墙＋高透微蓝清玻璃）。 */
export const VILLA_COLORS = {
  // 南法奶油玫瑰庄园配色（主人 2026-12-14 定）：只换色值，不动结构与光照。
  wallCream: 0xf7efea, // 法式奶油象牙白外墙
  windowWhite: 0xfffdf9, // 珍珠纯白：窗框/腰线/门廊立柱/花房框架/雕花围栏
  tileRoof: 0xe79fb4, // 屋顶瓦鲜艳粉（主人 2026-12-14 定：原冰淇淋屋粉偏淡，提高饱和；不荧光不发红）
  tileRoofLight: 0xf4c6d2, // 同系浅瓦边
  shutterBodyPink: 0xe3c3c9, // 百叶本体保持原冰淇淋屋粉（与瓦片解耦，瓦片调鲜艳不连带百叶）
  awningPink: 0xe3a7b8, // 柔和浅玫瑰粉遮阳篷（不艳不红）
  doorPink: 0xe8cfcb, // 浅干枯玫瑰米粉（门板与同系点缀）
  shutterPink: 0xeba5bc, // 明亮粉蔷薇点缀（花簇等沿用；百叶本体走 shutterBody 冰淇淋屋粉）
  curtainCream: 0xfffcf7, // 洁净奶油白纱帘
  curtainPink: 0xfbe5ee, // 清透樱花粉纱帘
  mintLeaf: 0x7cb88b, // 鲜活法式薄荷鼠尾草绿枝叶
  champagne: 0xe2d5e1, // 珍珠玫瑰银；沿用旧字段名兼容家具与配件
  woodLight: 0xe8d3b5, // 清爽浅蜜橡木
  woodWalnut: 0x9b7a62, // 温润浅胡桃木
  stoneWarm: 0xe5ddd4, // 浅石灰岩米灰（墙裙/石阶侧面/围栏基座）
  stoneCap: 0xfbf7f1, // 瓷白顶沿压顶石
  stoneDark: 0xd8cec0, // 柔和浅暖灰暗槽
  paveWarm: 0xf7f0e4, // 亮奶油前院石板
  paveEdge: 0xe5dac9, // 奶油石灰岩嵌边
  fountainWater: 0x78c8d8, // 清澈法式蒂芙尼海玻璃蓝
  glassWarm: 0xe8f5fc, // 极透清玻璃
  fenceWhite: 0xfffdf9,
} as const;

/** 庭院水色唯一色板（主人 2026-12-20）：喷泉水面（materials.ts 的
 *  m.water）与游泳池水面（poolCaustics.ts 的 shader uniform）共用
 *  同一份昼夜色值，泳池不再单独写死夜色——此前泳池夜里是近黑的
 *  墨绿，和喷泉的清亮蓝完全两个色。改水色只改这里。 */
export const FOUNTAIN_WATER_PHASE = {
  morning: VILLA_COLORS.fountainWater,
  day: VILLA_COLORS.fountainWater,
  dusk: 0x6fa8ad,
  night: 0x3d6a86,
} as const;

export type WindowType = "A" | "B" | "C";
export type WallId =
  | "n1" | "n1w" | "s1" | "e1" | "w1" | "teaN" | "teaW" | "teaE"
  | "n2" | "s2" | "e2" | "w2" | "gableN" | "gableS";

/**
 * 童话甜品店拱窗体系全屋窗表（17 扇独立窗洞：16 拱＋1 圆；改法一加茶室北墙 2 扇小拱窗＋西墙 1 扇大拱窗）：
 * - 1F 宽大舒展观景大拱窗（头高统一 2.62；拱顶细扇形/十字线＋室内轻薄束起纱帘＋2~3 扇侧/背面粉白条纹波浪遮阳篷）。
 * - 2F 秀气小拱窗（全层统一高 1.22，头高 4.87，标准窗台 3.65；东 2F 南窗 w2f_e_a2 改回常规小拱窗，无东侧朱丽叶阳台；仅 3 扇重点窗配奶油白花箱）。
 * - 正面 1F 左窗 w1f_s_living 已删改回实心外墙（墙边配小绿植）；2F 正面正中窗 w2f_s_center 仍为实心外墙＋圆形甜品招牌。
 * - 3F 正面尖顶圆窗 c3f_s 与背面阁楼拱窗 w3f_n_gable 保持，加回奶油白细十字窗格。
 * - center 为沿墙水平坐标（南北墙取 x，东西墙取 z）；sillY / height 为绝对 y。
 */
export const WINDOWS: {
  id: string; wall: WallId; center: number; width: number; type: WindowType;
  sillY: number; height: number;
  /** Fixed, unobstructed picture sash. Zero rise = straight head. */
  picture?: { rise: number };
}[] = [
  // ---------- 1F（宽大舒展观景大拱窗，头高统一 y=2.62） ----------
  // 1F 南墙：只留餐厅低弧顶观景窗 x=+2.60（居中于门廊右沿与东南角之间，Jade 2026-12-16 定，原 2.35 太靠左）；客厅大拱窗 w1f_s_living 已删改回实心外墙
  { id: "w1f_s_dining", wall: "s1", center: 2.60, width: 1.64, type: "B", sillY: 0.78, height: 1.84, picture: { rise: 0.25 } },
  // 1F 东墙：加宽采光，原轴线与窗台不变
  { id: "w1f_e_a1", wall: "e1", center: -1.45, width: 1.24, type: "B", sillY: 1.02, height: 1.66 },
  { id: "w1f_e_a2", wall: "e1", center: 1.45, width: 1.24, type: "B", sillY: 1.02, height: 1.66 },
  // 与二楼工作室同轴；保留西侧吊柜位置，北侧茶室只开双扇门。
  { id: "w1f_n_kitchen1", wall: "n1w", center: -1.67, width: 1.88, type: "B", sillY: 1.33, height: 1.42 },
  // 1F 茶室西墙（改法一）：大圆拱观景窗，正对西北后院玫瑰花架
  { id: "w1f_tea_w", wall: "teaW", center: -4.0, width: 1.2, type: "B", sillY: 1.02, height: 1.6 },

  // ---------- 2F（秀气小拱窗，头高统一 y=4.87，标准窗台 y=3.65） ----------
  // 2F 南墙：删除正中窗 w2f_s_center 改回实心外墙与甜品招牌，只保留左侧大厅拱窗 x=-0.70 与右侧卧室 A 拱顶法式阳台门
  { id: "w2f_s_hall", wall: "s2", center: -0.47, width: 0.8, type: "B", sillY: 3.65, height: 1.22 },
  // 北墙工作室大拱窗与厨房同轴；书房独立保留。
  { id: "w2f_n_studio", wall: "n2", center: -1.67, width: 1.88, type: "B", sillY: 3.65, height: 1.51 },
  { id: "w2f_n_study", wall: "n2", center: 2.5, width: 1.26, type: "B", sillY: 3.69, height: 1.47 },
  // 2F 东墙：窗台略高于钢琴，拱顶低于楼板
  { id: "w2f_e_a1", wall: "e2", center: -1.45, width: 1.20, type: "B", sillY: 3.80, height: 1.42 },
  { id: "w2f_e_a2", wall: "e2", center: 1.45, width: 1.20, type: "B", sillY: 3.80, height: 1.42 },
  // 2F 西墙：工作室浅拱三联窗，沿用全景窗原窗台与宽度
  { id: "w2f_w_studio", wall: "w2", center: -1.25, width: 1.74, type: "B", sillY: 3.46, height: 1.41, picture: { rise: .255 } },

  // ---------- 3F 阁楼 ----------
  // 3F 北山墙拱窗：窗顶 7.37，居中于两坡之间
  { id: "w3f_n_gable", wall: "gableN", center: 1.875, width: 1.02, type: "B", sillY: 6.22, height: 1.15 },
];

/** 圆窗 C：全屋仅正面 3F 尖顶保留唯一圆窗 (x=1.875, y=6.75, r=0.45) 作视觉焦点。 */
export const ROUND_WINDOWS = [
  { id: "c3f_s", wall: "gableS" as WallId, center: 1.875, y: 6.75, r: 0.45 },
] as const;

/** 主楼外框 / 茶室 / 花房 / 电梯 / 屋顶关键坐标。 */
// The main portico opening and its fixtures share this structural datum.
export const MAIN_ENTRY = { x: .55, z: 2.9, openingWidth: 1.05 } as const;

export const LAYOUT = {
  main: { x0: -3.6, x1: 3.6, z0: -2.9, z1: 2.9 },
  tea: { x0: 0, x1: 3.6, z0: -5.15, z1: -2.9 }, // v13 镜像东移：北面东侧
  teaRoof: { x0: 0, x1: 3.6, z0: -5.15, z1: -2.9, ySouth: 3.25, yNorth: 3.0 }, // 单坡粉瓦顶（改法一）：南贴 2F 北墙、北齐茶室北墙顶，随茶室迁东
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
  fountain: { cx: -4.45, cz: 4.90, r: 1.04, apron: 1.18, waterRadius: .90, waterY: .20 }, // Fountain shifted further left in the west lawn (Jade 2026-12-16), still clear of the fence
  // Common world offset for the rear arbour, its garlands and ground glow.
  rearArbour: { offsetX: -2.0, beamX0: -2.6, beamX1: -1.0, beamZ: [-6.65,-5.95], beamBottom: 1.95 },
  gardenTea: { x: 3.80, z: 5.55, halfWidth: 1.15, halfDepth: .85, y: .05 },
  gateX: 0.55,
} as const;

/** Structural aperture shared by the upper slabs and the view-only shaft cap. */
export const ELEVATOR_SLAB_OPENING = {
  x0: LAYOUT.elevator.x0-.02, x1: LAYOUT.elevator.x1+.02,
  z0: LAYOUT.elevator.z0-.02, z1: LAYOUT.elevator.z1+.02,
} as const;


/** Shared courtyard envelope and the rectangular interior air we protect.
 * Use interior air, not the outer ground footprint: a step, bed or wall trim
 * may legitimately touch the building. The unboxed curved sunroom is not
 * part of this first rectangular protection contract. */
export const COURTYARD_BOUNDS = LAYOUT.fence;
export const VILLA_PROTECTED_INTERIOR = [
  { zone: "main", layout: LAYOUT.main, floorY: FLOOR_Y.f1, topY: FLOOR_Y.f3 },
  { zone: "tea_room", layout: LAYOUT.tea, floorY: FLOOR_Y.f1, topY: FLOOR_Y.f2 },
].map(({zone, layout, floorY, topY}) => ({
  zone,
  min: [layout.x0 + WALL_T / 2, floorY, layout.z0 + WALL_T / 2] as const,
  max: [layout.x1 - WALL_T / 2, topY, layout.z1 - WALL_T / 2] as const,
}));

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
  daily: { azimuthDeg: 18, elevationDeg: 10, fov: 32, target: { x: -.13, y: 3.45, z: -.55 } },
  open: { azimuthDeg: 40, elevationDeg: 32, fov: 45, target: { x: 0, y: 3.4, z: 0 } },
  show: { azimuthDeg: 202, elevationDeg: 24, fov: 44, target: { x: 0.02, y: 3.4, z: 1.32 } },
  coast: { azimuthDeg: 221.3, elevationDeg: 25.3, fov: 56, target: { x: -8, y: 2.1, z: 3.3 } },
  f1: { azimuthDeg: 35, elevationDeg: 48, fov: 44, target: { x: 0, y: 1.7, z: 0 } },
  f2: { azimuthDeg: 35, elevationDeg: 48, fov: 44, target: { x: 0, y: 4.2, z: 0 } },
  f3: { azimuthDeg: 35, elevationDeg: 46, fov: 44, target: { x: 1.8, y: 6.4, z: 0 } },
  living: { azimuthDeg: 148, elevationDeg: 34, fov: 46, target: { x: 2.15, y: 1.33, z: -0.64 } },
  studio: { azimuthDeg: 10, elevationDeg: 23, fov: 47, target: { x: -2.0, y: 4.2, z: -1.2 } },
  focus: { azimuthDeg: 35, elevationDeg: 32, fov: 45, target: { x: 0, y: 3.4, z: 0 } },
} as const;

/** Extra coastline framing; the standard close villa portrait stays unchanged. */
export function coastCamera(aspect:number) {
  if(aspect>=1)return {...VIEW_CAMERA.coast,distance:45.05};
  return {azimuthDeg:228, elevationDeg:34, fov:57, distance:42*Math.max(1,.52/Math.max(aspect,.42)),
    target:{x:-6,y:2.6,z:4}};
}
