/**
 * 粉色别墅 · houseLayout v2（阶段二空房）。
 * 唯一坐标源在 client/src/house/villaConfig.ts（全部 A 节坐标＋材质色值
 * ＋窗/门型表＋视角规则表＋性能预算常量）；这里只留相机/昼夜/轮询
 * 等场景调参与类型。旧 HOUSE / HOUSE_COLORS / LAMP_PLACEHOLDERS /
 * NAVIGATION（半宽 3.15、层高 3.15、楼面 0.92/4.07/7.22、屋脊 10.62、
 * 烟囱、凸窗、楼梯间）已全部作废删除。
 *
 * 世界坐标：x 东、z 南、y 上。楼面 1F y=0.45、2F y=3.00、3F y=5.55，
 * 屋脊 7.98。
 */

export { VIEW_CAMERA, coastCamera } from "./house/villaConfig";

/** 10 视角：日常 / 全敞开 / 观赏 / 海滨全景 / 1F / 2F / 3F / 客厅大景 / 工作室大景 / 房间聚焦。 */
export type FloorView =
  | "daily" | "open" | "show" | "coast"
  | "f1" | "f2" | "f3"
  | "living" | "studio" | "focus";

export const FLOOR_VIEW_LABELS: Record<FloorView, string> = {
  daily: "日常",
  open: "全敞开",
  show: "观赏",
  coast: "海滨全景",
  f1: "1F",
  f2: "2F",
  f3: "3F",
  living: "客厅大景",
  studio: "工作室大景",
  focus: "房间聚焦",
} as const;

export const FLOOR_VIEW_ORDER: FloorView[] = [
  "daily", "open", "show", "coast", "f1", "f2", "f3", "living", "studio", "focus",
];

/**
 * 房间聚焦目标（P1-R3）：中文房间名（按 v11 图）→ 所在楼层／相机目标／
 * 方位角／仰角。1F：客厅中南、餐厅东北、厨房西北、花房西南弧、茶室东北（v13 镜像）；
 * 2F：书房东北、衣帽间东南、工作室西；3F：阁楼睡房东块。
 * 方位角取房间外向一侧，相机从该侧看进房间。
 */
export type RoomName =
  | "客厅" | "餐厅" | "厨房" | "花房" | "茶室"
  | "书房" | "工作室" | "衣帽间" | "阁楼睡房";

export const ROOM_FOCUS: Record<
  RoomName,
  {
    floor: 1 | 2 | 3;
    target: { x: number; y: number; z: number };
    azimuthDeg: number;
    elevationDeg: number;
  }
> = {
  客厅: { floor: 1, target: { x: 2.32, y: 1.45, z: -0.54 }, azimuthDeg: 145, elevationDeg: 34 },
  餐厅: { floor: 1, target: { x: -.45, y: 1.20, z: -.22 }, azimuthDeg: 147, elevationDeg: 40 },
  厨房: { floor: 1, target: { x: -2.0, y: 1.7, z: -1.2 }, azimuthDeg: 320, elevationDeg: 35 },
  花房: { floor: 1, target: { x: -2.4, y: 1.7, z: 1.7 }, azimuthDeg: 225, elevationDeg: 30 },
  茶室: { floor: 1, target: { x: 1.8, y: 1.7, z: -4.0 }, azimuthDeg: 45, elevationDeg: 32 },
  书房: { floor: 2, target: { x: 2.5, y: 4.2, z: -2.1 }, azimuthDeg: 45, elevationDeg: 35 },
  工作室: { floor: 2, target: { x: -2.4, y: 4.2, z: -1.25 }, azimuthDeg: 10, elevationDeg: 30 },
  衣帽间: { floor: 2, target: { x: 2.35, y: 4.15, z: 1.15 }, azimuthDeg: 135, elevationDeg: 32 },
  阁楼睡房: { floor: 3, target: { x: 1.875, y: 6.4, z: 0.45 }, azimuthDeg: 45, elevationDeg: 40 },
} as const;

export const ROOM_ORDER: RoomName[] = [
  "客厅", "餐厅", "厨房", "花房", "茶室", "书房", "工作室", "衣帽间", "阁楼睡房",
];

