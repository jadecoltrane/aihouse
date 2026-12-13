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
 * 2F：书房东北、卧室A 东南、工作室西；3F：卧室B 东块。
 * 方位角取房间外向一侧，相机从该侧看进房间。
 */
export type RoomName =
  | "客厅" | "餐厅" | "厨房" | "花房" | "茶室"
  | "书房" | "工作室" | "卧室A" | "卧室B";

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
  卧室A: { floor: 2, target: { x: 2.5, y: 4.2, z: 0.8 }, azimuthDeg: 135, elevationDeg: 32 },
  卧室B: { floor: 3, target: { x: 1.875, y: 6.4, z: 0 }, azimuthDeg: 45, elevationDeg: 40 },
} as const;

export const ROOM_ORDER: RoomName[] = [
  "客厅", "餐厅", "厨房", "花房", "茶室", "书房", "工作室", "卧室A", "卧室B",
];

/** 昼夜时段：白天 6:00–17:00、傍晚 17:00–19:30、夜晚其余。 */
export type DayPhase = "day" | "dusk" | "night";

export function dayPhaseFor(date: Date): DayPhase {
  const mins = date.getHours() * 60 + date.getMinutes();
  if (mins >= 6 * 60 && mins < 17 * 60) return "day";
  if (mins >= 17 * 60 && mins < 19 * 60 + 30) return "dusk";
  return "night";
}

/** 各时段的光照氛围：背景、环境光/主光强度与颜色、室内暖色展示灯强度（不投阴影）。 */
export const NIGHT_SILK = 0xffdfb9;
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
  day: {
    bg: "#e2f0fa", fogNear: 44, fogFar: 84,
    hemiSky: 0xfff9ef, hemiGround: 0xffebd6, hemiIntensity: 1.57,
    sunColor: 0xffefda, sunIntensity: 1.97, shadowIntensity: .55, fillColor: 0xffe9d7, fillIntensity: 0.52,
    glassEmissive: 0, lampEmissive: 0.10, glowOpacity: 0,
    interiorEmissive: 0.012, interiorLightIntensity: 0.27,
    interiorLightRange: 2.5, interiorLightDecay: 1.75, exposure: 1.045,
  },
  dusk: {
    // Dusk fog is a mid-value mauve close to the painted horizon. A pale cream
    // here used to turn the sea into a white sheet under a purple sky.
    bg: "#ae7b86", fogNear: 52, fogFar: 91,
    hemiSky: 0xffe6d3, hemiGround: 0xf2cead, hemiIntensity: 1.14,
    sunColor: 0xffd2b0, sunIntensity: 1.27, shadowIntensity: .48, fillColor: 0xffe1cd, fillIntensity: 0.39,
    glassEmissive: 0.012, lampEmissive: 0.65, glowOpacity: 0.14,
    interiorEmissive: 0.075, interiorLightIntensity: 1.28,
    interiorLightRange: 3.25, interiorLightDecay: 1.65, exposure: 1.06,
  },
  night: {
    bg: "#344262", fogNear: 42, fogFar: 88,
    // Keep the unlit garden and facade clearly moonlit. The existing warm
    // room pools, not exposure, carry the interior.
    hemiSky: 0xaab9df, hemiGround: 0xa89ab9, hemiIntensity: .72,
    sunColor: 0x8fa8e0, sunIntensity: .32, shadowIntensity: .32, fillColor: 0xbabfde, fillIntensity: .23,
    glassEmissive: 0.018, lampEmissive: 1.08, glowOpacity: 0.30,
    interiorEmissive: 0.035, interiorLightIntensity: 3.35,
    interiorLightRange: 2.97, interiorLightDecay: 1.65, exposure: 1.18,
  },
};

/** Clear water out to the opposite coast, with haze still reaching full
 * opacity before the uncropped water mesh gives way to the sky. */
export function coastalHorizon(phase:DayPhase,near:number,far:number,wide:boolean,bg:string) {
  if(!wide) return {near,far,color:bg};
  return phase==="night" ?
    {near:near+15,far:far+20,color:"#4c5779"} :
    phase==="dusk" ? {near:near+10,far:far+23,color:bg} :
    {near:near+19,far:far+35,color:bg};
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

