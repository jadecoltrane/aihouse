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
  return dayPhaseForHour(date.getHours()+date.getMinutes()/60);
}

export function dayPhaseForHour(hour: number): DayPhase {
  const mins = hour * 60;
  if (mins >= 5 * 60 + 30 && mins < 10 * 60 + 30) return "morning";
  if (mins >= 10 * 60 + 30 && mins < 17 * 60) return "day";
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
    // Blue-purple dusk strip (Jade 2026-12-21): bg/fog follow the
    // blue-purple gradient below the horizon -- no pink light band
    // left for the fog to echo, warm contrast kept in the lighting.
    bg: "#7c76a2", fogNear: 66, fogFar: 118,
    hemiSky: 0xfff6ee, hemiGround: 0xffead6, hemiIntensity: 1.12,
    sunColor: 0xffd1b8, sunIntensity: 1.35, sunPos: [-15.5, 7.6, 8.8], shadowIntensity: .52, fillColor: 0xfff6ee, fillIntensity: 0.81,
    glassEmissive: 0.014, lampEmissive: 1.0, glowOpacity: 0.27,
    interiorEmissive: 0.078, interiorLightIntensity: 1.65,
    interiorLightRange: 3.30, interiorLightDecay: 1.65, exposure: 1.01,
  },
  night: {
    // 蓝加紫一条渐变（主人 2026-12-21）：天空无纹理，暮色温柔只在
    // 色调；bg/雾跟随蓝紫灰地平线，远海远岸融进渐变不发粉。
    // 前景别墅/椰子/草坪光照不变。
    bg: "#7e7ea6", fogNear: 58, fogFar: 112,
    // 夜间光色去黄（主人 2026-12-14 定）：环境/月光/补光从香槟暖黄
    // 0xffead6 改清透奶白与中性白，室内不再被整片染成米褐；暖金只留
    // 壁炉、灯罩、串灯等局部灯具。
    // 夜间可读亮度（主人 2026-12-20 定）：晚上也要看清住户，不为氛围
    // 压黑全屋。夜景灯光规范（2026-12-21）第一轮：环境光再降约
    // 35%（0.80→0.52）、西北补光 0.16→0.10，让室内一团团暖光池
    // 成为主角、暗部留安静；月光直射勾轮廓，曝光不动（海做亮、
    // 室外不压太暗、温柔暮色不吓人），室内靠光池局部补亮。
    hemiSky: 0x8fb0e2, hemiGround: 0x55648c, hemiIntensity: 0.52,
    // 夜里月光几乎不留实影（主人 2026-12-14 定）：墙面/门廊/地板不再
    // 出现生硬黑灰块；2026-12-21 只留很淡的月影给地面方向（scene 里
    // moonShadow 0.065→0.15），不回到生硬黑块。
    sunColor: 0x9fbaff, sunIntensity: 0.30, sunPos: [10.5, 13.5, -9.5], shadowIntensity: 0, fillColor: 0xc3d4f2, fillIntensity: 0.10,
    glassEmissive: 0.075, lampEmissive: 3.00, glowOpacity: 0.88,
    // 注意：interiorLight* 只是 villaRoomLight 预览规格，场景里没有点光源，
    // 真正的光池在 roomLightBudget（NIGHT_ROOM_LIGHT＋poolFragment）与
    // indoorLampFinish 的灯功率——上一轮只改这里，手机上看不出区别。
    // 光源处光多一点（主人 2026-12-20 定）：室内点光更亮但衰减更快、
    // 范围收一点，厨房/钢琴/阁楼形成暖色光池，远离光源处自然暗下来，
    // 不再整屋一层均匀的灰。白色家具仍不靠曝光抬亮（曝光只小抬）。
    interiorEmissive: 0.044, interiorLightIntensity: 3.05,
    interiorLightRange: 4.30, interiorLightDecay: 1.72, exposure: 1.12,
  },
};

/** Clear water out to the opposite coast, with haze still reaching full
 * opacity before the uncropped water mesh gives way to the sky. */
export function coastalHorizon(phase:DayPhase,near:number,far:number,wide:boolean,bg:string) {
  if(!wide) return {near,far,color:bg};
  return phase==="night" ?
    {near:near+18,far:far+28,color:"#7e7ea6"} :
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