/** 昼夜时段：清晨 5:30–10:30、正午 10:30–17:00、傍晚 17:00–19:30、夜晚其余。 */
export type DayPhase = "morning" | "day" | "dusk" | "night";

export function dayPhaseFor(date: Date): DayPhase {
  const mins = date.getHours() * 60 + date.getMinutes();
  if (mins >= 5 * 60 + 30 && mins < 10 * 60 + 30) return "morning";
  if (mins >= 10 * 60 + 30 && mins < 17 * 60) return "day";
  if (mins >= 17 * 60 && mins < 19 * 60 + 30) return "dusk";
  return "night";
}

/** 各时段的光照氛围：背景、环境光/主光强度与颜色、室内暖色展示灯强度（不投阴影）。 */
/** 夜里灯具/窗光的暖蜂蜜奶油色 #FFE4B8（主人 2026-12-14 夜晚升级定）。 */
export const NIGHT_SILK = 0xffe4b8;
export const PHASE_LOOK: Record<
  DayPhase,
  {
    bg: string;
    fogNear: number;
    fogFar: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: readonly [number, number, number];
    shadowIntensity: number;
    fillColor: number;
    fillIntensity: number;
    glassEmissive: number;
    lampEmissive: number;
    glowOpacity: number;
    interiorEmissive: number;
    interiorLightIntensity: number;
    interiorLightRange: number;
    interiorLightDecay: number;
    exposure: number;
  }
> = {
  morning: {
    // Low eastern apricot-rose sunrise light, crisp long shadows, clear air with gentle peach horizon.
    bg: "#efc8ce", fogNear: 68, fogFar: 122,
    hemiSky: 0xfff6ee, hemiGround: 0xffead6, hemiIntensity: 1.22,
    sunColor: 0xffc694, sunIntensity: 1.92, sunPos: [16.5, 6.2, -5.8], shadowIntensity: .65, fillColor: 0xfff6ee, fillIntensity: 1.152,
    glassEmissive: 0.004, lampEmissive: 0.16, glowOpacity: 0,
    interiorEmissive: 0.012, interiorLightIntensity: 0.36,
    interiorLightRange: 2.65, interiorLightDecay: 1.75, exposure: 1.00,
  },
  day: {
    bg: "#b8dff7", fogNear: 78, fogFar: 134,
    hemiSky: 0xfff6ee, hemiGround: 0xffead6, hemiIntensity: 1.38,
    sunColor: 0xfff3de, sunIntensity: 1.98, sunPos: [9, 15, 11], shadowIntensity: .64, fillColor: 0xfff6ee, fillIntensity: 1.188,
    glassEmissive: 0, lampEmissive: 0.10, glowOpacity: 0,
    interiorEmissive: 0.008, interiorLightIntensity: 0.24,
    interiorLightRange: 2.5, interiorLightDecay: 1.75, exposure: 1.00,
  },
  dusk: {
    // Romantic peach-mauve sunset with clean warm contrast and deep twilight shadows.
    bg: "#ad7480", fogNear: 66, fogFar: 118,
    hemiSky: 0xfff6ee, hemiGround: 0xffead6, hemiIntensity: 1.12,
    sunColor: 0xffd1b8, sunIntensity: 1.35, sunPos: [-15.5, 7.6, 8.8], shadowIntensity: .52, fillColor: 0xfff6ee, fillIntensity: 0.81,
    glassEmissive: 0.014, lampEmissive: 1.0, glowOpacity: 0.27,
    interiorEmissive: 0.078, interiorLightIntensity: 1.65,
    interiorLightRange: 3.30, interiorLightDecay: 1.65, exposure: 1.01,
  },
  night: {
    // 午夜海岛天空（主人 2026-12-14 夜晚升级定）：页面底色取天空渐变
    // 中段静谧深靛蓝 #16264F；渐变本体在 sunlitSky 夜空画布
    // （#0B1430→#16264F→#273561），宽景雾色取近地平线暮紫蓝 #273561。
    bg: "#16264F", fogNear: 58, fogFar: 112,
    // 冷暖对比救奶油墙（主人 2026-12-14 夜晚升级定）：半球天光用清透
    // 浅月光冰蓝 #7C9CE5 低强度、地面反弹用暖香槟杏 #C99A7E，严禁
    // 中性灰/脏紫——暗部带月光蓝、近窗近灯串泛奶油暖金，墙不再发
    // 水泥灰。月光主光同为冰蓝；补光（fill）同取冰蓝压暗远景。
    hemiSky: 0x7c9ce5, hemiGround: 0xc99a7e, hemiIntensity: 0.46,
    // 夜里月光几乎不留实影（0.30→0.05，主人 2026-12-14 定）：墙面/门廊/
    // 地板不再出现生硬黑灰块，层次靠环境光＋室内暖光＋檐下串灯。
    sunColor: 0xa9c2ee, sunIntensity: 0.30, sunPos: [10.5, 13.5, -9.5], shadowIntensity: 0.05, fillColor: 0x7c9ce5, fillIntensity: 0.096,
    glassEmissive: 0.075, lampEmissive: 1.65, glowOpacity: 0.62,
    // 室内过曝回收约 33%（3.94→2.64、0.065→0.044，主人 2026-12-14 定）：
    // 花房/玻璃房不再泛白像开大白灯，白色家具、木地板与串灯恢复层次；
    // 暗玫瑰粉外墙、深蓝夜空（bg/雾/hemi）严格不动。
    interiorEmissive: 0.044, interiorLightIntensity: 2.64,
    interiorLightRange: 4.80, interiorLightDecay: 1.55, exposure: 1.02,
  },
};

/** Clear water out to the opposite coast, with haze still reaching full
 * opacity before the uncropped water mesh gives way to the sky. */
export function coastalHorizon(phase:DayPhase,near:number,far:number,wide:boolean,bg:string) {
  if(!wide) return {near,far,color:bg};
  return phase==="night" ?
    {near:near+18,far:far+28,color:"#273561"} :
    phase==="dusk" ? {near:near+14,far:far+28,color:bg} :
    phase==="morning" ? {near:near+16,far:far+30,color:bg} :
    {near:near+22,far:far+38,color:bg};
}

/** 相机参数（按新屋重算：屋脊 7.98）。
 *  默认日常背面剖面态 az=10.5°（北偏东）、elev=16°；各视角方位/
 *  仰角/FOV/目标见 villaConfig.VIEW_CAMERA。 */
export const CAMERA_CONFIG = {
  defaultAzimuthDeg: 10.5,
  defaultElevationDeg: 16,
  defaultTarget: { x: 0, y: 3.6, z: 0 },
  /** 整栋包围：宽取 14（日常取景按房子＋庭院 fit）、
   *  高 8.5（屋脊 7.98＋余量）。 */
  fit: { houseW: 14, houseH: 8.5, margin: 0.95, widthCrop: 0.675 },
  fov: 44,
  near: 1.5, // Keep depth precision even at the tighter manual zoom limit.
  far: 100, // 远景在雾中淡出，不扩大深度范围。
  polarMinDeg: 35, // P1-13：放宽至 35°，允许 55° 俯角（f1/f2/f3 的 46°~48° 不再被夹扁）
  polarMaxDeg: 90,
  // Only the interactive dolly limit changes; the fit and preset distances stay the same.
  zoom: { minDistance: 6.75, maxDefaultScale: 1.45 },
  /** 平移边界：目标可在默认目标半径 4.6 内、高度 1.0~9.5。
   * P1-R3b：茶室目标距中心 4.386H，半径 3.5 会在 tween 结束单帧跳回 0.886H，
   * 放宽至 4.6 覆盖并留余量。 */
  pan: { radius: 4.6, minY: 1.0, maxY: 9.5 },
  controls: {
    dampingFactor: 0.08,
    dampingReferenceFps: 60,
    rotateSpeed: 0.85,
    panSpeed: 0.85,
    zoomSpeed: 0.9,
  },
  tweenMs: 650,
  /** 楼层聚焦目标 y：新楼层中段约 1.7 / 4.2 / 6.4。 */
  floorFocus: {
    azimuthDeg: 35,
    elevationDeg: 48,
    distanceScale: 0.72,
    minDistance: 10.5,
    targetYs: [1.7, 4.2, 6.4],
  },
} as const;

/** 成员状态轮询兜底间隔（推送失效时 30 秒内更新）。 */
export const TEAM_POLL_MS = 30 * 1000;

